import "./style.css";
import "./efectos.css";
import "./formulario.css";
import { initMedicion } from "./medicion";
import { initMapa } from "./mapa";
import { initFormulario } from "./formulario";
import "./ilustraciones.css";
import { initSignatureBackground } from "./signature-background";
import {
  Smartphone,
  Laptop,
  Landmark,
  Archive,
  Gem,
  Utensils,
  MessageSquare,
  Wrench,
  createIcons,
  House,
  Zap,
  Wind,
  PaintRoller,
  ShieldCheck,
  Wifi,
  Tv,
  Package,
  Building2,
  ArrowUpRight,
  Menu,
  X,
} from "lucide";
import { site, whatsappUrl, emailUrl } from "./config";

initSignatureBackground();

function initPasos() {
  const wrap = document.querySelector<HTMLElement>(".pasos-wrap");
  if (!wrap) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) {
    wrap.classList.add("en-vista");
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        wrap.classList.add("en-vista");
        observer.disconnect();
      }
    },
    { threshold: 0.3 },
  );
  observer.observe(wrap);
}
document.documentElement.classList.add("js");
initPasos();
initFormulario();
initMapa();
initMedicion(document.body.dataset.medicion === "true");
createIcons({
  icons: {
    Smartphone,
    Laptop,
    Landmark,
    Archive,
    Gem,
    Utensils,
    MessageSquare,
    Wrench,
    House,
    Zap,
    Wind,
    PaintRoller,
    ShieldCheck,
    Wifi,
    Tv,
    Package,
    Building2,
    ArrowUpRight,
    Menu,
    X,
  },
  attrs: { "aria-hidden": "true", "stroke-width": 1.8 },
});
for (const link of document.querySelectorAll<HTMLAnchorElement>(
  "[data-whatsapp]",
)) {
  const channel = link.dataset.whatsapp as keyof typeof site.whatsapp;
  const url = whatsappUrl(
    channel,
    link.dataset.message as keyof typeof site.messages | undefined,
  );
  if (url) link.href = url;
}
for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-email]"))
  link.href = emailUrl(
    link.dataset.emailSubject as keyof typeof site.emailSubjects | undefined,
  );
for (const el of document.querySelectorAll("[data-year]"))
  el.textContent = String(new Date().getFullYear());
for (const el of document.querySelectorAll("[data-privacy-version]"))
  el.textContent = site.legal.privacyVersion;
for (const el of document.querySelectorAll("[data-terms-version]"))
  el.textContent = site.legal.termsVersion;
for (const el of document.querySelectorAll<HTMLElement>("[data-terms-link]"))
  el.hidden = !site.TERMINOS_ACTIVOS;
const dialog = document.querySelector<HTMLDialogElement>("#mobile-menu");
const open = document.querySelector<HTMLButtonElement>("#open-menu");
open?.addEventListener("click", () => {
  dialog?.showModal();
  open.setAttribute("aria-expanded", "true");
});
document
  .querySelector("#close-menu")
  ?.addEventListener("click", () => dialog?.close());
// Mantener Tab y Shift+Tab dentro del menú, incluido el salto al navegador.
dialog?.addEventListener("keydown", (event) => {
  if (event.key !== "Tab") return;
  const items = dialog.querySelectorAll<HTMLElement>("button, a[href]");
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
});
dialog?.addEventListener("close", () => {
  open?.setAttribute("aria-expanded", "false");
});
for (const link of dialog?.querySelectorAll("a") ?? [])
  link.addEventListener("click", () => dialog?.close());
// La navegación sigue funcionando al pasar del menú móvil a escritorio.
window.matchMedia("(min-width: 1000px)").addEventListener("change", (event) => {
  if (event.matches) dialog?.close();
});

for (const link of document.querySelectorAll<HTMLAnchorElement>(
  "[data-rights]",
))
  link.href = `mailto:${site.rightsEmail}`;
