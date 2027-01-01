// Prueba de humo: abre cada pantalla de la app y sus modales clave en el
// navegador, en escritorio y a 412 px, contra los emuladores con los datos de
// demo de la ayuda. Falla si la página lanza un error o escribe uno en la
// consola, o si una pantalla no llega a mostrar lo que tiene que mostrar. Los
// e2e prueban la capa de servicios y nunca dibujan un componente: esto es lo
// que ve que una pantalla se cae.
//
// Se corre con `npm run test:smoke`, que levanta los emuladores. Usa la misma
// maquinaria que las capturas de la ayuda (`scripts/help/`): Vite contra los
// emuladores, la semilla y el navegador instalado (`HELP_BROWSER` para otro).
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { DESKTOP, PHONE, findBrowser, login, preparePage, requireEmulators, startApp } from "../../scripts/help/lib.mjs";
import {
  DEMO_CYCLE,
  DEMO_DAYS,
  LABOR_TYPES_CYCLE,
  clearDemo,
  seedAdmin,
  seedAdvances,
  seedBilling,
  seedCashWorkers,
  seedCommitments,
  seedDayNote,
  seedDemo,
  seedEmployments,
  seedFortnight,
  seedHarvestQr,
  seedHiring,
  seedHiringParties,
  seedInfoAndLinks,
  seedInformalInvoices,
  seedLaborTypes,
  seedOnboardingForms,
  seedPayrollHistory,
  seedTransports,
  seedWorkerDetails,
} from "../../scripts/help/seed.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = 5198;
const LOAD = { timeout: 120000 };

// Los errores de la consola que vienen del equipo y no de la app: la red que
// cambia o se suspende mientras corre la prueba.
const IGNORED = [/net::ERR_NETWORK_CHANGED/, /net::ERR_NETWORK_IO_SUSPENDED/];

// El primero de los que se ven: una pantalla puede tener en la página otra
// versión escondida para el otro ancho (la tabla del escritorio en el teléfono).
const seen = (locator) => locator.filter({ visible: true }).first();

// El motivo de un fallo: su primera línea y, de haberla, la del locator que
// esperaba, que es lo que dice en qué paso se cortó.
function failureText(err) {
  const lines = String(err?.message || err).split("\n");
  const waiting = lines.find((l) => l.includes("waiting for"));
  return waiting ? `${lines[0]} ${waiting.trim()}` : lines[0];
}

// Cada ruta con lo que muestra cuando terminó de cargar sus datos.
const SCREENS = [
  { path: "/faenas", shows: (page) => page.getByText("Fundo Los Aromos") },
  { path: `/cycles/${DEMO_CYCLE}`, shows: (page) => page.getByText("Ana Pérez Soto") },
  { path: `/cycles/${LABOR_TYPES_CYCLE}`, shows: (page) => page.getByText("Ana Pérez Soto") },
  { path: "/dashboard", shows: (page) => page.getByText("Plata pagada a trabajadores") },
  { path: "/calendar", shows: (page) => page.getByRole("button", { name: "Cuartel Norte", exact: true }) },
  { path: "/workers", shows: (page) => page.getByText(/· \d+ trabajadores/) },
  { path: "/transports", shows: (page) => page.getByText("Transportes Ríos Ltda.") },
  { path: "/advances", shows: (page) => page.getByText("Arreglo de la bicicleta") },
  { path: "/payroll", shows: (page) => page.getByText("Ciclos con pendiente") },
  { path: "/facturacion", shows: (page) => page.getByText("Frutícola Cerro Verde S.A.") },
  { path: "/cheques-pagos", shows: (page) => page.getByText("Inmobiliaria Los Olmos Ltda.") },
  { path: "/price-book", shows: (page) => page.getByText("Fundo Los Alerces — 2025") },
  { path: "/info-cuentas", shows: (page) => page.getByText("Transportes Ríos Ltda.") },
  { path: "/links", shows: (page) => page.getByText("Previred") },
  { path: "/harvest-qr", shows: (page) => page.getByText("SE — Santa Elena") },
  { path: "/audit", shows: (page) => page.getByRole("heading", { name: "Auditoría" }) },
  { path: "/admin/console", shows: (page) => page.getByText("🧪 Ping al backend") },
  { path: "/admin/users", shows: (page) => page.getByText("secretaria@terra.test") },
  { path: "/admin/migrate-workers", shows: (page) => page.getByRole("heading", { name: "Migrar trabajadores desde CSV" }) },
  { path: "/admin/cleanup-paid-workdays", shows: (page) => page.getByRole("heading", { name: /Limpiar jornadas pagadas/ }) },
  { path: "/ayuda", shows: (page) => page.getByRole("heading", { name: "❓ Ayuda" }) },
  { path: "/ayuda/nomina", shows: (page) => page.getByRole("heading", { name: "Generar y pagar una nómina" }) },
  { path: "/no-existe", shows: (page) => page.getByRole("heading", { name: "Página no encontrada" }) },
];

