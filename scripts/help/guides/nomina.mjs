// Capturas de la guía "Generar y pagar una nómina"
// (src/screens/help/guides/nomina.md): arma una nómina con el ciclo de demo,
// la guarda, la revisa, la paga y le adjunta los comprobantes. Carla Rojas
// cobra en efectivo, así GRUPO NORTE tiene gente por transferencia y en
// efectivo.
import { pinPayrollDates, seedCashWorkers } from "../seed.mjs";
import { attachFiles } from "../lib.mjs";
import { demoPdf } from "../demoFiles.mjs";

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title, exact: true }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

export async function run({ page, base, login, shot }) {
  await seedCashWorkers(["Carla Rojas Fuentes"]);
  await login();
  await page.goto(`${base}/payroll`);
  await page.getByText("Ciclos con pendiente").first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(1000);

  // Elegir los ciclos.
  const cycleBox = page.getByRole("checkbox").first();
  await cycleBox.check();
  const proceed = page.getByRole("button", { name: "Continuar →" });
  const search = page.getByPlaceholder("Buscar ciclo o faena...");
  const list = page.locator("div", { has: page.getByText("Fundo Los Aromos/Cuartel Norte/Ciclo 1") }).filter({ has: page.getByText("1 ciclo") }).last();
  await shot(page, "01-elegir-ciclos", [search.locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]"), list], { pad: 6, marks: [cycleBox] });
  await shot(page, "02-continuar", proceed.locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]"), { pad: 0, marks: [proceed] });

  // La vista previa.
  await proceed.click();
  const save = page.getByRole("button", { name: "Guardar nómina" });
  await save.waitFor({ timeout: 60000 });
  await page.waitForTimeout(1000);
  const lastRow = page.getByText("Felipe Torres", { exact: false }).last();
  const review = page.getByTitle("Ver la revisión de la nómina");
  await shot(page, "03-vista-previa", [save.locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]"), lastRow], { pad: 8, marks: [save, review] });

  // La revisión.
  await review.click();
  const checks = modal(page, "🔎 Revisión de la nómina");
  await checks.waitFor();
  const noContract = checks.getByRole("button", { name: /Sin contrato/ }).first();
  await noContract.click();
  await page.waitForTimeout(500);
  await shot(page, "04-revision", checks, { pad: 0, marks: [noContract] });
  await page.keyboard.press("Escape");
  await checks.waitFor({ state: "detached" });

  // Guardar y ver el historial.
  await save.click();
  await page.getByText("Marcar pagada").first().waitFor({ timeout: 60000 });
  await pinPayrollDates();
  await page.getByRole("button", { name: /Recargar datos/ }).click();
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: /Historial Nómina/ }).click();
  const markPaid = page.getByRole("button", { name: "✓ Marcar pagada" }).first();
  await markPaid.waitFor();
  const more = page.getByRole("button", { name: "Más acciones" }).first();
  await shot(page, "05-historial", [page.locator("thead").first(), markPaid.locator("xpath=ancestor::tr[1]")], { pad: 0, marks: [markPaid, more] });

  // El menú ⋯ de la nómina.
  await more.click();
  const bankOnly = page.getByText("Solo transferencias").first();
  await bankOnly.waitFor();
  const menu = bankOnly.locator("xpath=ancestor::div[contains(@class,'shadow')][1]");
  await shot(page, "06-mas-acciones", menu, { pad: 4 });
  await more.click();
  await menu.waitFor({ state: "detached" });

  // El detalle: resumen, imprimir y descargar.
  await page.getByText("2026OctubreSemana41").first().click();
  const detailTitle = page.getByRole("heading", { name: "2026OctubreSemana41" });
  await detailTitle.waitFor();
  await page.waitForTimeout(1500);
  const detail = detailTitle.locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  await shot(page, "07-detalle", detail, { pad: 0 });

  // Los trabajadores por grupo.
  const byGroup = detail.getByRole("button", { name: "👥 Por grupo" });
  await byGroup.click();
  const north = detail.getByRole("button", { name: /GRUPO NORTE/ }).locator("xpath=ancestor::div[contains(@class,'rounded border')][1]");
  await north.waitFor();
  await north.evaluate((el) => el.scrollIntoView({ block: "end" }));
  await shot(page, "08-por-grupo", [north, byGroup], { pad: 6, marks: [byGroup] });
  const download = page.getByRole("button", { name: /Descargar/ }).last();
  await download.click();
  const xlsx = page.getByText("XLSX completo").first();
  await xlsx.waitFor();
  await shot(page, "09-descargar", xlsx.locator("xpath=ancestor::div[contains(@class,'shadow')][1]"), { pad: 4 });
  await download.click();
  await xlsx.waitFor({ state: "detached" });
  const print = page.getByRole("button", { name: /Imprimir/ }).last();
  await print.click();
  const receipts = page.getByText("Comprobantes efectivo").first();
  await receipts.waitFor();
  await shot(page, "10-imprimir", receipts.locator("xpath=ancestor::div[contains(@class,'shadow')][1]"), { pad: 4 });

  // El comprobante de efectivo de GRUPO NORTE, con quienes cobraron por
  // transferencia bajo la firma.
  const [sheet] = await Promise.all([page.waitForEvent("popup"), receipts.click()]);
  await sheet.waitForLoadState();
  const receipt = sheet.locator("section.receipt", { has: sheet.locator(".transfer-block") }).first();
  await receipt.waitFor();
  await shot(sheet, "11-comprobante", receipt, { pad: 0 });
  await sheet.close();
  await detail.getByRole("button", { name: /Cerrar/ }).first().click();
  await detail.waitFor({ state: "detached" });

  // Marcar pagada y cerrar el ciclo.
  await markPaid.click();
  const payModal = modal(page, "Marcar como pagada");
  await payModal.locator("input").first().fill("Pagado");
  await shot(page, "12-marcar-pagada", payModal, { pad: 0 });
  await payModal.getByRole("button", { name: "Confirmar", exact: true }).click();
  const closeModal = modal(page, "🔒 Cerrar ciclos pagados");
  await closeModal.waitFor({ timeout: 60000 });
  await shot(page, "13-cerrar-ciclos", closeModal, { pad: 0 });
  await closeModal.getByRole("button", { name: "Ahora no", exact: true }).click();
  await closeModal.waitFor({ state: "detached" });

  // Los comprobantes del pago, en el detalle.
  await page.getByText("2026OctubreSemana41").first().click();
  const paidDetail = modal(page, "2026OctubreSemana41");
  await paidDetail.waitFor();
  await page.waitForTimeout(1500);
  await paidDetail.getByRole("button", { name: /📎 Adjuntos/ }).click();
  const files = modal(page, "Adjuntos · 2026OctubreSemana41");
  await attachFiles(page, files, [
    demoPdf("transferencias-semana-41.pdf", {
      title: "Comprobante de pago de nómina",
      lines: ["Nómina 2026OctubreSemana41", "Transferencias realizadas el 09-10-2026"],
    }),
    demoPdf("comprobantes-efectivo-firmados.pdf", {
      title: "Comprobantes de efectivo",
      lines: ["Nómina 2026OctubreSemana41", "Hojas firmadas por cada grupo"],
    }),
  ]);
  await shot(page, "14-adjuntos", files, { pad: 0, marks: [files.getByRole("button", { name: "📎 Elegir archivos" })] });
}
