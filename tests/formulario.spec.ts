import { test, expect, type Page } from "@playwright/test";

function formulario(page: Page) {
  return page.locator("[data-formulario]");
}

async function abrir(page: Page) {
  await page.goto("/contacto.html");
  test.skip(
    (await page.locator("[data-formulario]").count()) === 0,
    "Formulario desactivado: compilar con FORMULARIO_ACTIVO=true",
  );
  await page.locator("[data-formulario]").scrollIntoViewIfNeeded();
}

async function responderCaptcha(page: Page) {
  const texto = (await formulario(page).locator("[data-captcha-pregunta]").textContent()) ?? "";
  const [, a, b] = texto.match(/(\d+) \+ (\d+)/) ?? [];
  await formulario(page).getByLabel("Respuesta de verificación").fill(String(Number(a) + Number(b)));
}

async function llenarHastaConsentimiento(page: Page, forma = "WhatsApp") {
  await formulario(page).getByLabel("Nombre", { exact: true }).fill("Ana Prueba");
  await page.keyboard.press("Enter");
  await formulario(page).getByLabel("Ciudad", { exact: true }).fill("Tegucigalpa");
  await page.keyboard.press("Enter");
  await formulario(page).locator("summary", { hasText: "Soporte técnico y asesoría" }).click();
  await formulario(page).getByText("Soporte técnico de equipos", { exact: true }).click();
  await expect(formulario(page).getByRole("button", { name: "Continuar" })).toBeVisible();
  await formulario(page).getByRole("button", { name: "Continuar" }).click();
  await formulario(page).getByLabel("Teléfono de ocho dígitos").fill("99990002");
  await page.keyboard.press("Enter");
  await formulario(page).getByText(forma, { exact: true }).click();
  await expect(formulario(page).getByLabel(/Acepto que Grupo ADPA/)).toBeVisible();
}

test("envío completo: se muestra recibido solo con 201 y el cuerpo cumple el contrato", async ({ page }) => {
  let cuerpo: Record<string, unknown> | null = null;
  await page.route("**/api/leads", async (ruta) => {
    cuerpo = ruta.request().postDataJSON();
    await ruta.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ id: "c3e8b1d2-5f4a-4c7e-9b06-2a1d8e7f3c49", estado: "nuevo" }),
    });
  });
  await abrir(page);
  await llenarHastaConsentimiento(page);
  await formulario(page).getByLabel(/Acepto que Grupo ADPA/).check();
  await responderCaptcha(page);
  await formulario(page).getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(formulario(page).getByText("Recibimos tu solicitud")).toBeVisible();
  expect(cuerpo).toMatchObject({
    version: 1,
    nombre: "Ana Prueba",
    telefono: "+50499990002",
    forma_contacto: "whatsapp",
    interes: "soporte_tecnico",
    servicio: "Soporte técnico de equipos",
    ciudad: "Tegucigalpa",
    consentimiento: { aceptado: true, version_aviso: "2026-11-adpa" },
    origen: { formulario: "contacto" },
    sitio_web: "",
  });
  expect((cuerpo as unknown as { envio_id: string }).envio_id).toMatch(/^[0-9a-f-]{36}$/);
});

test("teléfono incompleto: no avanza y explica qué falta", async ({ page }) => {
  let enviado = false;
  await page.route("**/api/leads", async (ruta) => {
    enviado = true;
    await ruta.fulfill({ status: 201, contentType: "application/json", body: "{}" });
  });
  await abrir(page);
  await formulario(page).getByLabel("Nombre", { exact: true }).fill("Ana Prueba");
  await page.keyboard.press("Enter");
  await formulario(page).getByLabel("Ciudad", { exact: true }).fill("Tegucigalpa");
  await page.keyboard.press("Enter");
  await formulario(page).locator("summary", { hasText: "Construcción y remodelación" }).click();
  await formulario(page).getByText("Pintura", { exact: true }).click();
  await formulario(page).getByRole("button", { name: "Continuar" }).click();
  await formulario(page).getByLabel("Teléfono de ocho dígitos").fill("9999");
  await page.keyboard.press("Enter");
  await expect(formulario(page).getByText("Escribe los 8 dígitos de tu teléfono.")).toBeVisible();
  await expect(formulario(page).getByLabel("Teléfono de ocho dígitos")).toBeVisible();
  expect(enviado).toBe(false);
});

