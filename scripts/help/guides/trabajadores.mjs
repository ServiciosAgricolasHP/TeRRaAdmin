// Capturas de la guía "Trabajadores" (src/screens/help/guides/trabajadores.md):
// la lista con sus filtros, un trabajador nuevo con un posible duplicado, la
// forma de pago de quien cobra en la cuenta de otra persona, el líder que
// comparte su cuenta con su grupo (`seedLeaderAccount`), los datos
// personales, la ficha para compartir, el resumen de una persona, unir una
// ficha duplicada (`seedDuplicateWorker`) y la lista en el teléfono.
import { PHONE, login as loginOn, preparePage } from "../lib.mjs";
import { DEMO_WORKERS, DUPLICATE_WORKER, rut, seedCashWorkers, seedDuplicateWorker, seedLeaderAccount, seedWorkerDetails } from "../seed.mjs";

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

// La sección de la ficha que lleva ese título, abierta.
async function boxOf(scope, title) {
  const box = scope.locator("h3", { hasText: title }).first().locator("xpath=ancestor::section[1]");
  const toggle = box.locator("button[aria-expanded]").first();
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  return box;
}

// Cierra un formulario sin guardar.
async function cancel(page, form) {
  await form.getByRole("button", { name: "Cancelar", exact: true }).click();
  const discard = page.getByRole("button", { name: "Descartar cambios", exact: true });
  if (await discard.isVisible().catch(() => false)) await discard.click();
  await form.waitFor({ state: "detached" });
}

