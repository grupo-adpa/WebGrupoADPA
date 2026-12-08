import { test, expect } from "@playwright/test";

test("el mapa de ubicación se muestra siempre, sin pedirlo", async ({ page }) => {
  await page.goto("/contacto.html");
  const mapa = page.locator(".mapa iframe, .mapa img");
  await expect(mapa).toHaveCount(1);
  await expect(mapa).toBeVisible();
  const src = (await mapa.getAttribute("src")) ?? "";
  expect(src).toContain("14.1000833");
  expect(src).toContain("-87.1935833");
});

test("la política permite solo Google Maps como marco e imagen", async ({ request }) => {
  const respuesta = await request.get("/contacto.html");
  const csp = respuesta.headers()["content-security-policy"];
  expect(csp).toContain("frame-src https://www.google.com");
  expect(csp).toContain("img-src 'self' https://maps.googleapis.com");
});
