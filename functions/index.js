// Cloud Functions de TeRRaAdmin.
//
// El backend se invoca **escribiendo un documento**, no llamando un endpoint.
// `functionJobs/{jobId}` es la cola: la app crea un job, esta función lo toma,
// lo ejecuta y escribe el resultado en el mismo documento. La UI mira el doc
// con un listener y ve el progreso.
//
// Es un trigger de Firestore v2: Eventarc lo invoca con una service account,
// sin el invoker público que la org policy del proyecto prohíbe y que una
// callable necesitaría. Las restricciones de plataforma están en AGENTS.md
// (Despliegue).
//
// Las únicas funciones que se llaman por HTTP son públicas, al final de este
// archivo: `harvestLookup`, la consulta de los visores de la cosecha, y
// `onboardingForm`, la que recibe las fichas de ingreso.
//
// === Autorización ===
//
// La decide la regla de Firestore sobre quién puede crear un doc en
// `functionJobs` (`firestore.rules`, en la raíz del repo, con sus tests). La
// función da por hecho que, si el doc existe, alguien con permiso lo creó; un
// handler que necesita más (createUser) vuelve a comprobarlo.

import { randomBytes } from "node:crypto";
import { onDocumentCreated, onDocumentWritten } from "firebase-functions/v2/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions/v2";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { runCommitmentDigest, TIME_ZONE } from "./commitments.js";
import { publishPortal, unpublishPortal } from "./portal.js";
import { backupDownloadLink, runBackup } from "./backup.js";
import { applyAccessClaim } from "./access.js";
import { applyHarvestWorker, rebuildHarvestWorkers, touchesHarvestData } from "./harvestWorkers.js";
import { applyAttendanceCycle, applyParentName, rebuildAttendanceCycles, touchesAttendanceCycle } from "./attendanceCycles.js";
import { createHarvestLookup, LOOKUP_ORIGINS } from "./harvestLookup.js";
import { createOnboardingForm } from "./onboarding.js";

// La base NO se llama `(default)`: es `hpdatabase`. Un trigger que no la
// declara queda suscrito a una base que no existe y nunca dispara, sin dar
// error.
const DATABASE = "hpdatabase";

// Región us-central1: un trigger de Firestore vive en la ubicación de la base,
// y `hpdatabase` está en `nam5`, el multi-región de Estados Unidos
// (us-central1 + us-central2). Así la función queda pegada a los datos que lee.
const REGION = "us-central1";

initializeApp();
const db = getFirestore(DATABASE);

const FUNCTION_JOBS = "functionJobs";
const USERS = "users";
const LOGS = "logs";
const CYCLES = "cycles";
const FAENAS = "faenas";
const SUBFAENAS = "subfaenas";

// Contraseña de aplicación de la cuenta Gmail que envía los avisos de Cheques
// y pagos (`firebase functions:secrets:set SMTP_PASS`). La cuenta en sí está
// en `commitmentConfig/main.sender`.
const SMTP_PASS = defineSecret("SMTP_PASS");

