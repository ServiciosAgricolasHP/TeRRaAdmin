// Verificación local de las Cloud Functions contra los emuladores.
//
// Prueba en segundos, y sin tocar `arandanos-hp`, lo que de otro modo exigiría
// un deploy (cada uno pasa por Cloud Build, tarda minutos y factura).
//
// Se corre con `npm run functions:verify` desde la raíz, que levanta los
// emuladores de functions, firestore y auth con un project id `demo-`. Ese prefijo
// hace que el SDK nunca contacte servidores de Google, la misma barrera que
// usan los tests e2e (ver AGENTS.md → Tests).
//
// Casi todo el backend se invoca escribiendo un documento: se encola un job y
// se espera el resultado, exactamente como lo hace la Consola. La consulta
// pública de la cosecha es la excepción: se le pide por HTTP al emulador de
// functions. Lo que se fija:
//
//   1. Que la función cargue, registre su trigger y resuelva un job de punta a
//      punta, dejando marcas de inicio y fin.
//   2. Que un job ya tomado **no se ejecute de nuevo**. Eventarc entrega al
//      menos una vez; el reclamo transaccional evita que un job corra dos
//      veces.
//   3. Que un job que la función no sabe manejar termine en `error` y no
//      colgado en `pending` para siempre.
//   4. Que `createUser` cree la cuenta y su perfil con el mismo UID, lo deje en
//      la auditoría, pida confirmación para un correo que ya tiene cuenta, y
//      rechace un pedido que no viene de un admin, un rol desconocido o un
//      correo inválido. Que cree la cuenta con la contraseña que asigna un
//      admin, salvo una cuenta admin. Y que `setPassword` le cambie la
//      contraseña a una cuenta que no es admin y cierre sus sesiones, que la
//      contraseña no quede ni en el job ni en la auditoría, y que rechace la
//      propia cuenta, una admin, una sin perfil, una contraseña corta y un
//      pedido que no viene de un admin.
//   5. Que el aviso de Cheques y pagos junte en un solo correo lo que vence en
//      los días configurados y los vencidos, más los próximos 7 días con los
//      aplazados, que no se repita el mismo día, que no se envíe nada si no hay
//      vencimientos (aunque haya próximos o aplazados), que extienda los pagos
//      recurrentes, y que el correo de prueba salga desde la cola solo para un
//      admin. El correo no sale: se reemplaza el transporte.
//   6. Que `publishPortal` deje una ficha por trabajador y por nómina con solo
//      lo suyo (la cuenta en 4 dígitos, sin correo ni RUT de pago) y el nombre
//      y el estado vivos de la nómina; que sume la nómina a la lista de
//      publicadas sin tocar las otras, pase a la lista lo publicado con una
//      sola nómina y, al volver a publicar, borre las fichas de quienes ya no
//      están; que `unpublishPortal` retire una sola nómina con sus fichas, y
//      que los dos los pida solo un admin.
//   7. Que el respaldo deje en Cloud Storage un JSON con todas las colecciones
//      menos `logs`, más las subcolecciones, con los tipos de Firestore
//      marcados; su ficha en `backups` y el avance en el job; que guarde solo
//      los últimos 12, que lo pida solo un admin, y que el enlace de descarga
//      rechace un id inválido o un respaldo que no existe. Firmar el enlace no
//      se prueba: el emulador no tiene credenciales para firmar.
//   8. Que `syncAccessClaim` le ponga a la cuenta la marca `appAccess` con
//      perfil, la pase a `false` al suspenderla, al darle el rol de cosecha o
//      al borrar el perfil, y la devuelva al reactivarla, sin tocar sus otras
//      marcas.
//   9. Que `syncHarvestWorker` deje la ficha esencial de cada trabajador (sin
//      la dirección ni lo demás) y su entrada en el padrón del prefijo, con el
//      nombre y el líder vigentes; que un QR que pasa a otra persona quede con
//      ella en cualquier orden de llegada; que una ficha unida a otra o borrada
//      salga de los dos; que un cambio que no los toca no escriba, y que no
//      cree un prefijo que no existe. Y que `rebuildHarvestWorkers` repare los
//      padrones y las fichas esenciales, solo a pedido de un admin.
//  10. Que `syncAttendanceCycle` deje el árbol que ve la app de asistencia con
//      los nombres de la faena y la subfaena resueltos y **ningún monto** del
//      ciclo; que renombrar la faena o la subfaena llegue a la proyección; que
//      cambiar precios no la reescriba y una labor nueva sí; que borrar el
//      ciclo la borre, y que `rebuildAttendanceCycles` saque la proyección de un
//      ciclo que ya no está, solo a pedido de un admin.
//  11. Que `harvestLookup` conteste por RUT (completo) y por QR (parcial) con
//      solo lo que ve el visor de cada pesaje, nunca datos de pago, correo,
//      quién pesó ni el padrón; que salte los pesajes eliminados en la app de
//      escaneo, junte los pesajes del id de la ficha y de su RUT legal, filtre
//      por fechas, liste los líderes habilitados y arme
//      el grupo de uno con quién está y quién estuvo, como sea que se haya
//      escrito el líder; que rechace lo que no entiende, guarde la respuesta
//      un minuto, responda CORS solo al visor y corte a una IP que pasa su
//      tope.
//  12. Que `onboardingForm` muestre de un link solo su contratación y avise si
//      no existe, está revocado, vencido o cerrado; que guarde una ficha nueva
//      pendiente con sus dos fotos en Cloud Storage, gaste un cupo y devuelva
//      una clave que queda en hash; que el mismo RUT por el mismo link la
//      reemplace sin gastar cupo, que la clave corrija hasta el RUT y una
//      anterior ya no sirva; que sin cupos no entre una nueva, que una
//      resuelta no se toque y un link revocado no reciba; que rechace un campo
//      mal escrito con su nombre y una foto que no es imagen, nunca conteste lo
//      que escribió otra persona y corte a una IP que pasa su tope.
//
// **Lo que este archivo NO puede probar**: que el trigger esté suscrito a la
// base correcta. El emulador de Firestore no soporta bases múltiples —lo dice
// al arrancar—, así que sirve una sola y el nombre le da igual. El chequeo de
// `database` de más abajo compara contra la constante que la propia función
// reporta: pasa aunque el `database` del trigger esté mal.
//
// Un trigger apuntado a la base equivocada no da error: nunca dispara. Eso solo
// se prueba en producción, con el botón de ping de la Consola.

import { Buffer } from "node:buffer";
import { gunzipSync } from "node:zlib";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { runCommitmentDigest } from "./commitments.js";
import { backupIdOf, runBackup } from "./backup.js";
import {
  CLIENT_LIMIT,
  createRateLimiter,
  createTtlCache,
  LOOKUP_ORIGINS,
  maskRut,
  normalizeRut,
  parseLookup,
} from "./harvestLookup.js";
import {
  CLIENT_LIMIT as ONBOARDING_CLIENT_LIMIT,
  formOf as onboardingFormOf,
  hashOf,
  keyMatches,
  linkProblem,
  normalizeRut as onboardingNormalizeRut,
  parseSubmission,
  PHOTO_MAX_BYTES,
  photoOf,
  validRut,
} from "./onboarding.js";

const PROJECT = "demo-terra-test";
const DATABASE = "hpdatabase";
const FUNCTION_JOBS = "functionJobs";
const TIMEOUT_MS = 30_000;

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
  console.error(
    "FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST o FIREBASE_STORAGE_EMULATOR_HOST no están puestas. Este script " +
      "corre bajo `firebase emulators:exec`, que las define solas. Correrlo suelto no tiene sentido.",
  );
  process.exit(1);
}

// El bucket es el que el emulador de functions le pasa a la función.
initializeApp({ projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com` });
const db = getFirestore(DATABASE);

let failures = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FALLA ${name}`);
    if (detail !== undefined) console.log(`        ${JSON.stringify(detail)}`);
  }
}

// Espera a que el backend deje de considerar el job pendiente. Se hace por
// sondeo y no con un listener porque un script que termina tiene que poder
// cerrarse solo; un `onSnapshot` abierto deja el proceso colgado.
async function waitForResolution(ref, { timeout = TIMEOUT_MS } = {}) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const snap = await ref.get();
    const data = snap.data();
    if (data && data.status !== "pending" && data.status !== "running") return data;
    if (Date.now() > deadline) return data || null;
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function enqueue(functionJob) {
  return db.collection(FUNCTION_JOBS).add({ status: "pending", ...functionJob });
}

// Si la contraseña abre la cuenta: el inicio de sesión de la API REST del
// emulador de Authentication, el mismo que usa el SDK del navegador.
async function canSignIn(email, password) {
  const url = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  return res.ok;
}

console.log("ping");
{
  const uid = `verify-${Date.now()}`;
  const ref = await enqueue({ type: "ping", requestedBy: uid });
  const d = await waitForResolution(ref);

  check("el job se resuelve de punta a punta", d?.status === "done", d);
  check("devuelve ok", d?.result?.ok === true, d?.result);
  // Ojo: esto NO prueba el enrutamiento por base — ver la nota del encabezado.
  // Solo verifica que la función reporte la base que tiene configurada.
  check("reporta la base configurada", d?.result?.database === DATABASE, d?.result?.database);
  check("reporta su región", typeof d?.result?.region === "string" && d.result.region.length > 0, d?.result?.region);
  check("eco de quién lo pidió", d?.result?.requestedBy === uid, { esperado: uid, fue: d?.result?.requestedBy });
  check(
    "trae serverTime ISO",
    typeof d?.result?.serverTime === "string" && !Number.isNaN(Date.parse(d.result.serverTime)),
    d?.result?.serverTime,
  );
  check("deja marca de inicio", d?.startedAt != null, d?.startedAt);
  check("deja marca de fin", d?.finishedAt != null, d?.finishedAt);
}

