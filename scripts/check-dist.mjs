import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "parse5";
const errors = [];
let count = 0;
// Única imagen remota permitida: el mapa estático de contacto. Solo existe si
// MAPS_API_KEY está definida al construir; sin clave, la página usa un iframe.
const MAPAS_ESTATICO = "https://maps.googleapis.com/maps/api/staticmap?";
function remotoPermitido(tag, name, value) {
  return tag === "img" && name === "src" && value.startsWith(MAPAS_ESTATICO);
}
// Solo origen y ruta: el query puede llevar la clave y no debe imprimirse.
function describirRemoto(value) {
  try {
    const u = new URL(value);
    return `${u.origin}${u.pathname}`;
  } catch {
    return "(URL no válida)";
  }
}
async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await scan(path);
    else if (/\.(html|svg)$/.test(path)) {
      const html = await readFile(path, "utf8");
      const visit = (node) => {
        const attrs = Object.fromEntries(
          (node.attrs ?? []).map((a) => [a.name, a.value]),
        );
        if (
          node.tagName === "style" ||
          (node.tagName === "script" &&
            !attrs.src &&
            attrs.type !== "application/ld+json")
        )
          errors.push(`${path}: ${node.tagName} en línea`);
        for (const [name, value] of Object.entries(attrs)) {
          if (
            name === "style" ||
            /^on/i.test(name) ||
            /^javascript:/i.test(value)
          )
            errors.push(`${path}: atributo prohibido ${name}`);
          if (
            ["src", "href"].includes(name) &&
            /^https?:/.test(value) &&
            ["script", "link", "img"].includes(node.tagName) &&
            attrs.rel !== "canonical" &&
            !remotoPermitido(node.tagName, name, value)
          )
            errors.push(
              `${path}: recurso remoto ${describirRemoto(value)}`,
            );
        }
        for (const child of node.childNodes ?? []) visit(child);
        if (node.content) visit(node.content);
      };
      visit(parse(html));
      if (/__[A-Z_]+__/.test(html))
        errors.push(`${path}: configuración sin resolver`);
      count++;
    }
  }
}
await scan("dist");
if (errors.length) throw new Error(errors.join("\n"));
console.log(
  `${count} archivos HTML/SVG verificados: sin código en línea ni recursos remotos.`,
);