const ROLES = ["admin", "user", "harvest"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Lo que un job puede traer en `params` y no se guarda: la función lo quita del
// documento al tomar el job, antes de ejecutarlo, aunque después falle.
const SECRET_PARAMS = ["password"];

// Una contraseña asignada por un admin: 6 caracteres como mínimo, el de
// Firebase. Las mismas reglas que `passwordProblem` en src/utils/userAccounts.js.
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 64;

// Error con un código que la app reconoce: va al campo `errorCode` del job.
function functionJobError(code, message) {
  const err = new Error(message);
  err.functionJobCode = code;
  return err;
}

const isAdminRole = (role) => String(role || "").toLowerCase() === "admin";

// Lanza si `uid` no es un admin con acceso.
async function assertAdmin(uid, message = "Solo un admin puede crear cuentas.") {
  const snap = uid ? await db.collection(USERS).doc(uid).get() : null;
  const profile = snap?.exists ? snap.data() : null;
  const isAdmin = profile && profile.disabled !== true && isAdminRole(profile.role);
  if (!isAdmin) throw functionJobError("not-admin", message);
}

// Correo en minúsculas, rol de `ROLES` y alias de hasta 40 caracteres.
function parseNewAccount(params) {
  const email = String(params?.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw functionJobError("invalid-email", "El correo no es válido.");
  const role = String(params?.role || "user");
  if (!ROLES.includes(role)) throw functionJobError("invalid-role", "Rol desconocido: " + role);
  const alias = String(params?.alias || "").trim().slice(0, 40);
  return { email, role, alias };
}

// La contraseña de `params.password`, o lanza si no sirve.
function parsePassword(value) {
  const password = typeof value === "string" ? value : "";
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    throw functionJobError(
      "invalid-password",
      `La contraseña tiene que tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.`,
    );
  }
  if (password !== password.trim()) {
    throw functionJobError("invalid-password", "La contraseña no puede empezar ni terminar con un espacio.");
  }
  return password;
}

const ADMIN_PASSWORD_MESSAGE = "Una cuenta admin elige su contraseña con el correo de restablecimiento.";

// ── Handlers ────────────────────────────────────────────────────────────────
// Cada uno recibe el job y `{ functionJobId }`, y devuelve lo que va al campo `result`.
// Si lanza, el job queda en `error` con el mensaje, y con `errorCode` si el
// error viene de `functionJobError`.

const handlers = {
  // Prueba el camino completo: que la función exista, que haya disparado, que
  // esté en la región correcta y suscrita a la base correcta.
  //
  // `requestedBy` sale del documento: que sea el uid de quien lo creó lo
  // garantiza la regla de Firestore, no esta función.
  async ping(functionJob) {
    return {
      ok: true,
      region: REGION,
      database: DATABASE,
      gen: 2,
      requestedBy: functionJob.requestedBy || null,
      serverTime: new Date().toISOString(),
    };
  },

  // Crea la cuenta en Authentication y su perfil en `users/{uid}` con el mismo
  // UID, y lo registra en `logs`. La contraseña es `params.password`, que
  // asigna un admin para una cuenta que no es admin, o una al azar que no se
  // guarda: la persona elige la suya con el correo de restablecimiento que
  // envía la app. Un correo que ya tiene cuenta recibe acceso solo con
  // `params.useExisting`, y conserva su contraseña.
  async createUser(functionJob, { functionJobId }) {
    await assertAdmin(functionJob.requestedBy);
    const { email, role, alias } = parseNewAccount(functionJob.params);
    const assigned = functionJob.params?.password !== undefined;
    const password = assigned ? parsePassword(functionJob.params.password) : randomBytes(24).toString("base64url");
    if (assigned && isAdminRole(role)) throw functionJobError("admin-account", ADMIN_PASSWORD_MESSAGE);
    const auth = getAuth();

    const existing = await auth.getUserByEmail(email).catch((err) => {
      if (err?.code === "auth/user-not-found") return null;
      throw err;
    });
    if (existing && functionJob.params?.useExisting !== true) {
      throw functionJobError("account-exists", "Ya existe una cuenta con ese correo.");
    }
    const account = existing || (await auth.createUser({ email, password }));
    const passwordAssigned = assigned && !existing;

    const profile = { role, email, ...(alias ? { alias } : {}) };
    try {
      await db.collection(USERS).doc(account.uid).create({
        ...profile,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: functionJob.requestedBy,
      });
    } catch (err) {
      if (!existing) await auth.deleteUser(account.uid).catch(() => {});
      // 6 = ALREADY_EXISTS
      if (err?.code === 6) throw functionJobError("profile-exists", "Esa cuenta ya tiene acceso a TeRRa.");
      throw err;
    }

    await db.collection(LOGS).add({
      uid: functionJob.requestedBy,
      email: functionJob.requestedByEmail || null,
      action: "create",
      entity: "user",
      entityId: account.uid,
      changes: null,
      before: null,
      after: profile,
      meta: {
        jobId: functionJobId,
        ...(existing ? { existingAccount: true } : {}),
        ...(passwordAssigned ? { passwordAssigned: true } : {}),
      },
      timestamp: FieldValue.serverTimestamp(),
    });

    return { uid: account.uid, email, role, existingAccount: !!existing, passwordAssigned };
  },

  // Le asigna `params.password` a la cuenta `params.uid`, que tiene perfil y no
  // es admin, y cierra sus sesiones: en TeRRa y en la app de escaneo dejan de
  // valer cuando vence su token, como mucho en una hora. La auditoría registra
  // el cambio sin la contraseña. La propia cuenta y las de admin la cambian
  // con el correo de restablecimiento.
  async setPassword(functionJob, { functionJobId }) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede asignar contraseñas.");
    const uid = String(functionJob.params?.uid || "");
    if (!uid) throw functionJobError("invalid-params", "Falta la cuenta.");
    const password = parsePassword(functionJob.params?.password);
    if (uid === functionJob.requestedBy) {
      throw functionJobError("own-account", "Tu propia contraseña se cambia con el correo de restablecimiento.");
    }
    const snap = await db.collection(USERS).doc(uid).get();
    if (!snap.exists) throw functionJobError("no-profile", "Esa cuenta no tiene acceso a TeRRa.");
    if (isAdminRole(snap.data().role)) throw functionJobError("admin-account", ADMIN_PASSWORD_MESSAGE);

    const auth = getAuth();
    await auth.updateUser(uid, { password }).catch((err) => {
      if (err?.code === "auth/user-not-found") throw functionJobError("no-account", "La cuenta ya no existe en Authentication.");
      throw err;
    });
    await auth.revokeRefreshTokens(uid);

    await db.collection(LOGS).add({
      uid: functionJob.requestedBy,
      email: functionJob.requestedByEmail || null,
      action: "update",
      entity: "user",
      entityId: uid,
      changes: { password: { from: null, to: "(asignada)" } },
      before: null,
      after: null,
      meta: { jobId: functionJobId },
      timestamp: FieldValue.serverTimestamp(),
    });

    return { uid, email: snap.data().email || null };
  },

  // Envía ahora el correo de avisos de Cheques y pagos, aunque no haya nada
  // que avisar, para probar la entrega. No cuenta como el aviso del día.
  async sendCommitmentDigest(functionJob) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede enviar el correo de prueba.");
    const result = await runCommitmentDigest(db, { password: SMTP_PASS.value(), test: true });
    if (!result.sent) {
      throw functionJobError(result.reason, "Faltan los destinatarios o la cuenta que envía.");
    }
    return result;
  },

  // Publica una nómina en el portal de trabajadores: una ficha por RUT, que el
  // portal lee sin sesión (`./portal.js`). Se suma a las publicadas, o se
  // actualiza si ya estaba.
  async publishPortal(functionJob, { functionJobId }) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede publicar en el portal.");
    const payrollId = String(functionJob.params?.payrollId || "");
    if (!payrollId) throw functionJobError("invalid-params", "Falta la nómina a publicar.");
    return publishPortal(db, {
      payrollId,
      requestedBy: functionJob.requestedBy,
      requestedByEmail: functionJob.requestedByEmail || null,
      functionJobId,
    });
  },

  // Retira una nómina del portal de trabajadores, con sus fichas; las demás
  // publicadas siguen (`./portal.js`).
  async unpublishPortal(functionJob, { functionJobId }) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede retirar una nómina del portal.");
    const payrollId = String(functionJob.params?.payrollId || "");
    if (!payrollId) throw functionJobError("invalid-params", "Falta la nómina a retirar.");
    return unpublishPortal(db, {
      payrollId,
      requestedBy: functionJob.requestedBy,
      requestedByEmail: functionJob.requestedByEmail || null,
      functionJobId,
    });
  },

  // Respalda todas las colecciones menos la auditoría en un JSON en Cloud
  // Storage (`./backup.js`). El avance queda en el campo `progress` del job.
  async backup(functionJob, { functionJobId }) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede generar un respaldo.");
    const ref = db.collection(FUNCTION_JOBS).doc(functionJobId);
    return runBackup(db, getStorage().bucket(), {
      trigger: "manual",
      requestedBy: functionJob.requestedBy,
      requestedByEmail: functionJob.requestedByEmail || null,
      onProgress: (progress) => ref.update({ progress }),
    });
  },

  // Enlace para bajar un respaldo (`params.backupId`), que vence en 15 minutos.
  async backupDownloadUrl(functionJob) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede bajar un respaldo.");
    return backupDownloadLink(getStorage().bucket(), functionJob.params?.backupId);
  },

  // Rehace desde `worker` las fichas esenciales y los padrones de los prefijos
  // QR (`./harvestWorkers.js`) y cuenta en qué diferían. Repara lo que
  // `syncHarvestWorker` no alcanzó a escribir.
  async rebuildHarvestWorkers(functionJob) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede reconstruir los padrones.");
    return rebuildHarvestWorkers(db);
  },

  // Rehace desde `cycles` el árbol que ve la app de asistencia
  // (`./attendanceCycles.js`) y cuenta en qué diferían. Repara lo que
  // `syncAttendanceCycle` no alcanzó a escribir.
  async rebuildAttendanceCycles(functionJob) {
    await assertAdmin(functionJob.requestedBy, "Solo un admin puede reconstruir el árbol de asistencia.");
    return rebuildAttendanceCycles(db);
  },
};

