// Capturas de la guía "Transportes" (src/screens/help/guides/transportes.md):
// los transportistas con su buscador, uno nuevo, su cuenta para transferirle,
// las vueltas de un día del ciclo, una vuelta nueva, la lista de vueltas, las
// vueltas sin precio, el resumen de un transportista con una quincena abierta
// encima y la lista en el teléfono.
import { PHONE, login as loginOn, preparePage } from "../lib.mjs";
import { DEMO_CYCLE, DEMO_DAYS, seedFortnight, seedLaborTypes, seedTransports } from "../seed.mjs";

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

// El día del ciclo como lo muestra la lista de días: "Lun 05/10".
const dayLabel = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;

// El campo con esa etiqueta.
const field = (scope, label) => scope.locator("label", { hasText: new RegExp(`^${label}`) }).locator("input, select").first();

// Cierra un formulario sin guardar.
async function discard(page, form, button = "Cancelar") {
  await form.getByRole("button", { name: button, exact: true }).click();
  const confirm = page.getByRole("button", { name: "Descartar cambios", exact: true });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await form.waitFor({ state: "detached" });
}

export async function run({ browser, page, base, login, shot }) {
  await seedLaborTypes();
  await seedTransports();
  await seedFortnight();
  await login();
  await page.goto(`${base}/transports`);
  await page.getByText("Transportes Ríos Ltda.").first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(800);

  // Las tarjetas de los transportistas.
  const addCarrier = page.getByRole("button", { name: "+ Transportista" });
  const unpriced = page.getByRole("button", { name: /Vueltas sin precio/ });
  const search = page.getByRole("searchbox", { name: "Buscar transportistas" });
  const cards = page.getByText("Transportes Ríos Ltda.").first().locator("xpath=ancestor::div[contains(@class,'grid')][1]");
  await shot(page, "01-transportistas", [page.getByRole("heading", { name: "Transportes" }), cards], {
    pad: 8,
    marks: [search, unpriced, addCarrier],
  });

  // Un transportista nuevo, con su vehículo.
  await addCarrier.click();
  const carrierForm = modal(page, "Nuevo transportista");
  await field(carrierForm, "Alias").fill("Buses Maipo");
  await field(carrierForm, "Nombre").fill("Buses Maipo SpA");
  await field(carrierForm, "Tarifa por defecto").fill("22000");
  // El alias del vehículo se pide en un aviso del navegador.
  page.once("dialog", (d) => d.accept("Bus A"));
  await carrierForm.getByRole("button", { name: "+ Vehículo" }).click();
  await carrierForm.getByPlaceholder("alias").last().waitFor();
  await carrierForm.getByPlaceholder("patente (opc.)").last().fill("PRTS45");
  await carrierForm.getByPlaceholder("capacidad").last().fill("44");
  await shot(page, "02-transportista", carrierForm, { pad: 0 });
  await discard(page, carrierForm);

  // La cuenta para transferirle, desde el menú de su tarjeta.
  await page.getByRole("button", { name: "Más acciones de Ríos", exact: true }).click();
  await page.getByRole("menuitem", { name: /la cuenta/ }).click();
  const bankForm = modal(page, "Cuenta de Ríos");
  await field(bankForm, "N° de cuenta").waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  await shot(page, "10-cuenta", bankForm, { pad: 0, marks: [bankForm.getByRole("button", { name: "Cuenta RUT" })] });
  await discard(page, bankForm);

  // Las vueltas de un día del ciclo.
  await page.goto(`${base}/cycles/${DEMO_CYCLE}`);
  await page.getByText("Ana Pérez Soto").first().waitFor({ timeout: 120000 });
  await page.getByRole("button", { name: "🚐 Transportes" }).click();
  const cycleTrips = modal(page, /^🚐 Transportes —/);
  const day = cycleTrips.getByRole("button", { name: new RegExp(dayLabel(DEMO_DAYS[0])) });
  await day.click();
  await cycleTrips.getByText("Ríos").first().waitFor({ timeout: 60000 });
  const addTrip = cycleTrips.getByRole("button", { name: "+ Agregar vuelta" });
  await page.waitForTimeout(500);
  await shot(page, "03-vueltas-del-ciclo", cycleTrips, { pad: 0, marks: [day, addTrip] });

  // Una vuelta nueva.
  await addTrip.click();
  const tripForm = modal(page, "Agregar vuelta");
  await tripForm.getByPlaceholder("Buscar por alias, nombre o vehículo…").fill("Furgón");
  await page.keyboard.press("Enter");
  // El recorrido y la tarifa llegan propuestos, y así se capturan.
  const routeHint = tripForm.getByText(/Sugerido de la vuelta del/);
  const rateHint = tripForm.getByText(/Lo que se le pagó el|Su tarifa por defecto/).first();
  await routeHint.waitFor({ timeout: 60000 });
  await rateHint.waitFor({ timeout: 60000 });
  await field(tripForm, "N° personas").fill("9");
  await field(tripForm, "Cantidad de vueltas").fill("1");
  await page.waitForTimeout(500);
  await shot(page, "04-agregar-vuelta", tripForm, { pad: 0, marks: [routeHint, rateHint] });
  await tripForm.getByRole("button", { name: "Agregar vuelta", exact: true }).click();
  await tripForm.waitFor({ state: "detached", timeout: 60000 });
  await page.keyboard.press("Escape");
  await cycleTrips.waitFor({ state: "detached" });

  // La lista de vueltas.
  await page.goto(`${base}/transports`);
  await page.getByRole("button", { name: "Vueltas", exact: true }).click();
  await page.getByText("Total filtrado").waitFor({ timeout: 60000 });
  const expandAll = page.getByRole("button", { name: /Expandir todos/ });
  await expandAll.click();
  await page.waitForTimeout(800);
  await shot(page, "05-vueltas", page.locator("main"), { pad: 0, marks: [expandAll] });

  // Las vueltas sin precio.
  await page.getByRole("button", { name: "Transportistas", exact: true }).click();
  await page.getByRole("button", { name: /Vueltas sin precio/ }).click();
  const unpricedModal = modal(page, /Vueltas sin precio/);
  const useDefault = unpricedModal.getByRole("button", { name: /^Usar / }).first();
  await useDefault.click();
  await page.waitForTimeout(500);
  await shot(page, "06-sin-precio", unpricedModal, { pad: 0, marks: [useDefault, unpricedModal.getByRole("button", { name: /^Guardar/ })] });
  await discard(page, unpricedModal, "Cerrar");

  // El resumen de un transportista.
  await page.getByText("Transportes Ríos Ltda.").first().click();
  const summary = modal(page, "📊 Resumen — Ríos");
  await summary.getByText(/Vueltas sin resumen/).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  const fortnightName = summary.getByRole("button", { name: /^Quincena 1-15 de Octubre/ });
  const bankPanel = summary.getByText("🏦 Cuenta para transferirle");
  await shot(page, "07-resumen-transportista", summary, { pad: 0, marks: [bankPanel, fortnightName] });

  // La quincena, abierta desde el resumen, con Ríos destacado.
  await fortnightName.click();
  const fortnight = modal(page, "📅 Quincena 1-15 de Octubre");
  await fortnight.locator("tr[data-highlighted]").getByText("Ríos").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot(page, "09-quincena-del-transportista", fortnight, { pad: 0 });
  await page.keyboard.press("Escape");
  await fortnight.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
  await summary.waitFor({ state: "detached" });

  // En el teléfono: las vueltas en tarjetas.
  const phone = await browser.newContext({ viewport: PHONE, locale: "es-CL", timezoneId: "America/Santiago", isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await preparePage(p);
  await loginOn(p, base);
  await p.goto(`${base}/transports`);
  await p.getByRole("button", { name: "Vueltas", exact: true }).click();
  await p.getByText("Total filtrado").waitFor({ timeout: 120000 });
  await p.getByRole("button", { name: /Expandir todos/ }).click();
  await p.getByRole("button", { name: /Expandir todos/ }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await p.waitForTimeout(800);
  await shot(p, "08-telefono", null);
  await phone.close();
}