test("sin consentimiento no se envía", async ({ page }) => {
  let enviado = false;
  await page.route("**/api/leads", async (ruta) => {
    enviado = true;
    await ruta.fulfill({ status: 201, contentType: "application/json", body: "{}" });
  });
  await abrir(page);
  await llenarHastaConsentimiento(page);
  await formulario(page).getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(formulario(page).getByText("Necesitamos tu consentimiento")).toBeVisible();
  expect(enviado).toBe(false);
});

test("error del servidor: no muestra recibido y conserva los datos", async ({ page }) => {
  await page.route("**/api/leads", async (ruta) => {
    await ruta.fulfill({ status: 500, contentType: "application/json", body: '{"error":"interno"}' });
  });
  await abrir(page);
  await llenarHastaConsentimiento(page);
  await formulario(page).getByLabel(/Acepto que Grupo ADPA/).check();
  await responderCaptcha(page);
  await formulario(page).getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(formulario(page).getByText("No pudimos enviar tu solicitud")).toBeVisible();
  await expect(formulario(page).getByText("Recibimos tu solicitud")).toBeHidden();
  await expect(formulario(page).getByLabel(/Acepto que Grupo ADPA/)).toBeChecked();
});

test("límite de solicitudes muestra un mensaje específico", async ({ page }) => {
  await page.route("**/api/leads", async (ruta) => {
    await ruta.fulfill({
      status: 429,
      headers: { "Retry-After": "30" },
      contentType: "application/json",
      body: '{"error":"demasiadas_solicitudes"}',
    });
  });
  await abrir(page);
  await llenarHastaConsentimiento(page);
  await formulario(page).getByLabel(/Acepto que Grupo ADPA/).check();
  await responderCaptcha(page);
  await formulario(page).getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(formulario(page).getByText("Recibimos muchas solicitudes")).toBeVisible();
});

test("el campo trampa queda fuera de la vista y no tiene foco", async ({ page }) => {
  await abrir(page);
  const trampa = page.locator('input[name="sitio_web"]');
  await expect(trampa).toHaveAttribute("tabindex", "-1");
  const caja = await trampa.boundingBox();
  expect(caja === null || caja.x < 0 || caja.width < 2).toBeTruthy();
});

test("la ciudad es opcional y el nombre obligatorio", async ({ page }) => {
  await abrir(page);
  await formulario(page).getByRole("button", { name: "Continuar" }).click();
  await expect(formulario(page).getByText("Escribe tu nombre para poder atenderte.")).toBeVisible();
  await formulario(page).getByLabel("Nombre", { exact: true }).fill("Ana Prueba");
  await page.keyboard.press("Enter");
  await expect(formulario(page).getByRole("button", { name: "Omitir" })).toBeVisible();
  await formulario(page).getByRole("button", { name: "Omitir" }).click();
  await expect(formulario(page).locator("summary", { hasText: "Construcción y remodelación" })).toBeVisible();
});

test("el nombre no acepta números ni símbolos", async ({ page }) => {
  await abrir(page);
  await formulario(page).getByLabel("Nombre", { exact: true }).fill("Bot 123");
  await page.keyboard.press("Enter");
  await expect(formulario(page).getByText("Escribe tu nombre con letras, sin números ni símbolos.")).toBeVisible();
});

test("una respuesta incorrecta en la verificación no envía", async ({ page }) => {
  let enviado = false;
  await page.route("**/api/leads", async (ruta) => {
    enviado = true;
    await ruta.fulfill({ status: 201, contentType: "application/json", body: "{}" });
  });
  await abrir(page);
  await llenarHastaConsentimiento(page);
  await formulario(page).getByLabel(/Acepto que Grupo ADPA/).check();
  await formulario(page).getByLabel("Respuesta de verificación").fill("999");
  await formulario(page).getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(formulario(page).getByText("La respuesta de verificación no es correcta.")).toBeVisible();
  expect(enviado).toBe(false);
});