console.log("");
console.log("job ya tomado (entrega duplicada)");
{
  // Un job que nace con `status` distinto de `pending` es lo que ve la función
  // cuando Eventarc le entrega dos veces el mismo evento: el reclamo
  // transaccional lo encuentra tomado y se retira. Crearlo así es la única
  // forma de ejercitar esa rama desde afuera.
  const ref = await enqueue({ type: "ping", status: "done", requestedBy: "ya-tomado" });
  await new Promise((r) => setTimeout(r, 3000));
  const d = (await ref.get()).data();

  check("no lo vuelve a ejecutar", d?.result === undefined, d?.result);
  check("no lo marca como iniciado", d?.startedAt === undefined, d?.startedAt);
}

console.log("");
console.log("tipo desconocido");
{
  const ref = await enqueue({ type: "estoNoExiste" });
  const d = await waitForResolution(ref);

  check("queda en error, no colgado en pending", d?.status === "error", d?.status);
  check("dice cuál era el tipo", typeof d?.error === "string" && d.error.includes("estoNoExiste"), d?.error);
}

console.log("");
console.log("createUser");
{
  const auth = getAuth();
  const stamp = Date.now();
  await db.collection("users").doc("verify-admin").set({ role: "admin" });
  await db.collection("users").doc("verify-user").set({ role: "user" });
  const request = async (requestedBy, params) =>
    waitForResolution(
      await enqueue({ type: "createUser", requestedBy, requestedByEmail: "admin@terra.test", params }),
    );
  const accountOf = (email) => auth.getUserByEmail(email).catch(() => null);

  const email = `nueva-${stamp}@terra.test`;
  const d = await request("verify-admin", { email, role: "user", alias: "Nueva" });
  const uid = d?.result?.uid;
  check("crea la cuenta", d?.status === "done" && typeof uid === "string", d);
  check("la cuenta queda en Authentication con ese UID", (await accountOf(email))?.uid === uid);
  const profile = uid ? (await db.collection("users").doc(uid).get()).data() : null;
  check(
    "crea el perfil con rol, correo y alias",
    profile?.role === "user" && profile?.email === email && profile?.alias === "Nueva",
    profile,
  );
  check("el perfil registra quién lo creó", profile?.createdBy === "verify-admin", profile?.createdBy);
  const logs = uid ? await db.collection("logs").where("entityId", "==", uid).get() : null;
  const log = logs?.docs[0]?.data();
  check(
    "deja un registro en la auditoría",
    logs?.size === 1 && log?.uid === "verify-admin" && log?.meta?.jobId != null,
    log,
  );

  const duplicate = await request("verify-admin", { email, role: "user" });
  check("un correo que ya tiene cuenta pide confirmación", duplicate?.errorCode === "account-exists", duplicate);

  const withAccess = await request("verify-admin", { email, role: "user", useExisting: true });
  check("una cuenta que ya tiene perfil no se duplica", withAccess?.errorCode === "profile-exists", withAccess);
  check("y esa cuenta sigue existiendo", (await accountOf(email))?.uid === uid);

  const existingEmail = `existente-${stamp}@terra.test`;
  const previousAccount = await auth.createUser({ email: existingEmail, password: "clave-de-prueba" });
  const granted = await request("verify-admin", { email: existingEmail, role: "user", useExisting: true });
  check(
    "con confirmación, le da acceso a una cuenta existente",
    granted?.status === "done" && granted?.result?.uid === previousAccount.uid && granted?.result?.existingAccount === true,
    granted,
  );

  const outsider = `ajeno-${stamp}@terra.test`;
  const noAdmin = await request("verify-user", { email: outsider, role: "user" });
  check("si no lo pide un admin, falla", noAdmin?.errorCode === "not-admin", noAdmin);
  check("y no crea la cuenta", (await accountOf(outsider)) === null);

  const harvest = await request("verify-admin", { email: `cosecha-${stamp}@terra.test`, role: "harvest" });
  const harvestProfile = harvest?.result?.uid ? (await db.collection("users").doc(harvest.result.uid).get()).data() : null;
  check("crea una cuenta con el rol de cosecha", harvest?.status === "done" && harvestProfile?.role === "harvest", harvest);

  const badRole = await request("verify-admin", { email: `rol-${stamp}@terra.test`, role: "root" });
  check("un rol desconocido falla", badRole?.errorCode === "invalid-role", badRole);

  const badEmail = await request("verify-admin", { email: "no-es-correo", role: "user" });
  check("un correo inválido falla", badEmail?.errorCode === "invalid-email", badEmail);

  const assignedEmail = `asignada-${stamp}@terra.test`;
  const assignedRef = await enqueue({
    type: "createUser",
    requestedBy: "verify-admin",
    params: { email: assignedEmail, role: "harvest", password: "cosecha-2026" },
  });
  const assigned = await waitForResolution(assignedRef);
  check("crea la cuenta con la contraseña asignada", assigned?.result?.passwordAssigned === true, assigned);
  check("y la contraseña abre la cuenta", await canSignIn(assignedEmail, "cosecha-2026"));
  check("la contraseña no queda en el job", !("password" in (assigned?.params || {})), assigned?.params);

  const adminPassword = await request("verify-admin", { email: `jefa-${stamp}@terra.test`, role: "admin", password: "clave-admin" });
  check("una cuenta admin no se crea con contraseña asignada", adminPassword?.errorCode === "admin-account", adminPassword);

  const ownedEmail = `propia-${stamp}@terra.test`;
  await auth.createUser({ email: ownedEmail, password: "su-clave" });
  const ownedGranted = await request("verify-admin", { email: ownedEmail, role: "user", useExisting: true, password: "pisada" });
  check(
    "una cuenta existente recibe acceso y conserva su contraseña",
    ownedGranted?.result?.passwordAssigned === false && (await canSignIn(ownedEmail, "su-clave")),
    ownedGranted,
  );
}

console.log("");
console.log("setPassword");
{
  const auth = getAuth();
  const stamp = Date.now();
  await db.collection("users").doc("verify-admin").set({ role: "admin" });
  await db.collection("users").doc("verify-user").set({ role: "user" });
  const request = async (requestedBy, params) =>
    waitForResolution(
      await enqueue({ type: "setPassword", requestedBy, requestedByEmail: "admin@terra.test", params }),
    );

  const email = `supervisora-${stamp}@terra.test`;
  const account = await auth.createUser({ email, password: "olvidada" });
  await db.collection("users").doc(account.uid).set({ role: "harvest", email });
  const validBefore = (await auth.getUser(account.uid)).tokensValidAfterTime;
  await new Promise((r) => setTimeout(r, 1100));

  const d = await request("verify-admin", { uid: account.uid, password: "nueva-2026" });
  check("cambia la contraseña", d?.status === "done" && d?.result?.uid === account.uid, d);
  check("la nueva abre la cuenta y la anterior no", (await canSignIn(email, "nueva-2026")) && !(await canSignIn(email, "olvidada")));
  check("la contraseña no queda en el job", !("password" in (d?.params || {})) && d?.params?.uid === account.uid, d?.params);
  const validAfter = (await auth.getUser(account.uid)).tokensValidAfterTime;
  check("cierra las sesiones de la cuenta", Date.parse(validAfter) > Date.parse(validBefore), { validBefore, validAfter });
  const logs = await db.collection("logs").where("entityId", "==", account.uid).get();
  const log = logs.docs.map((doc) => doc.data()).find((l) => l.changes?.password);
  check(
    "deja un registro en la auditoría, sin la contraseña",
    log?.uid === "verify-admin" && log?.action === "update" && !JSON.stringify(log).includes("nueva-2026"),
    log,
  );

  const admin = await auth.createUser({ email: `admin-${stamp}@terra.test`, password: "de-la-admin" });
  await db.collection("users").doc(admin.uid).set({ role: "admin" });
  const toAdmin = await request("verify-admin", { uid: admin.uid, password: "nueva-2026" });
  check("no cambia la de una cuenta admin", toAdmin?.errorCode === "admin-account", toAdmin);

  const own = await request("verify-admin", { uid: "verify-admin", password: "nueva-2026" });
  check("no cambia la propia", own?.errorCode === "own-account", own);

  const noProfile = await auth.createUser({ email: `sin-perfil-${stamp}@terra.test`, password: "sin-perfil" });
  const withoutProfile = await request("verify-admin", { uid: noProfile.uid, password: "nueva-2026" });
  check("no cambia la de una cuenta sin perfil", withoutProfile?.errorCode === "no-profile", withoutProfile);

  const short = await request("verify-admin", { uid: account.uid, password: "corta" });
  check("rechaza una contraseña corta", short?.errorCode === "invalid-password", short);
  check("y aunque falle, la contraseña no queda en el job", !("password" in (short?.params || {})), short?.params);

  const spaced = await request("verify-admin", { uid: account.uid, password: " con-espacio" });
  check("rechaza un espacio al principio", spaced?.errorCode === "invalid-password", spaced);

  const noAdmin = await request("verify-user", { uid: account.uid, password: "de-un-usuario" });
  check("si no lo pide un admin, falla", noAdmin?.errorCode === "not-admin", noAdmin);
  check("y la contraseña sigue siendo la asignada", await canSignIn(email, "nueva-2026"));
}

