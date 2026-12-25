// Capturas de la guía "Fichas de ingreso"
// (src/screens/help/guides/fichas-de-ingreso.md): crea una contratación y el
// link de una supervisora por la pantalla, siembra las fichas que llegan por
// él (`seedOnboardingForms`), revisa la de alguien que ya tiene ficha, corrige
// lo que escribió y prepara aplicar otra en bloque, sin confirmar.
import { seedHiringParties, seedOnboardingForms } from "../seed.mjs";

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title, exact: true }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

// La sección del modal de la contratación que empieza con ese título.
const sectionOf = (scope, title) => scope.getByRole("heading", { name: title }).locator("xpath=ancestor::section[1]");

export async function run({ page, base, login, shot }) {
  await seedHiringParties();
  await login();
  await page.goto(`${base}/workers`);
  await page.getByRole("tab", { name: "📝 Ingresos" }).click();
  await page.getByText(/No hay contrataciones abiertas/).waitFor({ timeout: 120000 });

  // La contratación.
  await page.getByRole("button", { name: "+ Contratación" }).click();
  const form = modal(page, "Nueva contratación");
  await form.getByLabel("Nuestra empresa (la que contrata)").selectOption({ label: "Agrícola Los Aromos SpA" });
  await form.getByLabel("Contraparte (la empresa del contrato)").selectOption({ label: "Frutícola Cerro Verde S.A." });
  await form.getByLabel("Fecha de firma").fill("2026-10-12");
  await form.getByLabel("Fecha de entrada (inicio del trabajo)").fill("2026-10-13");
  await form.getByLabel("Fecha de término").fill("2027-01-31");
  await form.getByLabel("Personas esperadas").fill("20");
  await form.getByLabel("Labor (como va en el contrato)").fill("Cosechero de cerezas");
  await form.getByLabel("Tipo de trabajo").fill("Cosecha de temporada");
  await shot(page, "01-nueva-contratacion", form, { pad: 0 });
  await form.getByRole("button", { name: "Crear", exact: true }).click();

  // El link de la supervisora.
  const hiring = modal(page, "Frutícola Cerro Verde S.A. · Agrícola Los Aromos SpA");
  await hiring.getByRole("button", { name: "+ Link" }).click();
  const linkForm = modal(page, "Nuevo link");
  await linkForm.getByLabel("Para quién (el supervisor que lo reenvía)").fill("Patricia Soto");
  await shot(page, "02-nuevo-link", linkForm, { pad: 0 });
  await linkForm.getByRole("button", { name: "Crear link" }).click();
  await linkForm.waitFor({ state: "detached" });
  const links = sectionOf(hiring, /^Links \(1\)/);
  const copy = links.getByRole("button", { name: "📋 Copiar mensaje" });
  await copy.waitFor();
  await page.waitForTimeout(500);
  await shot(page, "03-link", [hiring.locator("dl"), links], { pad: 6, marks: [copy, links.getByText("WhatsApp", { exact: true })] });

  // Llegan las fichas.
  await seedOnboardingForms();
  await hiring.getByLabel("Traer las fichas que llegaron").click();
  const forms = sectionOf(hiring, /^Fichas de ingreso/);
  await forms.getByText("Marcela Fuentes Rojas").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  await shot(page, "04-fichas", forms, { pad: 6 });

  // La de Diego, que ya tiene ficha: la comparación y las fotos.
  await forms.getByText("Diego Muñoz Vera").first().click();
  const review = modal(page, "Diego Muñoz Vera");
  await review.getByText("Ya tiene ficha en TeRRa").waitFor();
  await review.locator("img").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot(page, "05-revisar", review, { pad: 0 });

  // Corregir la dirección antes de aplicarla.
  const fix = review.getByRole("button", { name: "✎ Corregir" });
  await fix.click();
  await review.getByLabel("Dirección", { exact: true }).fill("Los Maitenes 340, Villa Sur");
  await review.getByRole("button", { name: "Ver comparación" }).click();
  await review.getByText(/Corregido · escribió/).waitFor();
  const table = review.locator("table").first();
  await shot(page, "06-corregir", [review.getByRole("button", { name: "↺ Deshacer correcciones" }), table], { pad: 6, marks: [review.getByRole("button", { name: "✎ Corregir" })] });
  await review.getByRole("button", { name: "Cerrar", exact: true }).click();
  const discard = page.getByRole("button", { name: "Descartar cambios", exact: true });
  if (await discard.isVisible().catch(() => false)) await discard.click();
  await review.waitFor({ state: "detached" });

  // Aplicar la de Marcela en bloque, sin confirmar.
  await forms.locator("tr", { hasText: "Marcela Fuentes Rojas" }).getByRole("checkbox").check();
  await forms.getByRole("button", { name: /Aplicar a las fichas/ }).click();
  const confirm = modal(page, "Aplicar a las fichas");
  await confirm.waitFor();
  await shot(page, "07-aplicar", confirm, { pad: 0 });
  await confirm.getByRole("button", { name: "Cancelar", exact: true }).click();
}
