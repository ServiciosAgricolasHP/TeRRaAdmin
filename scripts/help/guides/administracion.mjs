// Capturas de la guía "Administración" (src/screens/help/guides/administracion.md):
// las cuentas, una cuenta nueva con la contraseña asignada, la contraseña de
// una cuenta, los navegadores de una cuenta y el nombre de uno, las sesiones
// de la auditoría y la consola.
import { seedAdmin } from "../seed.mjs";

export async function run({ page, base, login, shot }) {
  await seedAdmin();
  await login();

  await page.goto(`${base}/admin/users`);
  await page.getByText("secretaria@terra.test").first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(1000);
  await shot(page, "01-usuarios", page.locator("main"), { pad: 0, marks: [page.getByRole("button", { name: "+ Nueva cuenta" })] });

  // Una cuenta nueva para una supervisora, con la contraseña asignada.
  const modal = (title) => page.getByRole("heading", { name: title, exact: true }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  await page.getByRole("button", { name: "+ Nueva cuenta" }).click();
  const account = modal("Nueva cuenta");
  await account.locator("input[type=email]").fill("supervisora.norte@terra.test");
  await account.locator("select").first().selectOption("harvest");
  await account.getByText("Asignarle una contraseña").click();
  await account.getByLabel("Contraseña", { exact: true }).fill("lomita-4821");
  await shot(page, "06-nueva-cuenta", account, { pad: 0, marks: [account.getByText("Asignarle una contraseña").locator("xpath=ancestor::label[1]"), account.getByRole("button", { name: "Generar" })] });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Descartar cambios" }).click();
  await account.waitFor({ state: "detached" });

  // La contraseña de una cuenta que ya existe.
  const owner = page.getByText("secretaria@terra.test").first().locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]");
  await owner.getByRole("button", { name: "Contraseña", exact: true }).click();
  const password = modal("Contraseña");
  await password.getByText("Asignarle una contraseña").click();
  await password.getByLabel("Contraseña", { exact: true }).fill("pradera-7350");
  await shot(page, "07-contrasena", password, { pad: 0, marks: [password.getByRole("button", { name: "Copiar" }), password.getByRole("button", { name: "Asignar contraseña" })] });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Descartar cambios" }).click();
  await password.waitFor({ state: "detached" });

  // Ponerle nombre a un navegador y verlo en la tarjeta, con el que no se usa
  // hace un mes a la vista.
  const card = page.getByText("secretaria@terra.test").first().locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]");
  await card.getByRole("button", { name: "Ponerle nombre a Chrome en Windows" }).click();
  const naming = page.getByRole("heading", { name: "Nombre del navegador" }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
  await naming.getByPlaceholder("PC oficina").fill("pc oficina");
  await page.waitForTimeout(300);
  await shot(page, "05-nombre-navegador", naming, { pad: 0, marks: [naming.getByRole("button", { name: "Guardar", exact: true })] });
  await naming.getByRole("button", { name: "Guardar", exact: true }).click();
  await naming.waitFor({ state: "detached" });
  await card.getByText("PC Oficina ·").waitFor();
  await page.waitForTimeout(800);
  const rename = card.getByRole("button", { name: "Cambiar el nombre de PC Oficina" });
  const showOld = card.getByRole("button", { name: /^Ver 1 sin usar/ });
  await shot(page, "04-navegadores", card, { pad: 4, marks: [rename, showOld] });

  await page.goto(`${base}/audit`);
  await page.getByRole("button", { name: "▶ Cargar" }).first().click();
  await page.getByText("secretaria@terra.test").first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  await shot(page, "02-auditoria", page.locator("main"), { pad: 0 });

  await page.goto(`${base}/admin/console`);
  await page.getByText("🧪 Ping al backend").first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(500);
  await shot(page, "03-consola", page.locator("main"), { pad: 0 });
}