console.log("");
console.log("avisos de Cheques y pagos");
{
  const sent = [];
  const mailer = {
    sendMail: async (m) => {
      sent.push(m);
      return { messageId: "fake-" + sent.length };
    },
  };
  // 09:00 en Chile del 16 de octubre.
  const now = new Date("2026-10-16T12:00:00Z");
  await db.collection("commitmentConfig").doc("main").set({
    recipients: ["avisos@terra.test"],
    sender: "envia@terra.test",
    offsets: [3, 1, 0],
    includeOverdue: true,
  });
  const dueItem = (id, data) =>
    db.collection("commitments").doc(id).set({ kind: "chequeIssued", status: "pending", amount: 1000, counterparty: "Biosur", ...data });
  await dueItem("v-today", { dueDate: "2026-10-16" });
  await dueItem("v-in-3", { dueDate: "2026-10-19", kind: "personalDebt", partialPayments: [{ id: "p1", amount: 400, date: "2026-10-01" }] });
  await dueItem("v-in-2", { dueDate: "2026-10-18" });
  await dueItem("v-overdue", { dueDate: "2026-10-10" });
  await dueItem("v-paid", { dueDate: "2026-10-16", status: "paid" });
  await dueItem("v-postponed", { dueDate: "2026-09-01", status: "postponed", counterparty: "Ferretería" });
  await db.collection("commitmentSeries").doc("series-2").set({
    kind: "payment",
    counterparty: "Bodega",
    amount: 700,
    firstDate: "2026-09-05",
    dayOfMonth: 20,
    count: null,
    active: true,
    generatedUntil: "2026-10-20",
  });
  await db.collection("commitmentSeries").doc("series-1").set({
    kind: "payment",
    counterparty: "Arriendo",
    amount: 500,
    firstDate: "2026-10-05",
    count: null,
    active: true,
    generatedUntil: "2026-11-05",
  });

  const first = await runCommitmentDigest(db, { now, mailer });
  check("envía un solo correo", first.sent === true && sent.length === 1, first);
  check("avisa lo de hoy, lo de 3 días y lo vencido; no lo de 2 días ni lo pagado", first.count === 3, first.count);
  check(
    "el asunto cuenta vencimientos y vencidos",
    (sent[0]?.subject || "").includes("3 vencimiento(s), 1 vencido(s)"),
    sent[0]?.subject,
  );
  check("va a los destinatarios configurados", sent[0]?.to === "avisos@terra.test", sent[0]?.to);
  check(
    "suma los aplazados al correo, rotulados como ya vencidos",
    (sent[0]?.subject || "").includes("1 aplazado(s)") && (sent[0]?.text || "").includes("01-09-2026 (ya vencido)"),
    sent[0]?.subject,
  );
  check(
    "lo abonado se descuenta: avisa lo que falta, con lo abonado al lado",
    (sent[0]?.text || "").includes("Deuda personal · Biosur · $600 (abonado $400 de $1.000"),
    sent[0]?.text,
  );
  check(
    "trae los próximos 7 días que no tocaba avisar hoy",
    (sent[0]?.text || "").includes("PRÓXIMOS 7 DÍAS") && (sent[0]?.text || "").includes("18-10-2026"),
    sent[0]?.text,
  );
  const record = (await db.collection("commitmentNotifications").doc("2026-10-16").get()).data();
  check("deja registro del envío del día", record?.status === "sent" && record?.count === 3, record);
  const upcomingIds = record?.sections?.find((s) => s.key === "upcoming")?.ids || [];
  check(
    "el registro incluye los próximos, con los aplazados primero y sin repetir lo ya avisado",
    upcomingIds.join(",") === "v-postponed,v-in-2",
    upcomingIds,
  );

  const second = await runCommitmentDigest(db, { now, mailer });
  check(
    "no repite el correo el mismo día",
    second.sent === false && second.reason === "already-sent" && sent.length === 1,
    second,
  );

  const series = (await db.collection("commitmentSeries").doc("series-1").get()).data();
  check("extiende el pago recurrente hasta 60 días", series?.generatedUntil === "2026-12-15", series?.generatedUntil);
  const generated = (await db.collection("commitments").doc("series-1_2026-12-05").get()).data();
  check("crea el vencimiento que faltaba, con la hora de escritura", !!generated?.updatedAt, generated);
  check(
    "no recrea lo que ya se había generado",
    !(await db.collection("commitments").doc("series-1_2026-11-05").get()).exists,
  );
  const moved = (await db.collection("commitments").doc("series-2_2026-11-20").get()).data();
  check("un recurrente con día cambiado se genera en el día nuevo y con su monto", moved?.amount === 700, moved);

  await db.collection("commitmentConfig").doc("main").update({ includeOverdue: false });
  const empty = await runCommitmentDigest(db, { now: new Date("2026-10-21T12:00:00Z"), mailer });
  check(
    "sin vencimientos para avisar no envía nada, aunque haya próximos o aplazados",
    empty.sent === false && empty.reason === "empty" && sent.length === 1,
    empty,
  );

  const testRun = await waitForResolution(await enqueue({ type: "sendCommitmentDigest", requestedBy: "verify-admin" }));
  check("el correo de prueba sale desde la cola", testRun?.status === "done" && testRun?.result?.sent === true, testRun);
  check("y va marcado como prueba", (testRun?.result?.subject || "").startsWith("[Prueba]"), testRun?.result?.subject);
  const outsider = await waitForResolution(await enqueue({ type: "sendCommitmentDigest", requestedBy: "verify-user" }));
  check("solo un admin pide el correo de prueba", outsider?.errorCode === "not-admin", outsider);
}

console.log("");
console.log("portal de trabajadores");
{
  const slip = (rut, payrollId) => db.collection("portalPayslips").doc(rut).collection("payslips").doc(payrollId);
  const readMeta = async () => (await db.collection("portalMeta").doc("current").get()).data();
  const publish = async (payrollId, requestedBy = "verify-admin") =>
    waitForResolution(await enqueue({ type: "publishPortal", requestedBy, params: { payrollId } }));
  const unpublish = async (payrollId, requestedBy = "verify-admin") =>
    waitForResolution(await enqueue({ type: "unpublishPortal", requestedBy, params: { payrollId } }));

  const pay42 = {
    version: 1,
    payrollId: "pay-42",
    generatedAt: "2026-10-15T13:45:04.512Z",
    payroll: { name: "Semana 42", status: "pending", total: 300 },
    cycles: [
      { id: "c1", label: "Fundo/Norte/Ciclo 1", faenaName: "Fundo", subfaenaName: "Norte", dayPrices: { l1: {} }, labors: [{ id: "l1", name: "Principal", type: "main" }] },
      { id: "c2", label: "Fundo/Sur/Ciclo 2", faenaName: "Fundo", subfaenaName: "Sur", dayPrices: {}, labors: [{ id: "l2", name: "Poda", type: "trato" }] },
    ],
    workers: [
      {
        rut: "11111111-1", name: "Ana", groupLeader: "GRUPO A", bankCode: "012", accountType: 3, accountNumber: "000123456789",
        email: "ana@terra.test", paymentRut: "22222222-2", grossAmount: 200, advance: 50, bonus: 0, amount: 150,
        byCycle: { c1: 200 }, workdayIds: ["w1", "w2"], advanceIds: ["a1"], anticipoApplications: [{ advanceId: "a1", amount: 50 }], bonoApplications: [],
      },
      {
        rut: "3.333.333-3", name: "Beto", bankCode: "EFE", accountNumber: "", grossAmount: 100, advance: 0, bonus: 0, amount: 100,
        byCycle: { c2: 100 }, workdayIds: ["w3"],
      },
    ],
    workdays: [
      { id: "w1", cycleId: "c1", laborId: "l1", workerRut: "11111111-1", date: "2026-10-10", amount: 100 },
      { id: "w2", cycleId: "c1", laborId: "l1", workerRut: "11.111.111-1", date: "2026-10-11", amount: 100 },
      { id: "w3", cycleId: "c2", laborId: "l2", workerRut: "3333333-3", date: "2026-10-12", amount: 100, qty: 10 },
    ],
    advances: [{ id: "a1", workerRut: "11111111-1", type: "anticipo", amount: 50, date: "2026-10-01", note: "Adelanto" }],
  };
  await db.collection("payrolls").doc("pay-42").set({ name: "Semana 42 Corregida", status: "paid" });
  await db.collection("payrollSnapshots").doc("pay-42").set(pay42);
  await db.collection("payrolls").doc("pay-43").set({ name: "Semana 43", status: "pending" });
  await db.collection("payrollSnapshots").doc("pay-43").set({
    ...pay42,
    payrollId: "pay-43",
    generatedAt: "2026-10-22T13:00:00.000Z",
    payroll: { name: "Semana 43", status: "pending" },
    workers: [{ ...pay42.workers[0], amount: 80, workdayIds: [], advanceIds: [], anticipoApplications: [] }],
    workdays: [],
    advances: [],
  });

  // Lo publicado con la forma de una sola nómina: la cabecera con su
  // `payrollId` y las fichas sueltas por RUT, más una que quedó de otra.
  await db.collection("portalMeta").doc("current").set({
    version: 1,
    payrollId: "pay-old",
    generatedAt: "2026-10-01T12:00:00.000Z",
    payroll: { name: "Semana 40", status: "paid" },
    workerCount: 1,
    publishedAt: "2026-10-02T12:00:00.000Z",
  });
  await db.collection("portalPayslips").doc("99999999-9").set({ payrollId: "pay-old", workers: [{ rut: "99999999-9", name: "Vera" }] });
  await db.collection("portalPayslips").doc("88888888-8").set({ payrollId: "older" });

  const done = await publish("pay-42");
  check("publica desde la cola", done?.status === "done" && done?.result?.published === 2 && done?.result?.updated === false, done);
  const looseLeft = (await db.collection("portalPayslips").get()).docs.length;
  check("pasa lo publicado con una sola nómina a la lista y borra las fichas sueltas", looseLeft === 0 && (await slip("99999999-9", "pay-old").get()).exists, looseLeft);

  const ana = (await slip("11111111-1", "pay-42").get()).data();
  const worker = ana?.workers?.[0] || {};
  check("una ficha por trabajador y nómina, con la forma del JSON", ana?.workers?.length === 1 && ana?.payrollId === "pay-42", ana);
  check("la cuenta va en 4 dígitos, sin correo ni RUT de pago", worker.accountNumber === "6789" && !("email" in worker) && !("paymentRut" in worker), worker);
  check(
    "solo sus jornadas, también las guardadas con otro formato de RUT",
    ana?.workdays?.map((w) => w.id).join(",") === "w1,w2" && ana.workdays.every((w) => w.workerRut === "11111111-1"),
    ana?.workdays,
  );
  check("solo sus ciclos, sin los precios del día", ana?.cycles?.map((c) => c.id).join(",") === "c1" && !("dayPrices" in ana.cycles[0]), ana?.cycles);
  check("solo sus anticipos", ana?.advances?.map((a) => a.id).join(",") === "a1", ana?.advances);
  check("nombre y estado vivos de la nómina", ana?.payroll?.name === "Semana 42 Corregida" && ana?.payroll?.status === "paid", ana?.payroll);
  check("el RUT con puntos queda como id normalizado", (await slip("3333333-3", "pay-42").get()).exists);

  let meta = await readMeta();
  check(
    "la lista de publicadas suma la nueva, de la más nueva a la más vieja",
    meta?.version === 2 && meta?.payrolls?.map((p) => p.payrollId).join(",") === "pay-42,pay-old" && meta.payrolls[0].workerCount === 2 && !!meta.payrolls[0].publishedAt,
    meta,
  );

  const second = await publish("pay-43");
  meta = await readMeta();
  check(
    "otra nómina se suma sin tocar las publicadas",
    second?.status === "done" && meta?.payrolls?.map((p) => p.payrollId).join(",") === "pay-43,pay-42,pay-old" && (await slip("11111111-1", "pay-42").get()).exists,
    meta,
  );
  const anaSlips = await db.collection("portalPayslips").doc("11111111-1").collection("payslips").get();
  check("cada persona tiene una ficha por nómina publicada", anaSlips.docs.map((d) => d.id).sort().join(",") === "pay-42,pay-43", anaSlips.docs.map((d) => d.id));

  await db.collection("payrollSnapshots").doc("pay-42").set({ ...pay42, workers: [pay42.workers[0]] });
  const again = await publish("pay-42");
  check(
    "volver a publicar actualiza y borra solo las fichas de esa nómina que sobran",
    again?.result?.updated === true && again?.result?.removed === 1 && !(await slip("3333333-3", "pay-42").get()).exists && (await slip("11111111-1", "pay-43").get()).exists,
    again?.result,
  );

  const gone = await unpublish("pay-old");
  meta = await readMeta();
  check(
    "retirar una nómina borra sus fichas y la saca de la lista",
    gone?.status === "done" && gone?.result?.removed === 1 && !(await slip("99999999-9", "pay-old").get()).exists && meta?.payrolls?.map((p) => p.payrollId).join(",") === "pay-43,pay-42",
    gone,
  );
  check("y su índice", !(await db.collection("portalIndex").doc("pay-old").get()).exists);
  const twice = await unpublish("pay-old");
  check("retirar una que no está publicada falla", twice?.errorCode === "not-published", twice);

  const logs = await db.collection("logs").where("entity", "==", "portalMeta").get();
  check(
    "queda en la auditoría",
    logs.docs.some((d) => d.data().meta?.op === "publishPortal" && d.data().meta?.payrollId === "pay-42") &&
      logs.docs.some((d) => d.data().meta?.op === "unpublishPortal" && d.data().meta?.payrollId === "pay-old"),
  );

  // El JSON con sus jornadas en partes: la cabecera dice cuántas son.
  await db.collection("payrolls").doc("pay-44").set({ name: "Semana 44", status: "pending" });
  const { workdays: _inline, ...pay42Header } = pay42;
  await db.collection("payrollSnapshots").doc("pay-44").set({ ...pay42Header, payrollId: "pay-44", workdayParts: 2 });
  await db.collection("payrollSnapshotWorkdays").doc("pay-44__0").set({ payrollId: "pay-44", index: 0, workdays: pay42.workdays.slice(0, 2) });
  await db.collection("payrollSnapshotWorkdays").doc("pay-44__1").set({ payrollId: "pay-44", index: 1, workdays: pay42.workdays.slice(2) });
  const parted = await publish("pay-44");
  const anaParted = (await slip("11111111-1", "pay-44").get()).data();
  const betoParted = (await slip("3333333-3", "pay-44").get()).data();
  check(
    "arma el JSON con sus partes de jornadas",
    parted?.status === "done" && anaParted?.workdays?.map((w) => w.id).join(",") === "w1,w2" && betoParted?.workdays?.map((w) => w.id).join(",") === "w3",
    parted,
  );
  await db.collection("payrollSnapshotWorkdays").doc("pay-44__1").delete();
  const incomplete = await publish("pay-44");
  check("un JSON al que le falta una parte no se publica", incomplete?.errorCode === "incomplete-snapshot", incomplete);
  await unpublish("pay-44");

  const denied = await publish("pay-42", "verify-user");
  check("solo un admin publica", denied?.errorCode === "not-admin", denied);
  const deniedOut = await unpublish("pay-42", "verify-user");
  check("solo un admin retira", deniedOut?.errorCode === "not-admin" && (await slip("11111111-1", "pay-42").get()).exists, deniedOut);
  const missing = await publish("no-existe");
  check("una nómina que no existe falla sin tocar lo publicado", missing?.errorCode === "not-found" && (await readMeta())?.payrolls?.length === 2, missing);
}