export const runFunctionJob = onDocumentCreated(
  {
    document: FUNCTION_JOBS + "/{jobId}",
    database: DATABASE,
    region: REGION,
    // Memoria y tiempo para el respaldo, el job más largo: lee la base entera.
    // Los demás terminan en segundos.
    memory: "1GiB",
    timeoutSeconds: 540,
    secrets: [SMTP_PASS],
    // Sin reintento automático: un job que falló se vuelve a pedir a mano desde
    // la Consola. Reintentar solo es seguro cuando la operación es idempotente,
    // y eso hay que decidirlo por handler, no de entrada para todos.
    retry: false,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const ref = snap.ref;
    const functionJobId = event.params.jobId;

    // Eventarc entrega **al menos una vez**: el mismo job puede llegar dos
    // veces, así que se reclama en una transacción leyendo el doc vivo. El
    // snapshot del evento siempre viene `pending` (es el doc recién creado).
    // Al reclamarlo se quitan del documento los `SECRET_PARAMS`, que siguen
    // en memoria para el handler.
    const functionJob = await db.runTransaction(async (tx) => {
      const actual = await tx.get(ref);
      const data = actual.data();
      if (!data || data.status !== "pending") return null;
      const secrets = SECRET_PARAMS.filter((key) => data.params?.[key] !== undefined);
      tx.update(ref, {
        status: "running",
        startedAt: FieldValue.serverTimestamp(),
        ...Object.fromEntries(secrets.map((key) => ["params." + key, FieldValue.delete()])),
      });
      return data;
    });

    if (!functionJob) {
      logger.info("job " + functionJobId + " ya fue tomado, se ignora esta entrega");
      return;
    }

    const handler = handlers[functionJob.type];
    if (!handler) {
      await ref.update({
        status: "error",
        error: "Tipo de job desconocido: " + functionJob.type,
        finishedAt: FieldValue.serverTimestamp(),
      });
      return;
    }

    try {
      const result = await handler(functionJob, { functionJobId });
      // Es un `update` y el trigger es `onDocumentCreated`, así que no se
      // vuelve a disparar.
      await ref.update({
        status: "done",
        result,
        finishedAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      if (err?.functionJobCode) logger.warn("job " + functionJobId + " (" + functionJob.type + "): " + err.message);
      else logger.error("job " + functionJobId + " (" + functionJob.type + ") falló", err);
      await ref.update({
        status: "error",
        error: (err && err.message) || String(err),
        ...(err?.functionJobCode ? { errorCode: err.functionJobCode } : {}),
        finishedAt: FieldValue.serverTimestamp(),
      });
    }
  },
);

// La marca de acceso de la cuenta (`./access.js`), que revisan las reglas de
// Storage, al día con su perfil: cada escritura de `users/{uid}` la vuelve a
// calcular desde el documento vivo, así una entrega repetida o fuera de orden
// deja el valor correcto. La app escribe el perfil al abrirse (`lastSeenAt`),
// así que cada cuenta recibe su marca al entrar.
export const syncAccessClaim = onDocumentWritten(
  {
    document: USERS + "/{uid}",
    database: DATABASE,
    region: REGION,
    memory: "256MiB",
    timeoutSeconds: 60,
  },
  async (event) => {
    const result = await applyAccessClaim(db, getAuth(), event.params.uid);
    if (result.changed) logger.info("syncAccessClaim", result);
  },
);

// La ficha esencial y el padrón de los prefijos QR (`./harvestWorkers.js`), al
// día con cada escritura de `worker/{workerId}` que los toca. Va de a una
// (`maxInstances: 1`): liberar QR en bloque escribe muchas fichas del mismo
// prefijo, y en paralelo competirían por su documento. Un fallo se reintenta:
// el cálculo parte de la ficha viva, así que repetirlo deja lo mismo.
export const syncHarvestWorker = onDocumentWritten(
  {
    document: "worker/{workerId}",
    database: DATABASE,
    region: REGION,
    memory: "256MiB",
    timeoutSeconds: 60,
    maxInstances: 1,
    retry: true,
  },
  async (event) => {
    const id = event.params.workerId;
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    if (!touchesHarvestData(id, before, after)) return;
    const result = await applyHarvestWorker(db, id, before);
    logger.info("syncHarvestWorker", { id, ...result });
  },
);

// El árbol de faenas y ciclos que ve la app de asistencia
// (`./attendanceCycles.js`). Un fallo se reintenta: el cálculo parte de los
// documentos vivos, así que repetirlo deja lo mismo.
export const syncAttendanceCycle = onDocumentWritten(
  {
    document: CYCLES + "/{cycleId}",
    database: DATABASE,
    region: REGION,
    memory: "256MiB",
    timeoutSeconds: 60,
    retry: true,
  },
  async (event) => {
    const id = event.params.cycleId;
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    if (!touchesAttendanceCycle(before, after)) return;
    const result = await applyAttendanceCycle(db, id);
    logger.info("syncAttendanceCycle", { id, ...result });
  },
);

// El nombre de la faena y el de la subfaena van copiados dentro de cada
// proyección: renombrarlas los deja viejos. Estos dos triggers los corrigen, y
// solo cuando el nombre cambió.
function renameParent(collection, param) {
  return async (event) => {
    const id = event.params[param];
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    if (String(before?.name ?? "") === String(after?.name ?? "")) return;
    const result = await applyParentName(db, collection, id);
    logger.info("syncAttendanceParent", { collection, id, ...result });
  };
}

const PARENT_TRIGGER = {
  database: DATABASE,
  region: REGION,
  memory: "256MiB",
  timeoutSeconds: 120,
  retry: true,
};

export const syncAttendanceFaena = onDocumentWritten(
  { ...PARENT_TRIGGER, document: FAENAS + "/{faenaId}" },
  renameParent(FAENAS, "faenaId"),
);

export const syncAttendanceSubfaena = onDocumentWritten(
  { ...PARENT_TRIGGER, document: SUBFAENAS + "/{subfaenaId}" },
  renameParent(SUBFAENAS, "subfaenaId"),
);

// La consulta pública de los visores de la cosecha (`./harvestLookup.js`). Va
// como `invoker: "private"`, para que el deploy no intente el binding
// `allUsers` que la org policy prohíbe, y su servicio de Cloud Run tiene
// apagada la revisión de invoker, que la deja abierta (ver
// functions/README.md). Pocas instancias, con varias consultas cada una: así
// sus topes en memoria valen para casi todo el tráfico, y un abuso no
// multiplica el costo.
export const harvestLookup = onRequest(
  {
    region: REGION,
    invoker: "private",
    cors: LOOKUP_ORIGINS,
    cpu: 1,
    memory: "512MiB",
    concurrency: 20,
    maxInstances: 2,
    timeoutSeconds: 30,
  },
  createHarvestLookup(db),
);

// La que recibe las fichas de ingreso del formulario público
// (`./onboarding.js`), abierta igual que `harvestLookup` y para los mismos
// sitios: el formulario se publica en el mismo GitHub Pages. Cada pedido trae
// hasta dos fotos, así que atiende menos a la vez y tiene más tiempo.
export const onboardingForm = onRequest(
  {
    region: REGION,
    invoker: "private",
    cors: LOOKUP_ORIGINS,
    cpu: 1,
    memory: "512MiB",
    concurrency: 10,
    maxInstances: 2,
    timeoutSeconds: 60,
  },
  createOnboardingForm(db, () => getStorage().bucket()),
);

// Aviso diario de los vencimientos de Cheques y pagos (`./commitments.js`).
// Lo dispara Cloud Scheduler con una cuenta de servicio, sin invoker público.
// Si el envío falla se reintenta: el candado del día evita que llegue dos veces.
export const commitmentsDaily = onSchedule(
  {
    schedule: "0 8 * * *",
    timeZone: TIME_ZONE,
    region: REGION,
    memory: "256MiB",
    timeoutSeconds: 120,
    retryCount: 2,
    secrets: [SMTP_PASS],
  },
  async () => {
    const result = await runCommitmentDigest(db, { password: SMTP_PASS.value() });
    logger.info("commitmentsDaily", result);
  },
);

// Respaldo semanal en JSON (`./backup.js`): los domingos a las 3:00 de Chile.
// Se reintenta una vez si falla; cada intento escribe su propio archivo y la
// limpieza deja los últimos 12.
export const weeklyBackup = onSchedule(
  {
    schedule: "0 3 * * 0",
    timeZone: TIME_ZONE,
    region: REGION,
    memory: "1GiB",
    timeoutSeconds: 540,
    retryCount: 1,
  },
  async () => {
    const result = await runBackup(db, getStorage().bucket(), { trigger: "scheduled" });
    logger.info("weeklyBackup", result);
  },
);

// TODO: restaurar una colección desde un respaldo en JSON (`./backup.js`), con
// confirmación escribiendo una palabra: reescribe la colección entera.

// TODO: más jobs para Usuarios (`src/screens/Users.jsx`), con el patrón de
// `createUser`: listar las cuentas de Authentication sin perfil, y desactivar o
// borrar una cuenta. Cada uno con sus chequeos en `functions/verify.mjs`.
