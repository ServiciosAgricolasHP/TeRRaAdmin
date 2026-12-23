import { collection, doc, increment, serverTimestamp } from "firebase/firestore";
import { writeBatch } from "./readMeter";
import { auth, db } from "../firebase";
import { commitInChunks } from "./batchWrites";
import { removeListItem } from "./cache";
import { createAdditiveService, createService } from "./firestoreBase";
import { createSyncedList } from "./syncedList";
import { logAction } from "./logger";
import { signerName } from "./signer";
import { deleteFile } from "./storageFiles";
import { listEmployments } from "./employmentsService";
import { listWorkers, syncWorkers } from "./workersService";
import { ONBOARDING_FORM_URL, newLinkToken } from "../utils/hirings";
import { attempt } from "../utils/attempt";
import { workerByRutResolver } from "../utils/workerRut";

// Las contrataciones (`hirings`), sus links de ficha de ingreso
// (`onboardingLinks`) y las fichas que llegan por ellos (`onboardingForms`,
// que escribe la función `onboardingForm`). Ver "Fichas de ingreso" en
// docs/screens/workers.md.

export const HIRINGS = "hirings";
export const ONBOARDING_LINKS = "onboardingLinks";
export const ONBOARDING_FORMS = "onboardingForms";

export const hiringsService = createAdditiveService("hiring", HIRINGS);
export const onboardingLinksService = createService("onboardingLink", ONBOARDING_LINKS);
export const onboardingFormsService = createService("onboardingForm", ONBOARDING_FORMS);

// La dirección del formulario. Con los emuladores apunta al formulario local
// (`VITE_ONBOARDING_FORM_URL`), que habla con la función del emulador.
export const onboardingFormUrl = import.meta.env.VITE_ONBOARDING_FORM_URL || ONBOARDING_FORM_URL;

// Las contrataciones son pocas y las escribe solo TeRRa: una lista
// sincronizada, con conteo y carga completa semanal (ver "Listas
// sincronizadas" en AGENTS.md).
const hiringsList = createSyncedList(hiringsService, { fullEveryDays: 7, checkCount: true, syncKey: "hirings.sync" });

// `fresh` pone al día sin esperar el minuto.
export const listHirings = (opts) => hiringsList.list(opts);

export const createHiring = (data) => hiringsService.create({ ...data, status: "open" }, { additive: true });
export const updateHiring = (id, data) => hiringsService.update(id, data, { additive: true });

// Los links y las fichas los escribe también la función (el cupo usado, cada
// ficha que llega), así que se leen al abrir la contratación, sin copia.
export const listHiringLinks = (hiringId) => onboardingLinksService.list({ wheres: [["hiringId", "==", hiringId]] });
export const listHiringForms = (hiringId) => onboardingFormsService.list({ wheres: [["hiringId", "==", hiringId]] });

// Las rutas en Storage de las fotos del carnet de unas fichas.
const photoPathsOf = (forms) => forms.flatMap((f) => Object.values(f.idPhotos || {}).filter(Boolean));

const PHOTOS_AT_ONCE = 8;

// Las fotos se borran antes que sus fichas: si algo falla a medias, eliminar
// de nuevo termina el trabajo, porque una foto que ya no está no es error.
async function removePhotos(paths) {
  for (let i = 0; i < paths.length; i += PHOTOS_AT_ONCE) await Promise.all(paths.slice(i, i + PHOTOS_AT_ONCE).map((p) => deleteFile(p)));
}

// Elimina una contratación con sus links y sus fichas, y las fotos del carnet.
// Una con fichas aplicadas no se elimina: se cierra. Lee los links y las fichas
// al día, así entra lo que llegó después de abrirla, y borra la contratación al
// final. Deja un solo registro de auditoría, con lo que se fue con ella.
export async function removeHiring(hiring) {
  const [links, forms] = await Promise.all([listHiringLinks(hiring.id), listHiringForms(hiring.id)]);
  if (forms.some((f) => f.status === "applied")) throw new Error("Tiene fichas aplicadas: se puede cerrar, no eliminar.");
  const photos = photoPathsOf(forms);
  await removePhotos(photos);
  await commitInChunks([
    ...forms.map((f) => (batch) => batch.delete(doc(db, ONBOARDING_FORMS, f.id))),
    ...links.map((l) => (batch) => batch.delete(doc(db, ONBOARDING_LINKS, l.id))),
    (batch) => batch.delete(doc(db, HIRINGS, hiring.id)),
  ]);
  removeListItem(HIRINGS, hiring.id);
  await logAction({
    action: "delete",
    entity: "hiring",
    entityId: hiring.id,
    before: hiring,
    meta: { linkIds: links.map((l) => l.id), formIds: forms.map((f) => f.id), photos: photos.length },
  });
  return { links: links.length, forms: forms.length };
}

// Elimina un link que nunca recibió fichas. Uno que ya recibió se revoca, porque
// cada ficha nombra su link.
export async function removeOnboardingLink(id) {
  const link = await onboardingLinksService.getById(id);
  if (Number(link?.usedCount) > 0) throw new Error("Este link ya recibió fichas: se puede revocar, no eliminar.");
  await onboardingLinksService.remove(id);
}

