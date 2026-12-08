import { test, expect } from "@playwright/test";

test("el mapa no se carga hasta pedirlo y muestra el punto de la ubicación", async ({ page }) => {
  const externos: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173")) externos.push(r.url());
  });
  await page.goto("/contacto.html");
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(externos).toEqual([]);
  await page.getByRole("button", { name: "Mostrar mapa" }).click();
  const marco = page.locator('iframe[title="Mapa de ubicación de Grupo ADPA en Tegucigalpa"]');
  await expect(marco).toHaveAttribute("src", /google\.com\/maps\?q=14\.1000833,-87\.1935833/);
});

test("la política permite solo Google Maps como marco", async ({ request }) => {
  const respuesta = await request.get("/contacto.html");
  expect(respuesta.headers()["content-security-policy"]).toContain("frame-src https://www.google.com");
});
