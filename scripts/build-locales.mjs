// Builds site/ca/ and site/es/ from site/index.html and site/play.html.
// The English pages are the source: every translatable element carries
// data-i18n="section.key" (its inner HTML) or data-i18n-attr="attr:section.key; …".
// The script fails if a key is missing, if a locale has keys English lacks, or if
// site/i18n/en.json no longer matches the English text in the HTML.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const site = join(import.meta.dirname, "../site");
const PAGES = ["index.html", "play.html"];
const LOCALES = ["ca", "es"];
const ALL = ["en", ...LOCALES];

const flatten = (obj, prefix = "") =>
  Object.entries(obj).reduce((out, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "object" ? { ...out, ...flatten(v, key) } : { ...out, [key]: v };
  }, {});
const dicts = Object.fromEntries(ALL.map((l) => [l, flatten(JSON.parse(readFileSync(join(site, "i18n", `${l}.json`), "utf8")))]));

const errors = [];
for (const l of LOCALES) {
  for (const k of Object.keys(dicts.en)) if (!(k in dicts[l])) errors.push(`${l}.json is missing "${k}"`);
  for (const k of Object.keys(dicts[l])) if (!(k in dicts.en)) errors.push(`${l}.json has "${k}", which en.json lacks`);
}

const norm = (s) => s.replace(/\s+/g, " ").trim();
const escAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// Inner range of the element whose opening tag ends at `from`, counting nested tags of the same name.
function innerRange(html, tag, from) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = from;
  let depth = 1;
  for (let m; (m = re.exec(html)); ) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return [from, m.index];
  }
  throw new Error(`unclosed <${tag}> at ${from}`);
}

function translate(html, dict, page, check) {
  const used = new Set();
  const lookup = (key) => {
    used.add(key);
    if (!(key in dict)) throw new Error(`${page}: no string for "${key}"`);
    return dict[key];
  };
  // Inner HTML, last element first so earlier offsets stay valid.
  const opens = [...html.matchAll(/<([a-z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>/gi)].reverse();
  for (const m of opens) {
    const [start, end] = innerRange(html, m[1], m.index + m[0].length);
    if (check && norm(html.slice(start, end)) !== norm(lookup(m[2]))) errors.push(`${page}: en.json "${m[2]}" differs from the HTML`);
    html = html.slice(0, start) + lookup(m[2]) + html.slice(end);
  }
  html = html.replace(/<[a-z0-9]+\b[^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/gi, (tag, spec) => {
    for (const pair of spec.split(";")) {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      const re = new RegExp(`(\\s${attr}=")([^"]*)(")`);
      const current = tag.match(re);
      if (!current) throw new Error(`${page}: <… data-i18n-attr="${spec}"> has no ${attr}`);
      if (check && norm(current[2]) !== norm(escAttr(lookup(key)))) errors.push(`${page}: en.json "${key}" differs from the ${attr} attribute`);
      tag = tag.replace(re, (_, a, _v, c) => a + escAttr(lookup(key)) + c);
    }
    return tag;
  });
  return { html, used };
}

// A locale page lives one folder down: pages of the same locale keep their links,
// everything else (assets, scripts, the demo) gains a "../".
const LOCAL_PAGE = /^\.\/(?:(?:index|play)\.html)?(?:[?#][^"']*)?$/;
function relocate(html, lang, page) {
  html = html.replace(/(["'])(\.\.?\/[^"']*)\1/g, (all, q, url) => {
    if (url === "./i18n/en.json") return `${q}../i18n/${lang}.json${q}`;
    if (LOCAL_PAGE.test(url)) return all;
    return `${q}../${url.replace(/^\.\//, "")}${q}`;
  });
  // Language picker: point each link at the same page in its language.
  return html.replace(/<a\b[^>]*\sdata-lang="([a-z]+)"[^>]*>/g, (tag, to) => {
    const file = page === "index.html" ? "" : page;
    const href = to === lang ? `./${file}` : to === "en" ? `../${file}` : `../${to}/${file}`;
    tag = tag.replace(/\shref="[^"]*"/, ` href="${href}"`).replace(/\saria-current="[^"]*"/, "");
    return to === lang ? tag.replace(/>$/, ' aria-current="true">') : tag;
  });
}

const used = new Set();
const sources = Object.fromEntries(PAGES.map((p) => [p, readFileSync(join(site, p), "utf8")]));
for (const page of PAGES) for (const k of translate(sources[page], dicts.en, page, true).used) used.add(k);

for (const lang of LOCALES) {
  const dict = dicts[lang];
  rmSync(join(site, lang), { recursive: true, force: true });
  mkdirSync(join(site, lang));
  for (const page of PAGES) {
    let { html } = translate(sources[page], dict, page, false);
    html = html
      .replace(/<script data-locale-redirect>[\s\S]*?<\/script>\n?/, "")
      .replace(/<html lang="en">/, `<html lang="${dict.lang}">`)
      .replace(/(<meta property="og:locale" content=")[^"]*(">)/, `$1${dict.ogLocale}$2`)
      .replace(/<meta property="og:locale:alternate"[^>]*>\n?/g, "")
      .replace(/(<meta property="og:locale"[^>]*>\n?)/, (m) => m + ALL.filter((l) => l !== lang).map((l) => `<meta property="og:locale:alternate" content="${dicts[l].ogLocale}">\n`).join(""))
      .replace(/^<!doctype html>\n/i, `<!doctype html>\n<!-- Generated by scripts/build-locales.mjs from site/${page} and site/i18n/${lang}.json. Do not edit. -->\n`);
    writeFileSync(join(site, lang, page), relocate(html, lang, page));
  }
}

const unused = Object.keys(dicts.en).filter((k) => !used.has(k) && !/^(lang|ogLocale|game\.)/.test(k));
if (unused.length) console.warn(`build-locales: en.json keys no page uses: ${unused.join(", ")}`);
if (errors.length) {
  console.error(errors.map((e) => `build-locales: ${e}`).join("\n"));
  process.exit(1);
}
console.log(`build-locales: wrote ${LOCALES.map((l) => `site/${l}/`).join(", ")} (${PAGES.join(", ")})`);