// El modal abierto con ese título.
const modal = (page, title) =>
  page.getByRole("heading", { name: title }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");

// Cierra el modal de arriba con Escape y espera a que se vaya.
async function closeTop(page, dialog) {
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
}

// Los modales clave, cada uno desde su pantalla. Generar la nómina va antes
// que su detalle, que abre la que se generó.
const FLOWS = [
  {
    name: "Resumen del ciclo",
    run: async (page, base) => {
      await page.goto(`${base}/cycles/${DEMO_CYCLE}`);
      await seen(page.getByText("Ana Pérez Soto")).waitFor(LOAD);
      await seen(page.getByRole("button", { name: "📊 Resumen ciclo" })).click();
      const summary = modal(page, /Resumen ciclo —/);
      await seen(summary.getByText("TOTAL GENERAL")).waitFor(LOAD);
      // La grilla por trabajador como asistencia, y de vuelta completa.
      const hideAmounts = summary.getByRole("button", { name: "Ocultar montos" }).first();
      await hideAmounts.click();
      await seen(summary.getByText("asistencia", { exact: true })).waitFor();
      await hideAmounts.click();
      await summary.getByRole("button", { name: "Para cobrar", exact: true }).click();
      await page.waitForTimeout(800);
      // El ciclo ya tiene su factura informal: la abre, con el aviso.
      await summary.getByRole("button", { name: "🧾 Factura informal" }).click();
      const informal = modal(page, "🧾 Editar factura informal");
      await informal.getByText(/^Este ciclo ya tiene esta factura informal/).waitFor(LOAD);
      await closeTop(page, informal);
      await closeTop(page, summary);
    },
  },
  {
    name: "Anotación del día",
    run: async (page, base) => {
      await page.goto(`${base}/cycles/${DEMO_CYCLE}`);
      await seen(page.getByText("Ana Pérez Soto")).waitFor(LOAD);
      // En el teléfono la lista no tiene el encabezado de los días: el día se elige.
      const picker = page.getByRole("combobox", { name: "Anotación de un día" });
      if (await picker.isVisible()) await picker.selectOption(DEMO_DAYS[1]);
      else await page.locator("span[title^='Llovió']").first().click();
      const note = modal(page, /Anotación del/);
      await note.getByRole("checkbox", { name: /Limpiar las fotos/, checked: true }).waitFor();
      await note.getByText("Todavía no hay adjuntos.").waitFor();
      await closeTop(page, note);
    },
  },
  {
    name: "Facturas informales",
    run: async (page, base) => {
      await page.goto(`${base}/facturacion`);
      await seen(page.getByRole("button", { name: /⏳ Pendientes/ })).click(LOAD);
      // El detalle de una, con su abono, y el formulario para editarla.
      const row = seen(page.getByText("Cobro Ciclo 1"));
      await row.waitFor(LOAD);
      await row.locator("xpath=ancestor::*[.//button[starts-with(normalize-space(.), 'ℹ')]][1]").getByRole("button", { name: /^ℹ/ }).click();
      const detail = modal(page, "🧾 Factura informal");
      await seen(detail.getByText("Transferencia")).waitFor();
      await detail.getByRole("button", { name: "✏️ Editar" }).click();
      const form = modal(page, "🧾 Editar factura informal");
      await form.getByText(/^Abonado \$300\.000/).waitFor();
      await closeTop(page, form);
      await closeTop(page, detail);
      // Una nueva no se guarda sin la empresa.
      await seen(page.getByRole("button", { name: "＋ Factura informal" })).click();
      const blank = modal(page, "🧾 Nueva factura informal");
      await blank.getByRole("button", { name: "Guardar", exact: true }).click();
      await blank.getByText("Elige la empresa.", { exact: true }).waitFor();
      await closeTop(page, blank);
    },
  },
  {
    name: "Ficha y resumen del trabajador",
    run: async (page, base) => {
      await page.goto(`${base}/workers`);
      await seen(page.getByText(/· \d+ trabajadores/)).waitFor(LOAD);
      // La lista se llena al buscar.
      await page.getByPlaceholder("Buscar por nombre, apellido o RUT…").fill("Pérez");
      await seen(page.getByText("Ana Pérez Soto")).waitFor();
      await seen(page.getByRole("button", { name: "Editar", exact: true })).click();
      const form = modal(page, /^Editar /);
      await form.waitFor();
      await page.waitForTimeout(800);
      // La ficha para compartir, con la cuenta y el QR de Ana.
      await form.getByRole("button", { name: "🖼 Compartir" }).click();
      const share = modal(page, "Ficha para compartir");
      await share.getByText("Datos para transferencia").waitFor();
      await share.getByRole("img", { name: /^QR / }).first().waitFor();
      await closeTop(page, share);
      await closeTop(page, form);
      await seen(page.getByTitle("Ver resumen del trabajador")).click();
      const summary = modal(page, /^📊 Resumen — /);
      await summary.waitFor();
      await page.waitForTimeout(1500);
      await closeTop(page, summary);
    },
  },
  {
    name: "Generar una nómina",
    desktopOnly: true,
    run: async (page, base) => {
      await page.goto(`${base}/payroll`);
      await seen(page.getByText("Ciclos con pendiente")).waitFor(LOAD);
      await page.getByRole("checkbox").first().check();
      await page.getByRole("button", { name: "Continuar →" }).click();
      const save = page.getByRole("button", { name: "Guardar nómina" });
      await save.waitFor({ timeout: 60000 });
      await page.waitForTimeout(1000);
      await save.click();
      // Lo que pide confirmar antes de guardar: las cuotas de los anticipos y la revisión.
      const saved = seen(page.getByText("Marcar pagada"));
      const confirm = seen(page.getByRole("button", { name: /^(Confirmar y generar|Generar igual|Generar de todos modos)$/ }));
      for (let i = 0; i < 3; i++) {
        await saved.or(confirm).first().waitFor({ timeout: 60000 });
        if (await saved.isVisible()) break;
        await confirm.click();
      }
      await saved.waitFor({ timeout: 60000 });
    },
  },
  {
    name: "Detalle de la nómina",
    run: async (page, base) => {
      await page.goto(`${base}/payroll`);
      await seen(page.getByText("Ciclos con pendiente")).waitFor(LOAD);
      await page.getByRole("button", { name: /Historial Nómina/ }).click();
      await seen(page.getByText("Marcar pagada")).waitFor(LOAD);
      await seen(page.getByText(/^\d{4}\p{L}+Semana\d+$/u)).click();
      const detail = page.getByRole("heading", { name: /^\d{4}\p{L}+Semana\d+$/u }).locator("xpath=ancestor::div[contains(@class,'rounded-xl')][1]");
      await seen(detail.getByText(/Transferencias/)).waitFor(LOAD);
      await page.waitForTimeout(1500);
      // Las acciones secundarias están en el menú ⋯ del encabezado, que se
      // dibuja en un portal, fuera del modal.
      const more = () => detail.getByRole("button", { name: "Más acciones de la nómina" });
      await more().click();
      await page.getByRole("menuitem", { name: /Historial/ }).click();
      const history = modal(page, /^🕘 Historial · /);
      await history.waitFor();
      await page.waitForTimeout(800);
      await closeTop(page, history);
      await more().click();
      await page.getByRole("menuitem", { name: /Adjuntos/ }).click();
      const files = modal(page, /^Adjuntos · /);
      await files.getByText("Todavía no hay adjuntos.").waitFor();
      await closeTop(page, files);
      await detail.getByRole("button", { name: /✂ Editar contenido/ }).click();
      await detail.getByRole("button", { name: "✕ Sacar grupo" }).first().click();
      const confirm = modal(page, "Sacar el grupo de la nómina");
      await seen(confirm.getByText(/^¿Sacar el grupo /)).waitFor();
      await confirm.getByRole("button", { name: "Cancelar" }).click();
      await confirm.waitFor({ state: "detached" });
      // El detalle tiene su propio fondo y no se cierra con Escape.
      await detail.getByRole("button", { name: "Cerrar", exact: true }).first().click();
      await detail.waitFor({ state: "detached" });
    },
  },
  {
    name: "Vueltas del ciclo",
    run: async (page, base) => {
      await page.goto(`${base}/cycles/${DEMO_CYCLE}`);
      await seen(page.getByText("Ana Pérez Soto")).waitFor(LOAD);
      await seen(page.getByRole("button", { name: "🚐 Transportes" })).click();
      const trips = modal(page, /🚐 Transportes —/);
      await seen(trips.getByText("Por pagar")).waitFor(LOAD);
      await seen(trips.getByRole("button", { name: /Agregar( la primera| vuelta)/ })).click();
      // La vuelta nueva llega con el recorrido de la última de la subfaena.
      const form = modal(page, "Agregar vuelta");
      await seen(form.getByText(/Sugerido de la vuelta del/)).waitFor(LOAD);
      // Con el transportista elegido llegan su vehículo y su última tarifa.
      await form.getByLabel(/Transportista/).first().click();
      await seen(form.getByRole("button", { name: /Ríos/ })).click();
      await seen(form.getByText(/Lo que se le pagó el/)).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Descartar cambios" }).click();
      await form.waitFor({ state: "detached" });
      await closeTop(page, trips);
    },
  },
  {
    name: "Resumen del transportista",
    run: async (page, base) => {
      await page.goto(`${base}/transports`);
      await seen(page.getByText("Transportes Ríos Ltda.")).waitFor(LOAD);
      // El buscador filtra también por la patente de un vehículo, y dice
      // cuántos de cuántos quedaron.
      const search = page.getByRole("searchbox", { name: "Buscar transportistas" });
      await seen(search).fill("kxtr12");
      await seen(page.getByText("1 de 3")).waitFor();
      await seen(page.getByText("Furgón Norte")).waitFor({ state: "detached" });
      await search.fill("");
      // La cuenta para transferirle se ve en la tarjeta, sin entrar a su ficha.
      await seen(page.getByText("61234509")).waitFor();
      await seen(page.getByText("Transportes Ríos Ltda.")).click(LOAD);
      const summary = modal(page, "📊 Resumen — Ríos");
      await seen(summary.getByText(/Vueltas sin resumen/)).waitFor(LOAD);
      // Y también en su resumen, con el botón para corregirla ahí mismo.
      await seen(summary.getByText("🏦 Cuenta para transferirle")).waitFor();
      await summary.getByRole("button", { name: "✏️ Cambiar" }).click();
      const bank = modal(page, "Cuenta de Ríos");
      await seen(bank.getByLabel("N° de cuenta")).waitFor();
      await closeTop(page, bank);
      // La quincena se abre encima, con Ríos destacado.
      await summary.getByRole("button", { name: /^Quincena 1-15 de Octubre/ }).click();
      const fortnight = modal(page, "📅 Quincena 1-15 de Octubre");
      await seen(fortnight.locator("tr[data-highlighted]").getByText("Ríos")).waitFor(LOAD);
      await closeTop(page, fortnight);
      await page.waitForTimeout(800);
      await closeTop(page, summary);
      // La ficha, con sus datos bancarios, desde el menú de su tarjeta.
      await seen(page.getByRole("button", { name: "Más acciones de Ríos", exact: true })).click();
      await seen(page.getByRole("menuitem", { name: /Editar/ })).click();
      const edit = modal(page, "Editar transportista");
      await edit.getByText("Datos bancarios").waitFor();
      await closeTop(page, edit);
    },
  },
  {
    name: "Resumen de transporte en una quincena",
    run: async (page, base) => {
      await page.goto(`${base}/transports`);
      await seen(page.getByText("Transportes Ríos Ltda.")).waitFor(LOAD);
      await page.getByRole("button", { name: "Resúmenes", exact: true }).click();
      // Un resumen que está en una quincena se paga igual desde su detalle, y
      // el aviso dice dónde está; eliminarlo pide sacarlo antes de la quincena.
      const card = page
        .getByRole("button", { name: /Ríos — Transportes Ríos Ltda/ })
        .filter({ hasText: "Quincena 1-15 de Octubre" })
        .first();
      await seen(card).click(LOAD);
      const detail = modal(page, "Resumen — Ríos");
      await seen(detail.getByText(/Este resumen está en/)).waitFor(LOAD);
      await seen(detail.getByRole("button", { name: "💰 Marcar pagado" })).waitFor();
      await detail.getByRole("button", { name: "Cerrar", exact: true }).first().click();
      await detail.waitFor({ state: "detached" });
    },
  },
  {
    name: "Nómina de transporte",
    run: async (page, base) => {
      await page.goto(`${base}/transports`);
      await seen(page.getByText("Transportes Ríos Ltda.")).waitFor(LOAD);
      await page.getByRole("button", { name: "Nóminas", exact: true }).click();
      await seen(page.getByRole("button", { name: "+ Nueva nómina" })).click(LOAD);
      const draft = modal(page, "Nueva nómina de transporte");
      // Abre en "Uno por uno": todavía no hay nadie y el panel de arriba ofrece
      // a los que deben algo, con cuánto deben.
      await seen(draft.getByText(/elige arriba a quién le pagas/)).waitFor(LOAD);
      await seen(draft.getByRole("button", { name: /Ríos/ })).click();
      // Entra con toda su deuda y su forma de pago. El desglose dice de qué
      // resúmenes sale y de qué quincena viene cada uno.
      await seen(draft.getByRole("button", { name: "🏦 Transferencia" }).first()).waitFor();
      await draft.getByRole("button", { name: /▸ Ríos/ }).click();
      await seen(draft.getByText("Quincena 1-15 de Octubre")).waitFor();
      // Ahí mismo se elige cuáles paga: destildar el único de Ríos la deja en $0
      // y el ↩ la devuelve entera.
      await draft.getByRole("button", { name: /☑/ }).first().click();
      await seen(draft.getByText(/No le quedó ningún resumen tildado/)).waitFor();
      await seen(draft.getByRole("button", { name: "↩ Volver a tildarlos todos" })).click();
      await seen(draft.getByRole("button", { name: /☑/ }).first()).waitFor();
      // Por quincena, sin ninguna elegida, el origen no trae a nadie: el que ya
      // estaba queda marcado "a mano" y el panel sigue ofreciendo al resto.
      await draft.getByRole("button", { name: "Por quincena" }).click();
      await seen(draft.getByText("a mano")).waitFor();
      await seen(draft.getByRole("button", { name: /Furgón Norte/ })).click();
      // Todo lo pendiente trae a los dos de una, y los totales los cuentan.
      await draft.getByRole("button", { name: "Todo lo pendiente" }).click();
      await seen(draft.getByText("2 transportistas")).waitFor();
      // Furgón Norte no tiene datos bancarios y va primero (por alias):
      // pasarlo a transferencia enciende la revisión roja, que no deja guardar.
      await draft.getByRole("button", { name: "🏦 Transferencia" }).first().click();
      await seen(draft.getByText(/No tiene cuenta para transferirle/)).waitFor();
      await draft.getByRole("button", { name: "Guardar nómina" }).and(page.locator("[disabled]")).waitFor();
      // La cuenta que le falta se completa desde su fila, sin salir.
      await seen(draft.getByRole("button", { name: /⚠ Sin cuenta/ })).click();
      const bank = modal(page, /^Cuenta de/);
      await seen(bank.getByText("RUT del titular")).waitFor(LOAD);
      await bank.getByRole("button", { name: "Cancelar" }).click();
      await bank.waitFor({ state: "detached" });
      // Cerrar con la forma de pago cambiada avisa que hay cambios sin guardar.
      await page.keyboard.press("Escape");
      await seen(page.getByRole("button", { name: "Seguir editando" })).click();
      // De vuelta en cheque, la revisión se apaga y la nómina se guarda.
      await draft.getByRole("button", { name: "🧾 Cheque" }).first().click();
      await draft.getByRole("textbox", { name: "Nombre" }).fill("Nómina de prueba");
      await seen(draft.getByRole("button", { name: "Guardar nómina" })).click();
      await draft.waitFor({ state: "detached" });
      // Guardada, la nómina aparece con su botón para bajar la hoja del banco.
      await seen(page.getByText("Nómina de Prueba").first()).waitFor(LOAD);
      await seen(page.getByRole("button", { name: "🏦" }).first()).waitFor();
      // Su detalle muestra las filas y desde ahí se pagan las transferencias.
      await page.getByText("Nómina de Prueba").first().click();
      const detail = modal(page, "Nómina de Prueba");
      await seen(detail.getByText("Transportes Ríos Ltda.").first()).waitFor(LOAD);
      await seen(detail.getByRole("button", { name: "Pagar las transferencias" })).waitFor();
      await seen(detail.getByRole("button", { name: "Entregado" }).first()).waitFor();
      // Sus adjuntos: la cartola, el comprobante.
      await detail.getByRole("button", { name: /📎 Adjuntos/ }).click();
      const files = modal(page, "Adjuntos · Nómina de Prueba");
      await seen(files.getByText("Todavía no hay adjuntos.")).waitFor(LOAD);
      await closeTop(page, files);
      await detail.getByRole("button", { name: "Cerrar" }).click();
      await detail.waitFor({ state: "detached" });
    },
  },
  {
    name: "Adjuntos de Cheques y pagos",
    run: async (page, base) => {
      await page.goto(`${base}/cheques-pagos`);
      const name = seen(page.getByText("Frutícola Cerro Verde S.A."));
      await name.waitFor(LOAD);
      // La fila de la tabla o, en el teléfono, su tarjeta: lo más cercano que tiene su ⋯.
      await name.locator("xpath=ancestor::*[.//button[@aria-label='Más acciones']][1]").getByRole("button", { name: "Más acciones" }).click();
      await page.getByRole("menuitem", { name: /Adjuntos/ }).click();
      const files = modal(page, /^Adjuntos · Frutícola Cerro Verde/);
      await files.getByText("Todavía no hay adjuntos.").waitFor();
      await closeTop(page, files);
    },
  },
  {
    // Una ficha de ingreso con sus fotos y la corrección, sin aplicarla.
    name: "Fichas de ingreso",
    run: async (page, base) => {
      await page.goto(`${base}/workers`);
      await seen(page.getByRole("tab", { name: "📝 Ingresos" })).click(LOAD);
      await seen(page.getByText("Frutícola Cerro Verde S.A.")).click(LOAD);
      const hiring = modal(page, /^Frutícola Cerro Verde S\.A\. · /);
      await seen(hiring.getByRole("button", { name: /^Diego Muñoz Vera/ })).click(LOAD);
      const review = modal(page, "Diego Muñoz Vera");
      await review.getByText("Ya tiene ficha en TeRRa").waitFor();
      await review.locator("img").first().waitFor(LOAD);
      await review.getByRole("button", { name: "✎ Corregir" }).click();
      await review.getByLabel("Dirección", { exact: true }).waitFor();
      await closeTop(page, review);
      await closeTop(page, hiring);
    },
  },
  {
    name: "Informe de deudas de una contraparte",
    run: async (page, base) => {
      await page.goto(`${base}/cheques-pagos`);
      await seen(page.getByText("Mario Fuentes")).waitFor(LOAD);
      await seen(page.getByRole("button", { name: /Informe de deudas/ })).click();
      const report = modal(page, /^Informe de deudas$/).first();
      await report.getByRole("heading", { name: "Balance de deudas" }).waitFor();
      const party = report.locator("select").filter({ has: page.locator("option", { hasText: "Todas (informe general)" }) });
      await party.selectOption({ label: "Mario Fuentes · $200.000" });
      await report.getByText("Informe de deudas: Mario Fuentes").waitFor();
      await report.getByRole("heading", { name: /^Pagos y abonos · / }).waitFor();
      await closeTop(page, report);
    },
  },
  {
    // Abrir la app anota este navegador en el perfil de la cuenta.
    name: "Navegadores en Usuarios",
    run: async (page, base) => {
      await page.goto(`${base}/admin/users`);
      await seen(page.getByText("Este navegador")).waitFor(LOAD);
      await seen(page.getByText("Chrome en Android (SM-A566B)")).waitFor();
      await seen(page.getByRole("button", { name: "Ver 1 sin usar en 30 días" })).click();
      await seen(page.getByText("Safari en iPhone")).waitFor();
      // Ponerle nombre a un navegador (en la segunda pasada ya lo tiene).
      await seen(page.getByRole("button", { name: /^(Ponerle nombre a Chrome en Windows|Cambiar el nombre de PC Oficina)$/ })).click();
      const naming = modal(page, "Nombre del navegador");
      await naming.getByPlaceholder("PC oficina").fill("pc oficina");
      await naming.getByRole("button", { name: "Guardar", exact: true }).click();
      await naming.waitFor({ state: "detached" });
      await seen(page.getByText("PC Oficina ·")).waitFor();
    },
  },
  {
    // Asignar una contraseña necesita el backend: se genera y se descarta.
    name: "Contraseña en Usuarios",
    run: async (page, base) => {
      await page.goto(`${base}/admin/users`);
      const card = page.getByText("secretaria@terra.test").locator("xpath=ancestor::*[.//button[normalize-space()='Contraseña']][1]");
      await seen(card).waitFor(LOAD);
      await seen(card).getByRole("button", { name: "Contraseña", exact: true }).click();
      const dialog = modal(page, /^Contraseña$/);
      await dialog.getByText("Asignarle una contraseña").click();
      await dialog.getByRole("button", { name: "Generar" }).click();
      const value = await dialog.getByLabel("Contraseña", { exact: true }).inputValue();
      if (!/^[a-z]{6}-\d{4}$/.test(value)) throw new Error(`Contraseña generada inesperada: ${value}`);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Descartar cambios" }).click();
      await dialog.waitFor({ state: "detached" });
    },
  },
];

requireEmulators("npm run test:smoke");
const browserPath = findBrowser();

await clearDemo();
await seedDemo();
for (const seed of [
  seedLaborTypes, seedCashWorkers, seedAdvances, seedTransports, seedFortnight, seedDayNote, seedWorkerDetails, seedEmployments,
  seedBilling, seedInformalInvoices, seedCommitments, seedHarvestQr, seedPayrollHistory, seedInfoAndLinks, seedAdmin,
  seedHiringParties, seedHiring, seedOnboardingForms,
]) {
  await seed();
}

const app = await startApp({ root: ROOT, port: PORT });
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const problems = [];
let current = "";

// Una pasada con un ancho: cada pantalla y cada flujo, anotando lo que falla.
async function pass(label, viewport, { phone }) {
  const context = await browser.newContext({ viewport, locale: "es-CL", timezoneId: "America/Santiago", hasTouch: phone, isMobile: phone });
  let page = null;
  let onCrash = null;

  // Una pestaña con los avisos conectados. Un error de la página corta el paso:
  // la pantalla ya no va a mostrar sus datos.
  const openPage = async () => {
    page = await context.newPage();
    await preparePage(page);
    page.on("pageerror", (err) => {
      problems.push({ where: current, text: `Error en la página: ${err.message}` });
      onCrash?.();
    });
    page.on("console", (msg) => {
      if (msg.type() === "error" && !IGNORED.some((re) => re.test(msg.text()))) problems.push({ where: current, text: msg.text() });
    });
  };

  const step = async (name, run) => {
    current = `${label} · ${name}`;
    const before = problems.length;
    const crashed = new Promise((resolve) => {
      onCrash = resolve;
    });
    let outcome = "failed";
    try {
      outcome = await Promise.race([run().then(() => "done"), crashed.then(() => "crashed")]);
      // Lo que falla un poco después de dibujar (una carga, un efecto) cuenta para este paso.
      if (outcome === "done") await page.waitForTimeout(500);
    } catch (err) {
      const shotPath = path.join(os.tmpdir(), `smoke-${problems.length}.png`);
      await page.screenshot({ path: shotPath }).catch(() => {});
      problems.push({ where: current, text: `No terminó: ${failureText(err)} (la pantalla: ${shotPath})` });
    }
    onCrash = null;
    // Lo que quedó corriendo del paso no sigue en el siguiente: la pestaña se
    // cierra y se abre otra, con la misma sesión.
    if (outcome !== "done") {
      await page.close();
      await openPage();
    }
    console.log(`${problems.length > before ? "✗" : "✓"} ${current}`);
  };

  await openPage();
  await step("Iniciar sesión", () => login(page, app.base));
  for (const screen of SCREENS) {
    await step(screen.path, async () => {
      await page.goto(`${app.base}${screen.path}`);
      await seen(screen.shows(page)).waitFor(LOAD);
    });
  }
  for (const flow of FLOWS) {
    if (phone && flow.desktopOnly) continue;
    await step(flow.name, () => flow.run(page, app.base));
  }
  await context.close();
}

try {
  await pass("Escritorio", DESKTOP, { phone: false });
  await pass("Teléfono", PHONE, { phone: true });
} finally {
  await browser.close();
  await app.close();
}

if (problems.length) {
  // React dibuja dos veces en desarrollo: el mismo error se cuenta una vez, con sus repeticiones.
  const grouped = new Map();
  for (const p of problems) {
    const key = `${p.where}: ${p.text.slice(0, 600)}`;
    grouped.set(key, (grouped.get(key) || 0) + 1);
  }
  console.error(`\n${grouped.size} problema(s):`);
  for (const [key, count] of grouped) console.error(`- ${key}${count > 1 ? ` (×${count})` : ""}`);
  process.exit(1);
}
console.log("\nSin errores.");
process.exit(0);