console.log("");
console.log("respaldo");
{
  const bucket = getStorage().bucket();
  const backupFiles = async () => (await bucket.getFiles({ prefix: "backups/" }))[0].map((f) => f.name).sort();
  const readBackup = async (path) => {
    const [raw] = await bucket.file(path).download();
    const text = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw).toString("utf8") : raw.toString("utf8");
    return JSON.parse(text);
  };

  await db.collection("backupProbe").doc("p1").set({
    when: Timestamp.fromDate(new Date("2026-10-01T12:00:00Z")),
    owner: db.collection("worker").doc("11111111-1"),
    nested: { list: [1, "dos", null], ok: true },
  });
  await db.collection("weights").doc("2026-10-01").collection("entry").doc("e1").set({ kg: 12.5 });
  await db.collection("logs").add({ action: "create", entity: "probe" });

  const done = await waitForResolution(
    await enqueue({ type: "backup", requestedBy: "verify-admin", requestedByEmail: "admin@terra.test" }),
    { timeout: 120_000 },
  );
  check("respalda desde la cola", done?.status === "done" && done?.result?.totalDocs > 0, done);
  check("deja el avance en el job", done?.progress?.total > 0 && done?.progress?.step === done?.progress?.total, done?.progress);

  const backup = done?.result?.path ? await readBackup(done.result.path) : null;
  check("el archivo es un respaldo de TeRRa", backup?.format === "terra-backup" && backup?.version === 1, backup && { format: backup.format, version: backup.version });
  check("deja fuera la auditoría", backup && !("logs" in backup.collections) && backup.excluded?.includes("logs"), backup && Object.keys(backup.collections));
  check("trae las demás colecciones", backup && ["backupProbe", "functionJobs", "users", "payrolls"].every((c) => c in backup.collections), backup && Object.keys(backup.collections));
  check(
    "los conteos calzan con lo que trae",
    backup && Object.entries(backup.counts.collections).every(([c, n]) => backup.collections[c]?.length === n),
    backup?.counts,
  );
  const probe = backup?.collections?.backupProbe?.[0];
  check("una fecha de Firestore va marcada con su tipo", probe?.data?.when?.__type === "timestamp" && probe.data.when.iso === "2026-10-01T12:00:00.000Z", probe?.data?.when);
  check("una referencia va como su ruta", probe?.data?.owner?.__type === "reference" && probe.data.owner.path === "worker/11111111-1", probe?.data?.owner);
  check("lo demás va tal cual", JSON.stringify(probe?.data?.nested) === JSON.stringify({ list: [1, "dos", null], ok: true }), probe?.data?.nested);
  const entry = backup?.subcollections?.entry?.find((e) => e.path === "weights/2026-10-01/entry/e1");
  check("trae las subcolecciones con su ruta", entry?.data?.kg === 12.5, backup?.subcollections);

  const record = done?.result?.id ? (await db.collection("backups").doc(done.result.id).get()).data() : null;
  check(
    "deja la ficha del respaldo",
    record?.totalDocs === done?.result?.totalDocs && record?.trigger === "manual" && record?.requestedBy === "verify-admin" && record?.bytes > 0 && record?.bucket === bucket.name,
    record,
  );

  const before = await backupFiles();
  const denied = await waitForResolution(await enqueue({ type: "backup", requestedBy: "verify-user" }));
  check("solo un admin genera un respaldo", denied?.errorCode === "not-admin", denied);
  check("y no escribe nada", JSON.stringify(await backupFiles()) === JSON.stringify(before), await backupFiles());

  const scheduled = await runBackup(db, bucket, { trigger: "scheduled" });
  check("el semanal deja su ficha", (await db.collection("backups").doc(scheduled.id).get()).data()?.trigger === "scheduled", scheduled);

  // 13 respaldos más antiguos que los de recién, con su ficha: después del
  // próximo quedan los 12 más nuevos.
  for (let i = 0; i < 13; i++) {
    const id = backupIdOf(new Date(Date.UTC(2025, 0, 1 + i)));
    await bucket.file(`backups/${id}.json`).save("{}", { contentType: "application/json" });
    await db.collection("backups").doc(id).set({ createdAt: id, totalDocs: 0 });
  }
  const beforeLatest = await backupFiles();
  const latest = await runBackup(db, bucket, { trigger: "scheduled" });
  const files = await backupFiles();
  const records = (await db.collection("backups").get()).docs.map((d) => d.id).sort();
  check("guarda solo los últimos 12", files.length === 12 && latest.pruned === beforeLatest.length + 1 - 12, { files: files.length, pruned: latest.pruned });
  check("borra los más antiguos", JSON.stringify(files) === JSON.stringify([...beforeLatest, latest.path].sort().slice(-12)), files);
  check("y sus fichas", records.length === 12 && records.every((id) => files.includes(`backups/${id}.json`)), records);

  const link = (params, requestedBy = "verify-admin") =>
    enqueue({ type: "backupDownloadUrl", requestedBy, params }).then((ref) => waitForResolution(ref));
  check("el enlace lo pide solo un admin", (await link({ backupId: latest.id }, "verify-user"))?.errorCode === "not-admin");
  check("rechaza un id que no es de respaldo", (await link({ backupId: "../worker" }))?.errorCode === "invalid-params");
  check("avisa si el respaldo ya no está", (await link({ backupId: backupIdOf(new Date(Date.UTC(2024, 0, 1))) }))?.errorCode === "not-found");
  const signed = await link({ backupId: latest.id });
  console.log(`  (el enlace de un respaldo que existe, en el emulador: ${signed?.status}${signed?.errorCode ? " " + signed.errorCode : ""})`);
}

