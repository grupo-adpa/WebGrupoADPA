import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import {
  publicationFlag,
  checkPublication,
} from "./scripts/check-publication.mjs";
import { site, whatsappUrl, emailUrl } from "./src/config.ts";
const publicar = publicationFlag();
let isBuild = false;
const flag = process.env.INVUE_ACTIVA;
if (flag !== undefined && flag !== "true" && flag !== "false") {
  throw new Error("INVUE_ACTIVA debe ser true o false");
}
const invueActiva = flag === undefined ? site.INVUE_ACTIVA : flag === "true";
const formFlag = process.env.FORMULARIO_ACTIVO;
if (formFlag !== undefined && formFlag !== "true" && formFlag !== "false") {
  throw new Error("FORMULARIO_ACTIVO debe ser true o false");
}
const formularioActivo = formFlag === undefined ? site.FORMULARIO_ACTIVO : formFlag === "true";
const medicionFlag = process.env.MEDICION_ACTIVA;
if (medicionFlag !== undefined && medicionFlag !== "true" && medicionFlag !== "false") {
  throw new Error("MEDICION_ACTIVA debe ser true o false");
}
const LAT = "14.1000833";
const LNG = "-87.1935833";
function mapaHtml(): string {
  const clave = process.env.MAPS_API_KEY?.trim() ?? "";
  const enlace = `https://www.google.com/maps/search/?api=1&query=${LAT},${LNG}`;
  if (clave) {
    // Imagen estática con el pin del color de marca (teal #4197ac). Requiere clave restringida a los dominios del sitio.
    const src = `https://maps.googleapis.com/maps/api/staticmap?center=${LAT},${LNG}&zoom=17&size=800x450&scale=2&markers=color:0x4197ac|${LAT},${LNG}&key=${encodeURIComponent(clave)}`;
    return `<a href="${enlace}" rel="noopener" target="_blank"><img class="mapa-marco" src="${src}" alt="Mapa de la ubicación de Grupo ADPA en Tegucigalpa" width="800" height="450" loading="lazy" /></a>`;
  }
  // Sin clave: mapa embebido de Google, con su pin estándar.
  return `<iframe class="mapa-marco" title="Mapa de la ubicación de Grupo ADPA en Tegucigalpa" src="https://www.google.com/maps?q=${LAT},${LNG}&z=17&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
}
const medicionActiva = medicionFlag === undefined ? site.MEDICION_ACTIVA : medicionFlag === "true";
export default defineConfig({
  plugins: [
    tailwindcss(),
    {
      // Solo desarrollo: responde 201 a /api/leads sin guardar nada. No existe en la compilación.
      name: "leads-simulado",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use("/api/leads", (req, res) => {
          if (req.method !== "POST") {
            res.statusCode = 405;
            res.end();
            return;
          }
          let cuerpo = "";
          req.on("data", (trozo: Buffer) => (cuerpo += trozo.toString()));
          req.on("end", () => {
            console.log("[leads-simulado] recibido (no se guarda):", cuerpo.slice(0, 300));
            res.statusCode = 201;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ id: crypto.randomUUID(), estado: "nuevo", simulado: true }));
          });
        });
      },
    },
    {
      name: "site-config",
      configResolved(config) {
        isBuild = config.command === "build";
      },
      // En desarrollo tampoco servir la fuente omitida cuando la bandera está apagada.
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = new URL(req.url ?? "/", "http://localhost").pathname;
          if (!invueActiva && /^\/invue(?:\.html|\/)?$/.test(path)) {
            res.statusCode = 404;
            res.end("Not found");
          } else next();
        });
      },
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "robots.txt",
          source: publicar
            ? `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`
            : "User-agent: *\nDisallow: /\n",
        });
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site.url}/</loc></url><url><loc>${site.url}/contacto.html</loc></url>${invueActiva ? `<url><loc>${site.url}/invue</loc></url>` : ""}</urlset>\n`,
        });
      },
      async closeBundle() {
        if (isBuild) await checkPublication("dist", publicar);
      },
      transformIndexHtml(html) {
        if (!publicar)
          html = html
            .replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>/gi, "")
            .replace(
              "</head>",
              '<meta name="robots" content="noindex,nofollow"></head>',
            );
        html = html
          .replace("__NAV__", readFileSync("src/partials/nav.html", "utf8"))
          .replace(
            "__FOOTER__",
            readFileSync("src/partials/footer.html", "utf8"),
          );
        const values: Record<string, string> = {
          MEDICION: medicionActiva ? "true" : "false",
          MAPA: mapaHtml(),
          FORMULARIO: formularioActivo
            ? readFileSync("src/partials/formulario.html", "utf8").replace(
                "__VERSION_AVISO__",
                site.legal.privacyVersion,
              )
            : "",
          // InVue fuera del menú hasta publicarlo; la página /invue sigue por URL cuando INVUE_ACTIVA=true.
          INVUE_NAV_DESKTOP: "",
          INVUE_NAV_MOBILE: "",
          INVUE_CARD: invueActiva
            ? '<a class="dark-focus flex items-center justify-between gap-4 rounded-3xl border border-white/20 bg-white/[.06] p-6 font-heading text-xl font-bold lg:col-span-2" href="/invue">Soluciones para comercios · InVue<i data-lucide="arrow-up-right" aria-hidden="true"></i></a>'
            : "",
          WA_GENERAL: whatsappUrl("general")!,
          WA_GENERAL_VISIBLE: `+${site.whatsapp.general}`,
          WA_INVUE: whatsappUrl("general", "invue")!,
          EMAIL_INVUE: emailUrl("invue"),
          SITE_URL: site.url,
          EMAIL: site.email,
          RIGHTS_EMAIL: site.rightsEmail,
          PRIVACY_VERSION: site.legal.privacyVersion,
          TERMS_VERSION: site.legal.termsVersion,
          YEAR: String(new Date().getFullYear()),
        };
        return html.replace(
          /__([A-Z_]+)__/g,
          (_, key: string) => values[key] ?? _,
        );
      },
    },
  ],
  build: {
    rolldownOptions: {
      input: [
        "index.html",
        "privacidad.html",
        "terminos.html",
        "404.html",
        "contacto.html",
        ...(invueActiva ? ["invue.html"] : []),
      ],
    },
  },
});
