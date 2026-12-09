// Language picker: remember the choice (it beats the browser language on the next
// visit to the root page) and land on the same section in the other language.
const KEY = "make-games-ai:lang";

function currentSection() {
  if (location.hash.length > 1) return location.hash;
  let id = "";
  for (const s of document.querySelectorAll("main section[id]")) {
    if (s.getBoundingClientRect().top <= window.innerHeight * 0.35) id = s.id;
  }
  return id ? `#${id}` : "";
}

for (const a of document.querySelectorAll("a[data-lang]")) {
  a.addEventListener("click", () => {
    try {
      localStorage.setItem(KEY, a.dataset.lang);
    } catch {}
    const url = new URL(a.href);
    url.hash = currentSection();
    a.href = url.href;
  });
}