console.log("");
console.log("marca de acceso (syncAccessClaim)");
{
  const auth = getAuth();
  const account = await auth.createUser({ email: `acceso-${Date.now()}@terra.test`, password: "clave-de-prueba" });
  const claimOf = async () => (await auth.getUser(account.uid)).customClaims?.appAccess;
  // La marca la pone el trigger, así que se espera por sondeo.
  const waitForClaim = async (expected) => {
    const deadline = Date.now() + TIMEOUT_MS;
    for (;;) {
      const value = await claimOf();
      if (value === expected || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 250));
    }
  };
  const profile = db.collection("users").doc(account.uid);

  check("sin perfil, la cuenta no tiene la marca", (await claimOf()) === undefined);
  await profile.set({ role: "user" });
  check("con perfil, la marca queda en true", (await waitForClaim(true)) === true);
  await auth.setCustomUserClaims(account.uid, { appAccess: true, otra: "x" });
  await profile.update({ disabled: true });
  check("al suspenderla, queda en false", (await waitForClaim(false)) === false);
  check("conserva las otras marcas", (await auth.getUser(account.uid)).customClaims?.otra === "x");
  await profile.update({ disabled: false });
  check("al reactivarla, vuelve a true", (await waitForClaim(true)) === true);
  await profile.update({ role: "harvest" });
  check("con el rol de cosecha, queda en false", (await waitForClaim(false)) === false);
  await profile.update({ role: "user" });
  check("al volver a usuario, vuelve a true", (await waitForClaim(true)) === true);
  await profile.delete();
  check("al borrar el perfil, queda en false", (await waitForClaim(false)) === false);
}

console.log("");
console.log("ficha esencial y padrón (syncHarvestWorker, rebuildHarvestWorkers)");
{
  const workers = db.collection("worker");
  const cards = db.collection("harvestWorkers");
  const prefix = db.collection("qrPrefixes").doc("VQ");
  const rosterOf = async () => (await prefix.get()).data()?.padron || {};
  // Lo escribe el trigger, así que se espera por sondeo.
  const waitFor = async (read, ok) => {
    const deadline = Date.now() + TIMEOUT_MS;
    for (;;) {
      const value = await read();
      if (ok(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 250));
    }
  };
  const cardOf = async (id) => {
    const snap = await cards.doc(id).get();
    return snap.exists ? snap.data() : null;
  };

  await prefix.set({ label: "VQ — Verificación", active: true, padron: {} });
  await workers.doc("11111111-1").set({
    name: "ANA PRUEBA",
    rut: "11111111-1",
    idQr: ["vq-1", "VQ-2"],
    groupLeader: ["CHILENOS", "EXTRANJEROS"],
    bankDetails: ["11111111-1", "123456", 3, "012"],
    paymentName: "",
    email: "ana@terra.test",
    address: "Calle Falsa 123",
    pensionFund: "Modelo",
  });

  const ana = await waitFor(() => cardOf("11111111-1"), Boolean);
  check(
    "la ficha esencial trae nombre, RUT, QR, líder y datos de pago",
    ana?.name === "ANA PRUEBA" && ana?.idQr?.join() === "VQ-1,VQ-2" && ana?.groupLeader?.[0] === "CHILENOS" && ana?.bankDetails?.[1] === "123456" && ana?.email === "ana@terra.test",
    ana,
  );
  check("y nada más de la ficha", ana && !("address" in ana) && !("pensionFund" in ana), ana);
  let roster = await waitFor(rosterOf, (r) => r["VQ-2"]);
  check(
    "el padrón del prefijo la anota con su nombre y su líder",
    roster["VQ-1"]?.rut === "11111111-1" && roster["VQ-2"]?.name === "ANA PRUEBA" && roster["VQ-1"]?.groupLeader === "CHILENOS",
    roster,
  );
  check("y el prefijo queda con la hora de escritura", !!(await prefix.get()).data()?.updatedAt);

  const stamp = ana.updatedAt?.toMillis?.();
  await workers.doc("11111111-1").update({ address: "Otra Calle 456" });
  await new Promise((r) => setTimeout(r, 2000));
  check("un cambio que no toca la ficha esencial no la escribe", (await cardOf("11111111-1"))?.updatedAt?.toMillis?.() === stamp);

  await workers.doc("11111111-1").update({ name: "ANA MARÍA PRUEBA", groupLeader: ["EXTRANJEROS", "CHILENOS"] });
  roster = await waitFor(rosterOf, (r) => r["VQ-1"]?.name === "ANA MARÍA PRUEBA");
  check("el nombre y el líder nuevos llegan al padrón", roster["VQ-1"]?.name === "ANA MARÍA PRUEBA" && roster["VQ-2"]?.groupLeader === "EXTRANJEROS", roster);

  // El QR VQ-1 pasa a Beto. Primero llega el alta de Beto y después la baja de
  // Ana: la baja no se lo quita.
  await workers.doc("22222222-2").set({ name: "BETO PRUEBA", rut: "22222222-2", idQr: ["VQ-1"], groupLeader: ["CHILENOS"] });
  await waitFor(rosterOf, (r) => r["VQ-1"]?.rut === "22222222-2");
  await workers.doc("11111111-1").update({ idQr: ["VQ-2"] });
  await waitFor(() => cardOf("11111111-1"), (c) => c?.idQr?.join() === "VQ-2");
  roster = await rosterOf();
  check("un QR que pasa a otra persona queda con ella, aunque la baja llegue después", roster["VQ-1"]?.rut === "22222222-2", roster);

  await workers.doc("22222222-2").update({ idQr: ["ZZ-1", "VQ-1"] });
  await waitFor(() => cardOf("22222222-2"), (c) => c?.idQr?.length === 2);
  check("no crea un prefijo que no existe", !(await db.collection("qrPrefixes").doc("ZZ").get()).exists);

  await workers.doc("11111111-1").update({ mergedInto: "22222222-2" });
  roster = await waitFor(rosterOf, (r) => !r["VQ-2"]);
  check("una ficha unida a otra sale del padrón", !roster["VQ-2"] && roster["VQ-1"]?.rut === "22222222-2", roster);
  check("y pierde su ficha esencial", (await waitFor(() => cardOf("11111111-1"), (c) => c === null)) === null);

  await workers.doc("22222222-2").delete();
  roster = await waitFor(rosterOf, (r) => !r["VQ-1"]);
  check("una ficha borrada sale del padrón", !roster["VQ-1"], roster);
  check("y pierde su ficha esencial", (await waitFor(() => cardOf("22222222-2"), (c) => c === null)) === null);

  // La reparación: un padrón y una ficha esencial que quedaron mal.
  await workers.doc("33333333-3").set({ name: "CARLA PRUEBA", rut: "33333333-3", idQr: ["VQ-3"], groupLeader: [] });
  await waitFor(rosterOf, (r) => r["VQ-3"]);
  await prefix.update({ padron: { "VQ-9": { rut: "99999999-9", name: "NADIE" } } });
  await cards.doc("99999999-9").set({ name: "NADIE" });
  await workers.doc("44444444-4").set({ name: "DANI PRUEBA", rut: "44444444-4", idQr: ["ZZ-5"], groupLeader: [] });
  await waitFor(() => cardOf("44444444-4"), Boolean);
  const rebuild = (requestedBy) =>
    enqueue({ type: "rebuildHarvestWorkers", requestedBy }).then((ref) => waitForResolution(ref));
  check("reconstruir lo pide solo un admin", (await rebuild("verify-user"))?.errorCode === "not-admin");
  const rebuilt = await rebuild("verify-admin");
  roster = await rosterOf();
  check(
    "reconstruir deja el padrón como dicen las fichas",
    rebuilt?.status === "done" && roster["VQ-3"]?.rut === "33333333-3" && !roster["VQ-9"],
    { result: rebuilt?.result, roster },
  );
  check("cuenta lo que cambió", rebuilt?.result?.roster?.added === 1 && rebuilt?.result?.roster?.removed === 1, rebuilt?.result);
  check("y borra la ficha esencial que sobraba", (await cardOf("99999999-9")) === null);
  check("avisa los prefijos sin documento", rebuilt?.result?.missingPrefixes?.join() === "ZZ", rebuilt?.result?.missingPrefixes);
}

