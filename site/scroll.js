import Lenis from "lenis";
import "lenis/dist/lenis.css";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lenis = reduced ? null : new Lenis({ autoRaf: true, anchors: { offset: -64 }, lerp: 0.09, respectReducedMotion: true });

const bar = document.querySelector(".progress");
const stage = document.querySelector(".stage");
function onScroll() {
  const y = lenis ? lenis.scroll : window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
  if (stage && !reduced) stage.style.setProperty("--p", Math.min(1, y / stage.offsetHeight).toFixed(3));
}
if (lenis) lenis.on("scroll", onScroll);
else window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.classList.add("is-in");
    io.unobserve(e.target);
  }
}, { rootMargin: "0px 0px -10% 0px" });
document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

// Card illustrations only animate while on screen.
const vizIo = new IntersectionObserver((entries) => {
  for (const e of entries) e.target.classList.toggle("is-off", !e.isIntersecting);
});
document.querySelectorAll(".viz").forEach((el) => vizIo.observe(el));

export { lenis };