// Elimina una ficha de ingreso con sus fotos, en cualquier estado: la de una
// aplicada no toca al trabajador ni a su contrato. Su cupo vuelve al link, que
// cuenta las fichas que tiene (`usedCount`). El registro de auditoría guarda de
// quién era y en qué estado estaba, sin sus datos.
export async function removeOnboardingForm(form, link) {
  await removePhotos(photoPathsOf([form]));
  const batch = writeBatch(db);
  batch.delete(doc(db, ONBOARDING_FORMS, form.id));
  if (link && Number(link.usedCount) > 0) {
    batch.update(doc(db, ONBOARDING_LINKS, link.id), { usedCount: increment(-1), updatedAt: serverTimestamp(), updatedBy: auth.currentUser?.uid || null });
  }
  await batch.commit();
  await logAction({
    action: "delete",
    entity: "onboardingForm",
    entityId: form.id,
    meta: { hiringId: form.hiringId, linkId: form.linkId || null, status: form.status, name: form.name, workerRut: form.rut },
  });
}

// Las fichas por revisar de todas las contrataciones, para los avisos de la
// pestaña. Cuesta una lectura por ficha pendiente.
export const listPendingForms = () => onboardingFormsService.list({ wheres: [["status", "==", "pending"]] });

// Un link nuevo, con su token al azar como id.
export function createOnboardingLink({ hiringId, supervisorName, maxUses, expiresOn }) {
  return onboardingLinksService.create({ hiringId, supervisorName, maxUses, expiresOn, usedCount: 0, revoked: false }, { id: newLinkToken() });
}

export const updateOnboardingLink = (id, data) => onboardingLinksService.update(id, data);

const resolved = () => ({ resolvedBy: auth.currentUser?.uid || null, resolvedByName: signerName(), resolvedAt: serverTimestamp() });

export const rejectOnboardingForm = (id, reason) =>
  onboardingFormsService.update(id, { status: "rejected", rejectReason: String(reason || "").trim(), ...resolved() });

export const reopenOnboardingForm = (id) =>
  onboardingFormsService.update(id, { status: "pending", rejectReason: "", resolvedBy: null, resolvedByName: null, resolvedAt: null });

// Los trabajadores y los contratos al día, justo antes de aplicar fichas:
// quién ya tiene ficha (por cualquiera de sus RUT, y la ficha que queda si se
// unió a otra) y con qué se puede cruzar un contrato nuevo.
export async function freshApplyContext() {
  const [workers, employments] = await Promise.all([listWorkers({ fresh: true }), listEmployments({ fresh: true })]);
  return { workers, employments, workerOf: workerByRutResolver(workers) };
}

// Fichas por lote: cada una escribe hasta tres documentos.
const FORMS_PER_BATCH = 100;

// Aplica fichas de ingreso con lo que arma `applyItem` (`utils/onboardingApply.js`):
// por cada una, en el mismo lote, el trabajador nuevo o los campos elegidos
// del que existe, el contrato si corresponde y la ficha como aplicada, con las
// correcciones de la oficina si las hubo (`corrections`). Quien
// llama revisa antes que un trabajador nuevo no exista (`findWorkerByRut`):
// el lote lo escribiría encima. Deja un solo registro de auditoría y pone al
// día las listas de trabajadores y contratos.
export async function applyOnboardingForms(items, { onProgress } = {}) {
  const uid = auth.currentUser?.uid || null;
  const by = resolved();
  const stamp = () => ({ updatedAt: serverTimestamp(), updatedBy: uid });
  const created = () => ({ createdAt: serverTimestamp(), createdBy: uid, ...stamp() });
  const done = [];
  for (let i = 0; i < items.length; i += FORMS_PER_BATCH) {
    const batch = writeBatch(db);
    const slice = items.slice(i, i + FORMS_PER_BATCH);
    for (const it of slice) {
      if (it.newWorker) batch.set(doc(db, "worker", it.workerId), { ...it.newWorker, ...created() });
      else if (it.patch && Object.keys(it.patch).length) batch.update(doc(db, "worker", it.workerId), { ...it.patch, ...stamp() });
      const employmentId = it.employment ? doc(collection(db, "employments")).id : null;
      if (employmentId) batch.set(doc(db, "employments", employmentId), { ...it.employment, ...created() });
      const corrections = it.corrections ? { corrections: it.corrections } : {};
      batch.update(doc(db, ONBOARDING_FORMS, it.formId), {
        status: "applied",
        workerId: it.workerId,
        employmentId,
        ...corrections,
        ...by,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      done.push({ formId: it.formId, workerId: it.workerId, employmentId, created: !!it.newWorker, corrected: !!it.corrections });
    }
    await batch.commit();
    onProgress?.(Math.min(i + slice.length, items.length), items.length);
  }
  // Si no se puede, las listas traen lo escrito la próxima vez que se pidan.
  await attempt(() => Promise.all([syncWorkers({ fresh: true }), listEmployments({ fresh: true })]));
  await logAction({
    action: "onboardingApply",
    entity: "onboardingForm",
    entityId: done.length === 1 ? done[0].formId : null,
    meta: {
      count: done.length,
      created: done.filter((d) => d.created).length,
      formIds: done.map((d) => d.formId),
      correctedFormIds: done.filter((d) => d.corrected).map((d) => d.formId),
      workerIds: done.map((d) => d.workerId),
      employmentIds: done.map((d) => d.employmentId).filter(Boolean),
    },
  });
  return done;
}