console.log("");
console.log("consulta pública de la cosecha (harvestLookup)");
{
  // Las piezas puras.
  check(
    "normaliza el RUT",
    normalizeRut("12.345.678-k") === "12345678-K" &&
      normalizeRut("12345678k") === "12345678-K" &&
      normalizeRut("123456789-B") === "123456789-B" &&
      normalizeRut("abc") === "",
  );
  check(
    "enmascara el RUT",
    maskRut("12345678-K") === "12.345.***-K" && maskRut("1234567-8") === "1.234.***-8" && maskRut("123456789-B") === "123.456.***-B",
    [maskRut("12345678-K"), maskRut("1234567-8"), maskRut("123456789-B")],
  );
  check(
    "entiende la consulta",
    JSON.stringify(parseLookup({ rut: ["12.345.678-5", "1-9"], from: "2026-02-01" })) ===
      JSON.stringify({ kind: "rut", rut: "12345678-5", from: "2026-02-01", to: "" }) &&
      parseLookup({ qr: " hp-12 " })?.code === "HP-12" &&
      parseLookup({ leader: " chilenos " })?.leader === "CHILENOS" &&
      parseLookup({ leaders: "1" })?.kind === "leaders",
  );
  check(
    "rechaza lo que no entiende",
    [{}, { qr: "HP12" }, { rut: "12345678-5", from: "ayer" }, { rut: "12345678-5", from: "2026-03-01", to: "2026-02-01" }, { leader: "" }, { rut: { a: "1" } }].every(
      (q) => parseLookup(q) === null,
    ),
  );
  {
    const allow = createRateLimiter({ limit: 2, windowMs: 1000, maxKeys: 2 });
    const calls = [allow("a", 0), allow("a", 10), allow("a", 20), allow("b", 30), allow("c", 40), allow("a", 1000), allow("c", 1100)];
    check("el tope corta en la ventana, vuelve en la siguiente y no crece sin fin", calls.join() === "true,true,false,true,false,true,true", calls);
  }
  {
    const cache = createTtlCache({ ttlMs: 1000, maxEntries: 2 });
    cache.set("a", 1, 0);
    cache.set("b", 2, 0);
    const fresh = cache.get("a", 500);
    cache.set("c", 3, 600);
    check("la memoria vence y suelta la entrada más vieja", fresh === 1 && cache.get("a", 700) === undefined && cache.get("b", 1000) === undefined && cache.get("c", 1000) === 3);
  }

  // La función, contra el emulador. Todo en serie: la memoria y los topes son
  // de cada instancia.
  const base = `http://${process.env.FUNCTIONS_EMULATOR_HOST || "127.0.0.1:5001"}/${PROJECT}/us-central1/harvestLookup`;
  const ask = async (params, { method = "GET", headers = {} } = {}) => {
    const res = await fetch(`${base}?${new URLSearchParams(params)}`, { method, headers });
    const text = await res.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    return { status: res.status, body, text, headers: res.headers };
  };

  const cards = db.collection("harvestWorkers");
  const weights = db.collection("harvestWeights");
  await db.collection("qrPrefixes").doc("VL").set({
    label: "VL — Consulta",
    active: true,
    qualityMap: { 5: 1 },
    padron: { "VL-7": { rut: "14141414-4", name: "LUCIA CONSULTA", groupLeader: "LIDER CONSULTA" } },
  });
  await db.collection("catalogs").doc("qualities").set({ entries: [{ value: 0, label: "Exportación" }, { value: 1, label: "IQF" }] });
  await db.collection("groupLeader").doc("liderConsultaId").set({ name: "LIDER CONSULTA", habilitado: true });
  await db.collection("groupLeader").doc("Lider Viejo").set({ habilitado: false });
  await cards.doc("14141414-4").set({
    rut: "14141414-4",
    name: "LUCIA CONSULTA",
    idQr: ["VL-7"],
    groupLeader: ["LIDER CONSULTA"],
    bankDetails: ["14141414-4", "14141414", "3", "012"],
    paymentName: "",
    email: "lucia@terra.test",
  });
  // Una ficha con id de cédula provisoria y su RUT legal, y otra con el líder
  // escrito en minúsculas.
  await cards.doc("15151515-B").set({ rut: "16161616-6", name: "TOMAS CONSULTA", idQr: ["VL-8"], groupLeader: ["Otro Lider", "Lider Consulta"] });
  await cards.doc("18181818-8").set({ rut: "18181818-8", name: "PEDRO CONSULTA", idQr: [], groupLeader: ["lider consulta"] });
  const weightDoc = (rut, dateKey, amount, extra = {}) =>
    weights.add({
      rut,
      dateKey,
      amount,
      prefix: "VL",
      idQr: "VL-7",
      weightProcess: 5,
      weightType: 0,
      paid: false,
      supervisor: "sup@terra.test",
      createdBy: "uid-supervisora",
      dateInsert: Timestamp.now(),
      ...extra,
    });
  await weightDoc("14141414-4", "2026-01-05", 3.5);
  await weightDoc("14141414-4", "2026-01-20", 2, { paid: true });
  await weightDoc("15151515-B", "2026-01-06", 4);
  await weightDoc("16161616-6", "2026-01-07", 1.5);
  await weightDoc("17171717-7", "2026-01-05", 9);
  // Uno eliminado en la app de escaneo: queda anulado y la consulta lo salta.
  await weightDoc("14141414-4", "2026-01-21", 50, { voidedAt: Timestamp.now(), voidedBy: "uid-supervisora" });

  const byRut = await ask({ rut: "14.141.414-4" });
  check("busca por RUT escrito con puntos", byRut.status === 200 && byRut.body?.worker?.name === "LUCIA CONSULTA", { status: byRut.status, body: byRut.body });
  check("por RUT trae el RUT completo y los códigos", byRut.body?.worker?.rut === "14141414-4" && byRut.body?.worker?.idQr?.join() === "VL-7", byRut.body?.worker);
  check(
    "trae sus pesajes y solo los suyos",
    byRut.body?.weights?.length === 2 && byRut.body.weights.every((w) => ["2026-01-05", "2026-01-20"].includes(w.dateKey)),
    byRut.body?.weights,
  );
  check("no trae los pesajes eliminados en la app de escaneo", !byRut.body?.weights?.some((w) => w.amount === 50), byRut.body?.weights);
  check(
    "de cada pesaje, solo lo que ve el visor",
    byRut.body?.weights?.every((w) => Object.keys(w).sort().join() === "amount,dateKey,paid,prefix,weightProcess,weightType"),
    byRut.body?.weights?.[0],
  );
  check("nunca datos de pago, correo, quién pesó ni el padrón", !/bankDetails|lucia@terra\.test|sup@terra\.test|uid-supervisora|padron/.test(byRut.text), byRut.text);
  check(
    "trae la faena con sus mapas y los catálogos",
    byRut.body?.prefixes?.VL?.label === "VL — Consulta" && byRut.body.prefixes.VL.qualityMap?.["5"] === 1 && byRut.body?.catalogs?.qualities?.length === 2,
    { prefixes: byRut.body?.prefixes, catalogs: byRut.body?.catalogs },
  );
  check("guarda la respuesta un minuto en el navegador", byRut.headers.get("cache-control") === "private, max-age=60", byRut.headers.get("cache-control"));

  const ranged = await ask({ rut: "14141414-4", from: "2026-01-10", to: "2026-01-31" });
  check("filtra por fechas", ranged.body?.weights?.length === 1 && ranged.body.weights[0].dateKey === "2026-01-20", ranged.body?.weights);

  const byQr = await ask({ qr: "vl-7" });
  check("busca por QR escrito en minúsculas", byQr.status === 200 && byQr.body?.worker?.name === "LUCIA CONSULTA" && byQr.body?.weights?.length === 2, byQr.body);
  check("por QR el RUT va parcial", byQr.body?.worker?.rut === "14.141.***-4", byQr.body?.worker?.rut);

  const byLegal = await ask({ rut: "16161616-6" });
  const byId = await ask({ rut: "15151515-B" });
  check(
    "encuentra la ficha por su RUT legal, con los pesajes de sus dos RUT",
    byLegal.body?.worker?.name === "TOMAS CONSULTA" && byLegal.body?.weights?.length === 2,
    byLegal.body,
  );
  check("y por el id de la ficha", byId.body?.worker?.name === "TOMAS CONSULTA" && byId.body?.weights?.length === 2, byId.body);

  const unknown = await ask({ rut: "19191919-1" });
  check("un RUT sin ficha da 404", unknown.status === 404 && unknown.body?.error === "notFound", { status: unknown.status, body: unknown.body });
  const bad = [];
  for (const params of [{ rut: "abc" }, { qr: "VL7" }, { rut: "14141414-4", from: "ayer" }, {}]) bad.push(await ask(params));
  check("una consulta que no se entiende da 400", bad.every((r) => r.status === 400 && r.body?.error === "badRequest"), bad.map((r) => r.status));
  const post = await ask({ leaders: "1" }, { method: "POST" });
  check("solo acepta GET", post.status === 405, post.status);

  const leaders = await ask({ leaders: "1" });
  check(
    "lista los líderes habilitados",
    leaders.body?.leaders?.includes("LIDER CONSULTA") && !leaders.body.leaders.includes("LIDER VIEJO"),
    leaders.body,
  );
  const group = await ask({ leader: "lider consulta" });
  const member = Object.fromEntries((group.body?.workers || []).map((w) => [w.name, w]));
  check(
    "el grupo trae a quien está y a quien estuvo, como sea que se escribió el líder",
    group.body?.workers?.length === 3 &&
      member["LUCIA CONSULTA"]?.status === "active" &&
      member["PEDRO CONSULTA"]?.status === "active" &&
      member["TOMAS CONSULTA"]?.status === "past",
    group.body,
  );
  check(
    "en el grupo el RUT va parcial y no trae nada más",
    group.body?.workers?.every((w) => Object.keys(w).sort().join() === "name,rut,status") && member["TOMAS CONSULTA"]?.rut === "16.161.***-6",
    group.body?.workers,
  );
  const disabled = await ask({ leader: "LIDER VIEJO" });
  check("el grupo de un líder deshabilitado da 404", disabled.status === 404, disabled.status);

  // El emulador abre CORS a cualquier sitio (`enableCors`), así que la lista
  // de sitios se prueba aparte.
  const fromViewer = await ask({ leaders: "1" }, { headers: { Origin: "https://serviciosagricolashp.github.io" } });
  check(
    "responde CORS al visor",
    fromViewer.headers.get("access-control-allow-origin") === "https://serviciosagricolashp.github.io",
    fromViewer.headers.get("access-control-allow-origin"),
  );
  const allows = (origin) => LOOKUP_ORIGINS.some((o) => (o instanceof RegExp ? o.test(origin) : o === origin));
  check(
    "CORS deja al visor y al servidor local, no a otro sitio",
    allows("https://serviciosagricolashp.github.io") &&
      allows("http://localhost:5173") &&
      allows("http://127.0.0.1:4173") &&
      !allows("https://otro.example") &&
      !allows("http://localhost.otro.example") &&
      !allows("https://serviciosagricolashp.github.io.otro.example"),
  );

  await cards.doc("14141414-4").update({ name: "LUCIA CAMBIADA" });
  const again = await ask({ rut: "14.141.414-4" });
  check("la misma consulta sale de la memoria durante un minuto", again.body?.worker?.name === "LUCIA CONSULTA", again.body?.worker);

  const burst = [];
  for (let i = 0; i <= CLIENT_LIMIT.limit; i += 1) {
    burst.push((await ask({ leaders: "1" }, { headers: { "X-Forwarded-For": "203.0.113.7" } })).status);
  }
  check("una IP que pasa su tope recibe 429", burst[0] === 200 && burst.at(-1) === 429, burst.join(","));
}