export async function run({ browser, page, base, login, shot }) {
  await seedCashWorkers();
  await seedWorkerDetails();
  await seedDuplicateWorker();
  await seedLeaderAccount();
  await login();
  await page.goto(`${base}/workers`);
  await page.getByText(/· 8 trabajadores/).waitFor({ timeout: 120000 });

  // La lista con quienes cobran por transferencia, corrida hasta el titular.
  // La grilla dibuja solo las columnas a la vista: se corre antes de esperar
  // al titular.
  await page.getByRole("button", { name: "🏦 Transferencia", exact: true }).click();
  await page.getByText("Bruno Díaz Mella").first().waitFor();
  await page.locator(".ag-center-cols-viewport").first().hover();
  await page.mouse.wheel(3000, 0);
  await page.getByText("Rosa Mella Díaz").first().waitFor();
  await page.waitForTimeout(800);
  const search = page.getByPlaceholder("Buscar por nombre, apellido o RUT…");
  const add = page.getByRole("button", { name: "+ Nuevo trabajador" });
  await shot(page, "01-lista", [page.getByText(/resultado\(s\)/), add, page.locator(".ag-pinned-right-cols-container .ag-row").last()], {
    pad: 8, marks: [search, page.getByRole("button", { name: /Sin titular/ }), add],
  });

  // Un trabajador nuevo con un nombre muy parecido a otro: el nombre viene
  // de lo buscado.
  await page.getByRole("button", { name: /Limpiar filtros/ }).click();
  await search.fill("Ana Peres Soto");
  await add.click();
  const newForm = modal(page, "Nuevo trabajador");
  await newForm.getByPlaceholder("12345678-K o 12345678-B").fill(rut(22345671));
  await newForm.getByText("Posibles duplicados").waitFor();
  await page.waitForTimeout(500);
  await shot(page, "02-nuevo", newForm, { pad: 0 });
  await cancel(page, newForm);

  await search.fill("");
  await page.getByRole("button", { name: "🏦 Transferencia", exact: true }).click();

  // La forma de pago de Bruno, que cobra en la cuenta de otra persona.
  await search.fill("Bruno");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Editar", exact: true }).first().click();
  const brunoForm = modal(page, /^Editar /);
  await brunoForm.waitFor();
  const payment = await boxOf(brunoForm, "Forma de pago");
  await shot(page, "03-forma-de-pago", payment, {
    pad: 6, marks: [payment.getByRole("button", { name: /Asignar Cuenta RUT/ }), payment.getByRole("button", { name: "🏦 Banco", exact: true }).locator("xpath=..")],
  });
  await cancel(page, brunoForm);

  // Carla cobra en la cuenta de Ana, su líder.
  await search.fill("Carla");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Editar", exact: true }).first().click();
  const carlaForm = modal(page, /^Editar /);
  await carlaForm.waitFor();
  const carlaPayment = await boxOf(carlaForm, "Forma de pago");
  await shot(page, "05-cuenta-del-lider", carlaPayment, { pad: 6, marks: [carlaPayment.getByText(/su líder/)] });
  await cancel(page, carlaForm);

  // Los datos personales de Ana, buscada por su RUT: su ficha duplicada se
  // llama casi igual.
  await search.fill(DEMO_WORKERS[0].rut.split("-")[0]);
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Editar", exact: true }).first().click();
  const anaForm = modal(page, /^Editar /);
  await anaForm.waitFor();
  const leads = anaForm.getByText("👥 Lidera el grupo").locator("xpath=ancestor::div[contains(@class,'grid')][1]");
  await shot(page, "04-lidera-el-grupo", leads, { pad: 6, marks: [anaForm.getByLabel("👥 Lidera el grupo")] });

  // La ficha para compartir.
  await anaForm.getByRole("button", { name: "🖼 Compartir" }).click();
  const card = modal(page, "Ficha para compartir");
  await card.waitFor();
  await page.waitForTimeout(800);
  await shot(page, "08-compartir", card, { pad: 0 });
  await card.getByRole("button", { name: "Cerrar", exact: true }).click();
  await card.waitFor({ state: "detached" });

  // Ana cambia su cuenta: Carla, que cobra en ella, se cambia con ella.
  const anaPayment = await boxOf(anaForm, "Forma de pago");
  await anaPayment.getByLabel("Tipo de cuenta").selectOption({ label: "Cuenta Vista" });
  await anaPayment.getByLabel("Número de cuenta").fill("700123456");
  await anaForm.getByRole("button", { name: "Guardar", exact: true }).click();
  const shared = modal(page, "Cuenta compartida");
  await shared.waitFor();
  await page.waitForTimeout(500);
  await shot(page, "06-cuenta-compartida", shared, { pad: 0 });
  await shared.getByRole("button", { name: "Cancelar", exact: true }).click();
  await shared.waitFor({ state: "detached" });

  const personal = await boxOf(anaForm, "Datos personales");
  await personal.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "07-datos-personales", personal, { pad: 6 });
  await cancel(page, anaForm);

  // El resumen de Ana.
  await page.getByTitle("Ver resumen del trabajador").first().click();
  const summary = modal(page, "📊 Resumen — Ana Pérez Soto");
  await summary.getByText("Total general").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot(page, "09-resumen", summary, { pad: 0 });
  await summary.getByRole("button", { name: "Cerrar", exact: true }).click();

  // Unir la ficha duplicada de Ana a la suya, sin confirmar. Cobra en
  // efectivo: se quita el filtro de transferencia.
  await page.getByRole("button", { name: /Limpiar filtros/ }).click();
  await search.fill(DUPLICATE_WORKER.id.split("-")[0]);
  await page.waitForTimeout(500);
  await page.getByTitle("Unir con otra ficha (para una ficha duplicada)").first().click();
  const merge = modal(page, `Unir ficha · ${DUPLICATE_WORKER.name}`);
  await merge.getByPlaceholder("Buscar por nombre, apellido o RUT…").fill("Ana Pérez");
  await merge.getByRole("button", { name: /Ana Pérez Soto.*Unir con esta/ }).click();
  await merge.getByText("Choques (1)").waitFor({ timeout: 60000 });
  await merge.locator("input[type=text]").last().fill("unir");
  await page.waitForTimeout(500);
  await shot(page, "10-unir-fichas", merge, { pad: 0, marks: [merge.getByRole("combobox", { name: "Qué queda" }), merge.getByRole("button", { name: "Unir fichas" })] });
  await cancel(page, merge);

  // En el teléfono: las tarjetas.
  const phone = await browser.newContext({ viewport: PHONE, locale: "es-CL", timezoneId: "America/Santiago", isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await preparePage(p);
  await loginOn(p, base);
  await p.goto(`${base}/workers`);
  await p.getByText(/· 8 trabajadores/).waitFor({ timeout: 120000 });
  await p.getByRole("button", { name: "🏦 Transferencia", exact: true }).click();
  await p.getByText("Rosa Mella Díaz").first().waitFor();
  await p.waitForTimeout(800);
  await shot(p, "11-telefono", null);
  await phone.close();
}
