import { test, expect, type Page, type Request } from "@playwright/test";

const activa = process.env.MEDICION_ACTIVA === "true";

function eventosDe(solicitudes: Request[]) {
  return solicitudes.filter((r) => r.url().endsWith("/api/medicion") && r.method() === "POST");
}

async function vaciarCola(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.waitForTimeout(300);
}

test.describe("medición propia", () => {
  test.skip(!activa, "Medición desactivada: compilar con MEDICION_ACTIVA=true");

  test("envía vistas y clics sin cookies ni almacenamiento", async ({ page, context }) => {
    const cuerpos: string[] = [];
    await page.route("**/api/medicion", async (ruta) => {
      cuerpos.push(ruta.request().postData() ?? "");
      await ruta.fulfill({ status: 204 });
    });
    await page.goto("/");
    await page.mouse.click(120, 260);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    await vaciarCola(page);
    expect(cuerpos.length).toBeGreaterThan(0);
    const tipos = cuerpos.flatMap((c) => (JSON.parse(c).eventos as { tipo: string }[]).map((e) => e.tipo));
    expect(tipos).toContain("vista");
    expect(await context.cookies()).toEqual([]);
  });

  test("ningún evento contiene texto escrito por el visitante ni datos del formulario", async ({ page }) => {
    const solicitudes: Request[] = [];
    page.on("request", (r) => solicitudes.push(r));
    await page.goto("/contacto.html");
    test.skip((await page.locator("[data-formulario]").count()) === 0, "Compilar también con FORMULARIO_ACTIVO=true");
    await page.locator('[data-formulario] input[name="nombre"]').click();
    await vaciarCola(page);
    for (const r of eventosDe(solicitudes)) {
      const texto = r.postData() ?? "";
      expect(texto).not.toMatch(/"(nombre|telefono|correo|mensaje|ciudad|texto)"/);
      expect(texto).not.toContain('"zona":"formulario"');
    }
  });

  test("Do Not Track desactiva el envío", async ({ browser }) => {
    const contexto = await browser.newContext();
    await contexto.addInitScript(() => {
      Object.defineProperty(navigator, "doNotTrack", { get: () => "1" });
    });
    const pagina = await contexto.newPage();
    const solicitudes: Request[] = [];
    pagina.on("request", (r) => solicitudes.push(r));
    await pagina.goto("/");
    await pagina.waitForTimeout(300);
    expect(eventosDe(solicitudes)).toHaveLength(0);
    await contexto.close();
  });

  test("sin almacenamiento local ni de sesión", async ({ page }) => {
    await page.goto("/");
    const guardado = await page.evaluate(() => [localStorage.length, sessionStorage.length]);
    expect(guardado).toEqual([0, 0]);
  });
});

test("con la bandera apagada no se envía nada", async ({ page }) => {
  test.skip(activa, "Solo aplica con la medición desactivada");
  const solicitudes: Request[] = [];
  page.on("request", (r) => solicitudes.push(r));
  await page.goto("/");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  expect(eventosDe(solicitudes)).toHaveLength(0);
});