console.log("");
console.log("árbol de asistencia (syncAttendanceCycle, rebuildAttendanceCycles)");
{
  const cycles = db.collection("cycles");
  const faenas = db.collection("faenas");
  const subfaenas = db.collection("subfaenas");
  const tree = db.collection("attendanceCycles");
  const waitFor = async (read, ok) => {
    const deadline = Date.now() + TIMEOUT_MS;
    for (;;) {
      const value = await read();
      if (ok(value) || Date.now() > deadline) return value;
      await new Promise((r) => setTimeout(r, 250));
    }
  };
  const treeOf = async (id) => {
    const snap = await tree.doc(id).get();
    return snap.exists ? snap.data() : null;
  };

  await faenas.doc("fv1").set({ name: "Fundo Verificación", counterparties: [{ rut: "76000000-0", name: "Cliente SpA" }] });
  await subfaenas.doc("sv1").set({ faenaId: "fv1", name: "Cuartel Uno", counterpartyRut: "76000000-0" });
  await cycles.doc("cv1").set({
    faenaId: "fv1",
    subfaenaId: "sv1",
    label: "Fundo Verificación/Cuartel Uno/Temporada",
    status: "open",
    startDate: "2026-12-01",
    days: ["2026-12-01", "2026-12-02"],
    notes: "nota de la oficina",
    dayPrices: { l1: { "2026-12-01": { piso: 25000 } } },
    summaryTotals: { pagar: 1200000, cobrar: 1800000 },
    labors: [
      {
        id: "l1",
        name: "Cosecha",
        type: "cosecha",
        baseDayDefault: 22000,
        bonusManejo: 5000,
        workers: [
          { rut: "11111111-1", name: "ANA PRUEBA", monthly: true },
          { rut: "22222222-2", name: "BETO PRUEBA", isTemp: true, groupLeader: "CHILENOS" },
        ],
      },
    ],
  });

  const projection = await waitFor(() => treeOf("cv1"), Boolean);
  check(
    "la proyección trae el ciclo con los nombres resueltos",
    projection?.cycleLabel === "Fundo Verificación/Cuartel Uno/Temporada" &&
      projection?.faenaName === "Fundo Verificación" &&
      projection?.subfaenaName === "Cuartel Uno" &&
      projection?.days?.length === 2 &&
      projection?.labors?.[0]?.name === "Cosecha",
    projection,
  );
  check(
    "la nómina del ciclo, sin cómo se le paga a cada persona",
    projection?.workers?.length === 2 && projection.workers[1].groupLeader === "CHILENOS" && !("monthly" in projection.workers[0]),
    projection?.workers,
  );
  // Es la razón de ser de la colección: las reglas no filtran campos, así que
  // un monto que llegue acá lo ve la app de terreno.
  const flat = JSON.stringify(projection);
  check(
    "y ningún monto del ciclo",
    !["dayPrices", "summaryTotals", "baseDayDefault", "bonusManejo", "bonusSupervision", "overtimeRate", "notes"].some((k) => flat.includes(k)),
    projection,
  );

  const stamp = projection.updatedAt?.toMillis?.();
  await cycles.doc("cv1").update({ dayPrices: { l1: { "2026-12-01": { piso: 99000 } } }, summaryTotals: { pagar: 1, cobrar: 2 } });
  await new Promise((r) => setTimeout(r, 2000));
  check("cambiar precios no reescribe la proyección", (await treeOf("cv1"))?.updatedAt?.toMillis?.() === stamp);

  await cycles.doc("cv1").update({ labors: [{ id: "l1", name: "Cosecha", type: "cosecha", workers: [] }, { id: "l2", name: "Poda", type: "trato", workers: [] }] });
  check(
    "una labor nueva sí la reescribe",
    (await waitFor(() => treeOf("cv1"), (p) => p?.labors?.length === 2))?.labors?.[1]?.name === "Poda",
  );

  await faenas.doc("fv1").update({ name: "Fundo Renombrado" });
  check(
    "renombrar la faena llega a la proyección",
    (await waitFor(() => treeOf("cv1"), (p) => p?.faenaName === "Fundo Renombrado"))?.faenaName === "Fundo Renombrado",
  );
  await subfaenas.doc("sv1").update({ name: "Cuartel Dos" });
  check(
    "y renombrar la subfaena también",
    (await waitFor(() => treeOf("cv1"), (p) => p?.subfaenaName === "Cuartel Dos"))?.subfaenaName === "Cuartel Dos",
  );

  // La reparación: una proyección que quedó de un ciclo que ya no existe.
  await tree.doc("fantasma").set({ faenaId: "fv1", cycleLabel: "No existe" });
  const rebuild = (requestedBy) =>
    enqueue({ type: "rebuildAttendanceCycles", requestedBy }).then((ref) => waitForResolution(ref));
  check("reconstruir lo pide solo un admin", (await rebuild("verify-user"))?.errorCode === "not-admin");
  const rebuilt = await rebuild("verify-admin");
  check("reconstruir borra la proyección de un ciclo que no está", rebuilt?.status === "done" && (await treeOf("fantasma")) === null, rebuilt?.result);
  check("y deja en pie la del ciclo vivo", (await treeOf("cv1"))?.faenaName === "Fundo Renombrado");

  await cycles.doc("cv1").delete();
  check("borrar el ciclo borra su proyección", (await waitFor(() => treeOf("cv1"), (p) => p === null)) === null);
}

