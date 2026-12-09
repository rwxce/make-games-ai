// "Copy the prompt for your agent": copies the hidden #agent-prompt sentence.
// Without a clipboard (old browser, insecure context) the button stays a plain
// link to INSTALL.md, and a refused write falls back to that link too.
const DONE_MS = 2400;

for (const btn of document.querySelectorAll("[data-copy-target]")) {
  const source = document.getElementById(btn.dataset.copyTarget);
  if (!source || !navigator.clipboard?.writeText) continue;
  const label = btn.querySelector(".copy-label");
  const idle = label?.textContent;
  let timer = 0;
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(source.textContent.trim());
    } catch {
      location.href = btn.href;
      return;
    }
    btn.classList.add("is-copied");
    if (label) label.textContent = label.dataset.done;
    clearTimeout(timer);
    timer = setTimeout(() => {
      btn.classList.remove("is-copied");
      if (label) label.textContent = idle;
    }, DONE_MS);
  });
}
