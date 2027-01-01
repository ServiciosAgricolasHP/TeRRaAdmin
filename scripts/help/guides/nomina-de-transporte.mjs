// Capturas de la guía "Nómina de transporte"
// (src/screens/help/guides/nomina-de-transporte.md): la pestaña Nóminas, el
// panel para sumar transportistas de a uno, el origen con sus grupos, el
// desglose de una fila, elegir qué resúmenes paga, el detalle de la nómina
// guardada, pagar las transferencias, entregar un cheque y las filas pagadas.
import { seedFortnight, seedLaborTypes, seedLooseSummary, seedTransports } from "../seed.mjs";

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

export async function run({ page, base, login, shot }) {
  await seedLaborTypes();
  await seedTransports();
  await seedFortnight();
  await seedLooseSummary();
  await login();
  await page.goto(`${base}/transports`);
  await page.getByText("Transportes Ríos Ltda.").first().waitFor({ timeout: 120000 });

  await page.getByRole("button", { name: "Nóminas", exact: true }).click();
  const create = page.getByRole("button", { name: "+ Nueva nómina" });
  await create.waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);

  // Recién abierta: uno por uno, con el panel de los que deben algo.
  await create.click();
  const draft = modal(page, "Nueva nómina de transporte");
  const picker = draft
    .getByText("➕ Agregar transportista")
    .locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]");
  await picker.waitFor({ timeout: 60000 });
  await draft.locator("label", { hasText: /^Nombre/ }).locator("input").fill("Nómina de transporte de octubre");
  await page.waitForTimeout(500);
  await shot(page, "09-uno-por-uno", draft, { pad: 0, marks: [picker] });

  // El origen: todo lo pendiente, con la quincena y los sueltos como grupos.
  const sources = draft.getByRole("button", { name: "Todo lo pendiente" });
  await sources.click();
  await draft.getByText(/Entra todo; toca lo que no quieres pagar/).waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  const groups = draft.getByRole("button", { name: /Resúmenes sueltos/ });
  await shot(page, "02-origen", draft, { pad: 0, marks: [sources, groups] });

  // El desglose de Ríos: los dos resúmenes que forman su deuda, tildados.
  await draft.getByRole("button", { name: /▸ Ríos/ }).click();
  await draft.getByRole("button", { name: /▾ Ríos/ }).waitFor();
  await page.waitForTimeout(500);
  const rows = draft.locator("table").first();
  await shot(page, "03-desglose", rows, { pad: 6, marks: [draft.getByRole("button", { name: /▾ Ríos/ })] });

  // Destildar el más antiguo: la fila paga uno de dos y la revisión lo avisa,
  // en naranja, que se despliega.
  await draft.getByRole("button", { name: /☑/ }).first().click();
  await draft.getByRole("button", { name: /^🔎 Ver 1 aviso/ }).click();
  const warning = draft.getByText(/Deja fuera 1 resumen más antiguo/);
  await warning.waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  await shot(page, "04-elegir", draft, {
    pad: 0,
    marks: [warning, draft.getByRole("button", { name: "↩ Volver a tildarlos todos" })],
  });

  // De vuelta entera, la nómina se guarda.
  await draft.getByRole("button", { name: "↩ Volver a tildarlos todos" }).click();
  await draft.getByRole("button", { name: /☑/ }).first().waitFor();
  await draft.getByRole("button", { name: "Guardar nómina" }).click();
  await draft.waitFor({ state: "detached", timeout: 60000 });

  // El detalle de la nómina guardada: la hoja del banco y el pago.
  const name = "Nómina de Transporte de Octubre";
  await page.getByText(name).first().waitFor({ timeout: 60000 });
  await page.getByText(name).first().click();
  const detail = modal(page, name);
  await detail.getByText("Transportes Ríos Ltda.").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  const bankFile = detail.getByRole("button", { name: /Hoja del banco/ });
  const payBank = detail.getByRole("button", { name: "Pagar las transferencias" });
  await shot(page, "05-detalle", detail, { pad: 0, marks: [bankFile, payBank] });

  // La confirmación del pago de las transferencias.
  await payBank.click();
  const confirm = modal(page, "Pagar las transferencias");
  await confirm.getByText(/sobre sus resúmenes/).waitFor({ timeout: 60000 });
  await shot(page, "06-pagar", confirm, { pad: 0 });
  await confirm.getByRole("button", { name: "Pagar", exact: true }).click();
  await confirm.waitFor({ state: "detached", timeout: 120000 });

  // El cheque de Furgón Norte, que no tiene datos bancarios.
  await detail.getByRole("button", { name: "Entregado" }).first().click();
  const cheque = modal(page, /^Entregar el cheque de /);
  await cheque.locator("label", { hasText: /^Fecha del cheque/ }).locator("input").fill("2026-10-15");
  await cheque.locator("label", { hasText: /^N° de cheque/ }).locator("input").fill("1204578");
  await page.waitForTimeout(500);
  await shot(page, "07-cheque", cheque, { pad: 0, marks: [cheque.getByRole("button", { name: "Marcar entregado" })] });
  await cheque.getByRole("button", { name: "Marcar entregado" }).click();
  await cheque.waitFor({ state: "detached", timeout: 60000 });

  // Las filas pagadas, con dónde aterrizó cada peso y el ↩ de cada una.
  await detail.getByText(/Pagada entera/).waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot(page, "08-pagada", detail, { pad: 0, marks: [detail.getByTitle("Deshacer el pago de esta fila").first()] });

  // La pestaña Nóminas con la nómina ya armada: su estado, su total y la hoja
  // del banco.
  await detail.getByRole("button", { name: "Cerrar", exact: true }).click();
  await detail.waitFor({ state: "detached" });
  const row = page.getByText(name).first().locator("xpath=ancestor::div[contains(@class,'rounded-md')][1]");
  await row.waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  await shot(page, "01-nominas", [page.getByText(/^Nóminas —/), row], { pad: 10, marks: [create] });
}