console.log("");
console.log("fichas de ingreso (onboardingForm)");
{
  // Las piezas puras.
  const TODAY = "2026-12-22";
  const person = (extra = {}) => ({
    name: "Rosa Inventada Soto",
    rut: "11.111.111-1",
    sex: "female",
    nationality: "Chilena",
    birthDate: "1995-03-04",
    maritalStatus: "single",
    address: "Pasaje Inventado 12",
    commune: "Purranque",
    email: "",
    phone: "+56 9 1234 5678",
    pensionFund: "Modelo",
    healthInsurance: "Fonasa",
    bank: { code: "012", type: 3 },
    ...extra,
  });
  const errorOf = (extra) => onboardingFormOf(person(extra), TODAY).error;
  check(
    "normaliza y valida el RUT como TeRRa",
    onboardingNormalizeRut("012.345.678-5") === "12345678-5" &&
      onboardingNormalizeRut("12345678k") === "12345678-K" &&
      validRut("12345678-5") &&
      !validRut("12345678-4") &&
      validRut("123456789-B"),
  );
  const base = onboardingFormOf(person(), TODAY).value;
  check(
    "la ficha queda con los nombres de worker; la Cuenta RUT, con el RUT sin dígito",
    base?.rut === "11111111-1" && base.bankDetails.join() === "11111111-1,11111111,3,012" && base.paymentName === "" && base.sex === "female",
    base,
  );
  check(
    "limpia el número de cuenta y exige el titular de una cuenta ajena",
    onboardingFormOf(person({ bank: { code: "037", type: 1, number: "00-123-45678-09" } }), TODAY).value?.bankDetails.join() === "11111111-1,1234567809,1,037" &&
      errorOf({ bank: { code: "037", type: 1, number: "123", paymentRut: "22.222.222-2" } }) === "bank.holderName" &&
      onboardingFormOf(person({ bank: { code: "037", type: 1, number: "123", paymentRut: "22.222.222-2", holderName: "Ana Inventada" } }), TODAY).value
        ?.paymentName === "Ana Inventada" &&
      onboardingFormOf(person({ bank: { code: "EFE" } }), TODAY).value?.bankDetails.join() === "11111111-1,11111111,3,EFE",
  );
  check(
    "acepta Coopeuch y Caja Los Andes",
    onboardingFormOf(person({ bank: { code: "672", type: 1, number: "123456" } }), TODAY).value?.bankDetails[3] === "672" &&
      onboardingFormOf(person({ bank: { code: "732", type: 1, number: "123456" } }), TODAY).value?.bankDetails[3] === "732",
  );
  check(
    "rechaza cada campo que está mal, con su nombre",
    errorOf({ name: "" }) === "name" &&
      errorOf({ name: 12 }) === "name" &&
      errorOf({ rut: "11.111.111-2" }) === "rut" &&
      errorOf({ sex: "otro" }) === "sex" &&
      errorOf({ maritalStatus: "" }) === "maritalStatus" &&
      errorOf({ birthDate: "2030-01-01" }) === "birthDate" &&
      errorOf({ birthDate: "1995-02-30" }) === "birthDate" &&
      errorOf({ email: "rosa@" }) === "email" &&
      errorOf({ phone: "1234" }) === "phone" &&
      errorOf({ address: "x".repeat(201) }) === "address" &&
      errorOf({ bank: { code: "999", type: 1, number: "1" } }) === "bank.code" &&
      errorOf({ bank: { code: "012", type: 2 } }) === "bank.type",
  );
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 7)]);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(60, 7)]);
  const dataUrl = (type, buffer) => `data:${type};base64,${buffer.toString("base64")}`;
  check(
    "acepta solo una imagen de verdad y de tamaño razonable",
    photoOf(dataUrl("image/jpeg", jpeg))?.contentType === "image/jpeg" &&
      photoOf(dataUrl("image/png", png))?.contentType === "image/png" &&
      photoOf(dataUrl("image/jpeg", png)) === null &&
      photoOf(dataUrl("image/gif", jpeg)) === null &&
      photoOf(dataUrl("image/jpeg", Buffer.concat([jpeg, Buffer.alloc(PHOTO_MAX_BYTES)]))) === null,
  );
  check(
    "entiende el envío y rechaza lo que no",
    parseSubmission({ link: "x".repeat(20), consent: true, form: person() }, TODAY).form?.rut === "11111111-1" &&
      parseSubmission({ link: "corto", consent: true, form: person() }, TODAY).error === "link" &&
      parseSubmission({ link: "x".repeat(20), consent: false, form: person() }, TODAY).error === "consent" &&
      parseSubmission({ link: "x".repeat(20), consent: true, form: person(), formId: "a".repeat(20) }, TODAY).error === "editKey" &&
      parseSubmission({ link: "x".repeat(20), consent: true, form: person(), photos: { front: "hola" } }, TODAY).error === "photos.front",
  );
  check(
    "un link no recibe fichas revocado, vencido o con la contratación cerrada",
    linkProblem(null, null, TODAY) === "notFound" &&
      linkProblem({ revoked: true }, { status: "open" }, TODAY) === "revoked" &&
      linkProblem({ expiresOn: "2026-12-21" }, { status: "open" }, TODAY) === "expired" &&
      linkProblem({ expiresOn: "2026-12-22" }, { status: "closed" }, TODAY) === "closed" &&
      linkProblem({ expiresOn: "2026-12-22" }, { status: "open" }, TODAY) === null,
  );
  check("la clave se compara por su hash", keyMatches("clave", hashOf("clave")) && !keyMatches("otra", hashOf("clave")) && !keyMatches("clave", "x"));

  // La función, contra el emulador.
  const fnBase = `http://${process.env.FUNCTIONS_EMULATOR_HOST || "127.0.0.1:5001"}/${PROJECT}/us-central1/onboardingForm`;
  const readBody = async (res) => {
    const text = await res.text();
    try {
      return { status: res.status, body: JSON.parse(text), text };
    } catch {
      return { status: res.status, body: null, text };
    }
  };
  const info = (link, headers = {}) => fetch(`${fnBase}?${new URLSearchParams({ link })}`, { headers }).then(readBody);
  const send = (body) =>
    fetch(fnBase, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(readBody);
  const photos = { front: dataUrl("image/jpeg", jpeg), back: dataUrl("image/png", png) };

  const OPEN = "verifyLinkAbierto0001";
  const links = db.collection("onboardingLinks");
  const formsCol = db.collection("onboardingForms");
  await db.collection("employers").doc("eOn").set({ name: "Servicios Inventados SpA", rut: "76123456-0" });
  await db.collection("principals").doc("pOn").set({ name: "Agrícola Inventada", rut: "77000000-0" });
  await db.collection("hirings").doc("hOn").set({
    employerId: "eOn",
    principalId: "pOn",
    jobTitle: "Cosechero de cerezas",
    workType: "Temporada",
    startDate: "2026-12-28",
    status: "open",
  });
  await db.collection("hirings").doc("hClosed").set({ employerId: "eOn", principalId: "pOn", status: "closed" });
  await links.doc(OPEN).set({ hiringId: "hOn", supervisorName: "Juan Inventado", maxUses: 2, usedCount: 0, expiresOn: "2099-12-31", revoked: false });
  await links.doc("verifyLinkRevocado01").set({ hiringId: "hOn", maxUses: 5, usedCount: 0, expiresOn: "2099-12-31", revoked: true });
  await links.doc("verifyLinkVencido001").set({ hiringId: "hOn", maxUses: 5, usedCount: 0, expiresOn: "2020-01-01", revoked: false });
  await links.doc("verifyLinkCerrado001").set({ hiringId: "hClosed", maxUses: 5, usedCount: 0, expiresOn: "2099-12-31", revoked: false });
  const usedCount = async () => (await links.doc(OPEN).get()).data()?.usedCount;

  const shown = await info(OPEN);
  check(
    "muestra la contratación del link y nada más",
    shown.status === 200 &&
      Object.keys(shown.body || {}).sort().join() === "employer,expiresOn,full,jobTitle,principal,startDate,workType" &&
      shown.body.employer === "Servicios Inventados SpA" &&
      shown.body.principal === "Agrícola Inventada" &&
      shown.body.full === false,
    shown,
  );
  const problems = await Promise.all([info("noExisteEsteLink0001"), info("verifyLinkRevocado01"), info("verifyLinkVencido001"), info("verifyLinkCerrado001"), info("corto")]);
  check(
    "avisa si el link no existe, está revocado, vencido o cerrado, o no tiene forma de link",
    problems.map((p) => `${p.status}:${p.body?.error}`).join() === "404:notFound,410:revoked,410:expired,410:closed,400:invalid",
    problems.map((p) => p.body),
  );

  const noPhotos = await send({ link: OPEN, consent: true, form: person() });
  check("una ficha nueva sin las fotos no entra ni gasta cupo", noPhotos.status === 400 && noPhotos.body?.field === "photos" && (await usedCount()) === 0, noPhotos.body);
  const badField = await send({ link: OPEN, consent: true, form: person({ rut: "11.111.111-2" }), photos });
  check("un campo mal escrito vuelve con su nombre", badField.status === 400 && badField.body?.field === "rut", badField.body);

  const first = await send({ link: OPEN, consent: true, form: person(), photos });
  const formId = first.body?.formId;
  const saved = formId ? (await formsCol.doc(formId).get()).data() : null;
  check("guarda la ficha nueva y gasta un cupo", first.status === 200 && first.body?.replaced === false && (await usedCount()) === 1, first.body);
  check(
    "la ficha queda pendiente, con los datos limpios, el link, la contratación y la clave en hash",
    saved?.status === "pending" &&
      saved.rut === "11111111-1" &&
      saved.linkId === OPEN &&
      saved.hiringId === "hOn" &&
      saved.editKeyHash === hashOf(first.body?.editKey) &&
      Boolean(saved.consentAt) &&
      Boolean(saved.submittedAt),
    saved,
  );
  const bucket = getStorage().bucket();
  const [frontMeta] = formId ? await bucket.file(`onboardingForms/${formId}/front`).getMetadata() : [{}];
  const [backMeta] = formId ? await bucket.file(`onboardingForms/${formId}/back`).getMetadata() : [{}];
  check(
    "las fotos del carnet quedan en Cloud Storage, con su tipo, y la ficha las nombra",
    frontMeta?.contentType === "image/jpeg" &&
      backMeta?.contentType === "image/png" &&
      saved?.idPhotos?.front === `onboardingForms/${formId}/front` &&
      saved?.idPhotos?.back === `onboardingForms/${formId}/back`,
    { frontMeta: frontMeta?.contentType, backMeta: backMeta?.contentType, idPhotos: saved?.idPhotos },
  );

  const again = await send({ link: OPEN, consent: true, form: person({ name: "Rosa Inventada Soto Pérez" }) });
  const replaced = (await formsCol.doc(formId).get()).data();
  check(
    "el mismo RUT por el mismo link reemplaza la ficha sin gastar cupo y conserva las fotos",
    again.status === 200 &&
      again.body?.formId === formId &&
      again.body?.replaced === true &&
      (await usedCount()) === 1 &&
      replaced?.name === "Rosa Inventada Soto Pérez" &&
      replaced?.idPhotos?.front === `onboardingForms/${formId}/front`,
    again.body,
  );
  const fixed = await send({ link: OPEN, consent: true, form: person({ rut: "22.222.222-2" }), formId, editKey: again.body?.editKey });
  check(
    "con la clave se corrige hasta el RUT",
    fixed.status === 200 && fixed.body?.formId === formId && (await formsCol.doc(formId).get()).data()?.rut === "22222222-2" && (await usedCount()) === 1,
    fixed.body,
  );
  const oldKey = await send({ link: OPEN, consent: true, form: person({ rut: "22.222.222-2" }), formId, editKey: first.body?.editKey });
  check("una clave anterior ya no sirve", oldKey.status === 403 && oldKey.body?.error === "badKey", oldKey.body);

  const second = await send({ link: OPEN, consent: true, form: person({ rut: "33.333.333-3", name: "Carla Inventada" }), photos });
  check("otro RUT es otra ficha y gasta otro cupo", second.status === 200 && second.body?.formId !== formId && (await usedCount()) === 2, second.body);
  const full = await send({ link: OPEN, consent: true, form: person({ rut: "44.444.444-4" }), photos });
  check("sin cupos no entra una ficha nueva", full.status === 409 && full.body?.error === "full" && (await usedCount()) === 2, full.body);
  check("y el formulario lo sabe antes de llenar", (await info(OPEN)).body?.full === true);
  const taken = await send({ link: OPEN, consent: true, form: person({ rut: "33.333.333-3" }), formId, editKey: fixed.body?.editKey });
  check("una corrección no puede tomar el RUT de otra ficha del link", taken.status === 409 && taken.body?.error === "rutTaken", taken.body);
  check(
    "la respuesta nunca trae lo que otra persona escribió",
    ![first, again, fixed, second, full, taken].some((r) => /Rosa|Carla|Pasaje|Purranque|11111111|33333333/.test(r.text)),
  );

  await formsCol.doc(formId).update({ status: "applied", workerId: "22222222-2" });
  const resolved = await send({ link: OPEN, consent: true, form: person({ rut: "22.222.222-2" }) });
  check("una ficha que la oficina ya resolvió no se toca", resolved.status === 409 && resolved.body?.error === "resolved", resolved.body);
  const revoked = await send({ link: "verifyLinkRevocado01", consent: true, form: person({ rut: "55.555.555-5" }), photos });
  check("un link revocado no recibe fichas", revoked.status === 410 && revoked.body?.error === "revoked", revoked.body);

  // El tope por IP: el primer valor de `X-Forwarded-For`.
  const flood = [];
  for (let i = 0; i <= ONBOARDING_CLIENT_LIMIT.limit; i++) flood.push((await info(OPEN, { "X-Forwarded-For": "203.0.113.77" })).status);
  check("corta a una IP que pasa su tope", flood.slice(0, -1).every((s) => s === 200) && flood.at(-1) === 429, flood);
}

console.log("");
if (failures) {
  console.log(`${failures} verificación(es) fallaron — no deployar.`);
  process.exit(1);
}
console.log("Todo OK. El backend está listo para deployar.");
process.exit(0);
