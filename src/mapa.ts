// Mapa de ubicación: se carga solo cuando la persona lo pide (mismo punto que Correduría Deras).
const LAT = "14.1000833";
const LNG = "-87.1935833";

export function initMapa(): void {
  const boton = document.querySelector<HTMLButtonElement>("[data-mapa-cargar]");
  const contenedor = document.querySelector<HTMLElement>("[data-mapa]");
  if (!boton || !contenedor) return;
  boton.addEventListener("click", () => {
    const marco = document.createElement("iframe");
    marco.className = "mapa-marco";
    marco.title = "Mapa de ubicación de Grupo ADPA en Tegucigalpa";
    marco.loading = "lazy";
    marco.referrerPolicy = "no-referrer-when-downgrade";
    marco.src = `https://www.google.com/maps?q=${LAT},${LNG}&z=17&output=embed`;
    contenedor.replaceChildren(marco);
  });
}
