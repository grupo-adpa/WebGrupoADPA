// Medición propia del sitio: sin cookies, sin almacenamiento del navegador y sin texto escrito por el visitante.
// Solo envía eventos agregados a /api/medicion (mismo dominio). Respeta Do Not Track.

const ENDPOINT = "/api/medicion";
const UMBRAL_ENVIO = 20;
const INTERVALO_MS = 15000;
const PROFUNDIDADES = [25, 50, 75, 100] as const;

type Evento = {
  tipo: "vista" | "clic" | "desplazamiento";
  pagina: string;
  ancho: number;
  alto: number;
  zona?: string;
  x?: number;
  y?: number;
  profundidad?: number;
};

function zonaDe(objetivo: EventTarget | null): string {
  if (!(objetivo instanceof Element)) return "otro";
  if (objetivo.closest("[data-formulario]")) return "formulario";
  const seccion = objetivo.closest("section[id], header, footer");
  if (seccion?.id) return seccion.id;
  return seccion?.tagName.toLowerCase() ?? "otro";
}

export function initMedicion(activa: boolean): void {
  if (!activa) return;
  if (navigator.doNotTrack === "1") return;

  const pagina = location.pathname;
  const cola: Evento[] = [];
  const profundidadesEnviadas = new Set<number>();
  let temporizador = 0;

  const base = () => ({ pagina, ancho: window.innerWidth, alto: window.innerHeight });

  function enviar() {
    if (cola.length === 0) return;
    const eventos = cola.splice(0, cola.length);
    const cuerpo = JSON.stringify({ version: 1, eventos });
    const ok = navigator.sendBeacon?.(ENDPOINT, new Blob([cuerpo], { type: "application/json" }));
    if (!ok) {
      void fetch(ENDPOINT, { method: "POST", body: cuerpo, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => undefined);
    }
  }

  function encolar(evento: Evento) {
    cola.push(evento);
    if (cola.length >= UMBRAL_ENVIO) enviar();
  }

  cola.push({ tipo: "vista", ...base() });

  document.addEventListener(
    "click",
    (ev) => {
      const zona = zonaDe(ev.target);
      // Los clics dentro del formulario no se miden: no aportan al mapa y son sensibles.
      if (zona === "formulario") return;
      const ancho = Math.max(document.documentElement.scrollWidth, 1);
      encolar({
        tipo: "clic",
        ...base(),
        zona,
        x: Math.round((ev.pageX / ancho) * 10000) / 10000,
        y: Math.round(ev.pageY),
      });
    },
    { passive: true },
  );

  function profundidad() {
    const total = Math.max(document.documentElement.scrollHeight, 1);
    const visto = ((window.scrollY + window.innerHeight) / total) * 100;
    for (const p of PROFUNDIDADES) {
      if (visto >= p && !profundidadesEnviadas.has(p)) {
        profundidadesEnviadas.add(p);
        encolar({ tipo: "desplazamiento", ...base(), profundidad: p });
      }
    }
  }

  window.addEventListener(
    "scroll",
    () => {
      window.clearTimeout(temporizador);
      temporizador = window.setTimeout(profundidad, 200);
    },
    { passive: true },
  );

  temporizador = window.setInterval(enviar, INTERVALO_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") enviar();
  });
  window.addEventListener("pagehide", enviar);
}
