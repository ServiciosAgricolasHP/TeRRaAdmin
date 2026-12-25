// Capturas de la guía "Anotar jornadas en la grilla del ciclo"
// (src/screens/help/guides/grilla-del-ciclo.md), sobre el ciclo de demo, e
// importar la cosecha de la empresa en un ciclo de cerezas
// (`seedHarvestImport`, con el archivo `demoHarvestFile`) y limpiar esa
// labor.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { attendanceSheetPhoto } from "../demoFiles.mjs";
import { PHONE, login as loginOn, preparePage } from "../lib.mjs";
import { DEMO_CYCLE, DEMO_WORKERS, HARVEST_CYCLE, demoHarvestFile, seedHarvestImport } from "../seed.mjs";

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

export async function run({ browser, page, base, login, shot }) {
  await login();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("cycleDetail.")) localStorage.removeItem(k); });

  // Abrir un ciclo desde Faenas.
  await page.locator("[draggable]").filter({ hasText: "Fundo Los Aromos" }).first().click();
  await page.getByText("Cuartel Norte").first().waitFor();
  const open = page.getByRole("link", { name: "Abrir", exact: true }).first();
  await open.waitFor();
  await shot(page, "01-abrir-ciclo", page.locator("main"), { pad: 0, marks: [open] });
  await open.click();
  await page.waitForURL(new RegExp(`/cycles/${DEMO_CYCLE}$`));
  await page.getByText("Ana Pérez Soto").first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);

  // Helpers de la grilla: una celda por nombre y día, y la fila de la derecha.
  const rowIndexOf = (name) => page.locator(".ag-pinned-left-cols-container .ag-row", { hasText: name }).first().getAttribute("row-index");
  const cell = async (name, day) => page.locator(`.ag-center-cols-container .ag-row[row-index="${await rowIndexOf(name)}"] .ag-cell[col-id="${day}"]`).first();
  const nameCell = async (name) => page.locator(`.ag-pinned-left-cols-container .ag-row[row-index="${await rowIndexOf(name)}"]`).first();
  const rightCell = async (name) => page.locator(`.ag-pinned-right-cols-container .ag-row[row-index="${await rowIndexOf(name)}"]`).first();
  const header = (colId) => page.locator(`.ag-header-cell[col-id="${colId}"]`).first();
  const nameHeader = page.locator(".ag-pinned-left-header").first();

  // La pantalla: labores, precios por día y grilla.
  const tabs = page.getByRole("button", { name: "+ Labor", exact: true }).locator("xpath=..");
  const prices = page.getByText("Precios por día", { exact: false }).first().locator("xpath=ancestor::div[contains(@class,'rounded')][1]");
  const grid = page.locator(".ag-root-wrapper").first();
  await shot(page, "02-pantalla", page.locator("main"), { pad: 0, marks: [tabs, prices, grid] });

  // El precio sugerido en una celda vacía.
  const suggested = (await cell("Ana Pérez Soto", "2026-10-08")).locator('[title^="Click: usar precio sugerido"]');
  await suggested.waitFor();
  await shot(page, "03-precio-sugerido", [
    nameHeader, header("2026-10-07"), await cell("Carla Rojas Fuentes", "2026-10-09"),
  ], { pad: 6, marks: [suggested] });

  // Los precios por día, con el del 8 de octubre marcado.
  const dayPrice = prices.locator("input").nth(1);
  // Las tres primeras tarjetas, con su "personas" abajo.
  const people = prices.getByText(/personas/);
  await shot(page, "04-precios-del-dia", [prices.getByText("Precios por día", { exact: false }).first(), people.first(), people.nth(2), prices.locator("input").nth(2)], { pad: 14, marks: [dayPrice] });

  // Varias celdas elegidas con Shift.
  await (await cell("Ana Pérez Soto", "2026-10-07")).click({ position: { x: 6, y: 6 } });
  await (await cell("Diego Muñoz Vera", "2026-10-07")).click({ position: { x: 6, y: 6 }, modifiers: ["Shift"] });
  await shot(page, "05-varias-celdas", [
    nameHeader, header("2026-10-06"), await cell("Diego Muñoz Vera", "2026-10-08"),
  ], { pad: 6 });
  await page.keyboard.press("Escape");

  // Agregar a una persona: el buscador con un resultado.
  await page.getByRole("button", { name: "+ Trabajador", exact: true }).first().click();
  const picker = page.getByRole("heading", { name: "Agregar trabajador" }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  await picker.getByLabel("Buscar por RUT, nombre o apellido").fill("Gloria");
  const result = picker.getByText("Gloria Herrera Pino").first();
  await result.waitFor();
  await shot(page, "06-agregar-persona", picker, { pad: 0, marks: [result] });

  // La ficha nueva parte con lo buscado, y avisa del nombre parecido.
  await picker.getByLabel("Buscar por RUT, nombre o apellido").fill("Ana Peres Soto");
  await picker.getByText("Sin coincidencias.").waitFor();
  await picker.getByRole("button", { name: "+ Crear nuevo trabajador" }).click();
  const lookalike = picker.getByText(/Ya hay una ficha con nombre parecido/);
  await lookalike.waitFor();
  await shot(page, "06-crear-trabajador", picker, { pad: 0, marks: [lookalike] });
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "detached" });

  // Agregar y quitar días.
  const addDay = page.getByRole("button", { name: "+ Día", exact: true }).first();
  const removeDay = page.getByTitle(/Click para quitar el día/).first();
  await shot(page, "07-agregar-dia", addDay.locator("xpath=.."), { pad: 10, marks: [addDay] });
  await shot(page, "07-quitar-dia", [removeDay, page.getByTitle(/Click para quitar el día/).last()], { pad: 10, marks: [removeDay] });

  // Una nota del día con la hoja de asistencia: el escáner la limpia (las
  // esquinas y la hoja lista), se sube y se guarda la nota.
  await page.locator(".ag-header-cell", { hasText: "2026-10-05" }).getByTitle("Agregar anotación del día").click();
  const note = page.getByPlaceholder(/día con lluvia leve/);
  await note.fill("Llovió en la tarde; se trabajó hasta las 15:00.");
  const noteModal = note.locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  const sheet = await attendanceSheetPhoto("asistencia-05-10.jpg", {
    title: "Hoja de asistencia",
    subtitle: "Fundo Los Aromos · Cuartel Norte · 05-10-2026",
    rows: ["Ana Pérez Soto", "Bruno Díaz Mella", "Carla Rojas Fuentes", "Diego Muñoz Vera", "Felipe Torres Lagos"]
      .map((name, i) => [name, i === 2 ? "08:15" : "08:00", "15:00"]),
  });
  await noteModal.locator("input[type=file][multiple]").setInputFiles([sheet]);
  const scan = modal(page, /^✨ Limpiar la foto/);
  const nextStep = scan.getByRole("button", { name: "Siguiente ▶" });
  await nextStep.waitFor({ timeout: 60000 });
  await scan.locator(".animate-pulse").waitFor({ state: "detached", timeout: 60000 });
  await page.waitForTimeout(800);
  await shot(page, "08-limpiar-esquinas", scan, { pad: 0, marks: [scan.getByRole("button", { name: "⤢ Toda la foto" }), nextStep] });
  await nextStep.click();
  const clean = scan.getByAltText("La hoja limpia");
  await clean.waitFor({ timeout: 60000 });
  const useIt = scan.getByRole("button", { name: "Usar esta" });
  await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await clean.elementHandle(), { timeout: 60000 });
  await useIt.and(page.locator(":enabled")).waitFor({ timeout: 60000 });
  await shot(page, "08-limpiar-lista", scan, { pad: 0, marks: [scan.getByRole("button", { name: "✨ Limpia" }), useIt] });
  await useIt.click();
  await noteModal.getByRole("button", { name: /^Ver / }).first().waitFor({ timeout: 60000 });
  await page.waitForFunction((el) => [...el.querySelectorAll("img")].every((img) => img.complete && img.naturalWidth > 0), await noteModal.elementHandle(), { timeout: 60000 });
  const saved = page.getByText(/^(Adjunto guardado|\d+ adjuntos guardados)$/).first();
  await saved.waitFor({ timeout: 60000 }).catch(() => {});
  await saved.waitFor({ state: "hidden", timeout: 30000 }).catch(() => {});
  await shot(page, "08-nota-del-dia", noteModal, { pad: 0 });
  await noteModal.getByRole("button", { name: "Guardar", exact: true }).click();
  await noteModal.waitFor({ state: "detached" });

  // Sueldo mensual: la fila con la M verde y la asistencia.
  const elenaM = (await rightCell("Elena Castro Paz")).getByTitle(/Pago mensual activo/);
  await shot(page, "09-mensual", [
    nameHeader, await nameCell("Elena Castro Paz"), await rightCell("Elena Castro Paz"),
  ], { pad: 6, marks: [elenaM] });

  // Por grupo y con producción.
  const byGroup = page.getByRole("button", { name: "Por grupo", exact: true }).first();
  await byGroup.click();
  await page.getByText("GRUPO NORTE").first().waitFor();
  const views = byGroup.locator("xpath=../..");
  await shot(page, "10-por-grupo", [views, grid], {
    pad: 8, marks: [byGroup, page.getByRole("button", { name: "Con producción", exact: true }).first()],
  });
  await page.getByRole("button", { name: "Todos", exact: true }).first().click();

  // En el teléfono: la lista de personas.
  const phone = await browser.newContext({ viewport: PHONE, locale: "es-CL", timezoneId: "America/Santiago", isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await preparePage(p);
  await loginOn(p, base);
  await p.goto(`${base}/cycles/${DEMO_CYCLE}`);
  await p.getByText("Ana Pérez Soto").first().waitFor({ timeout: 120000 });
  // La lista arriba, desde "Ver grilla completa".
  await p.getByRole("button", { name: /Ver grilla completa/ }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await p.waitForTimeout(800);
  await shot(p, "11-telefono", null);
  await phone.close();

  // Importar la cosecha de la empresa.
  await seedHarvestImport();
  const file = path.join(os.tmpdir(), "cosecha-demo.json");
  fs.writeFileSync(file, JSON.stringify(demoHarvestFile()));
  await page.goto(`${base}/cycles/${HARVEST_CYCLE}`);
  const importBtn = page.getByRole("button", { name: "📥 Importar cosecha" });
  await importBtn.waitFor({ timeout: 120000 });
  await importBtn.click();
  const imp = modal(page, /^Importar cosecha/);
  await imp.locator("input[type=file]").setInputFiles(file);
  await imp.getByText("CHANGA CEREZAS 5 A 6 OCTUBRE.xlsx").waitFor();
  const next = imp.getByRole("button", { name: "Siguiente ›" });
  await shot(page, "12-importar-archivo", imp, { pad: 0, marks: [imp.locator("fieldset"), next] });
  await next.click();
  const felipe = DEMO_WORKERS[5];
  const felipeSel = imp.getByRole("combobox", { name: "Ficha de FELIPE TORRES LAGOS" });
  const felipeOption = (await felipeSel.locator("option").allTextContents()).find((o) => o.startsWith(`Ficha: ${felipe.name}`));
  await felipeSel.selectOption({ label: felipeOption });
  const miguelSel = imp.getByRole("combobox", { name: "Ficha de MIGUEL TAPIA ROJAS" });
  const miguelSearch = imp.locator("li", { hasText: "MIGUEL TAPIA ROJAS" }).getByRole("button", { name: "🔍 Buscar otra ficha" });
  await shot(page, "13-importar-personas", imp, { pad: 0, marks: [felipeSel, miguelSel, miguelSearch] });
  await miguelSel.selectOption("skip");
  await next.click();
  await imp.getByText("✓ Calza con lo que se importa").waitFor();
  const importNow = imp.getByRole("button", { name: "Importar", exact: true });
  await shot(page, "14-importar-revisar", imp, { pad: 0, marks: [importNow] });

  // Limpiar la labor recién importada.
  await importNow.click();
  await imp.waitFor({ state: "detached", timeout: 60000 });
  await page.getByRole("button", { name: "🧹 Limpiar labor" }).click();
  const clear = modal(page, /^Limpiar la labor/);
  await clear.locator("input[type=text]").fill("limpiar");
  await shot(page, "15-limpiar-labor", clear, { pad: 0, marks: [clear.locator("input[type=text]"), clear.getByRole("button", { name: "Limpiar", exact: true })] });
  await clear.getByRole("button", { name: "Cancelar", exact: true }).click();
}
