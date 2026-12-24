import { ageOn, dmyOf } from "./dates";
import { millisOf } from "./syncedList";
import { unshout } from "./textCase";

// Las contrataciones (`hirings`) y sus links de ficha de ingreso
// (`onboardingLinks`): lo que se escribe al crearlas, los valores con que
// parten, el estado de un link y el mensaje para mandarlo por WhatsApp.

// El formulario público donde el trabajador llena su ficha (repo
// `fichaIngreso_HP`). El link lleva el token en `?link=`.
export const ONBOARDING_FORM_URL = "https://serviciosagricolashp.github.io/fichaIngreso_HP/";

export const HIRING_STATUSES = { open: "Abierta", closed: "Cerrada" };

// El estado de una ficha de ingreso y su color.
export const FORM_STATUSES = {
  pending: { label: "Por revisar", tone: "warning" },
  applied: { label: "Aplicada", tone: "success" },
  rejected: { label: "Rechazada", tone: "danger" },
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// La contratación más nueva, de una contraparte o de cualquiera.
export function latestHiring(hirings, principalId = "") {
  let best = null;
  for (const h of hirings || []) {
    if (principalId && h.principalId !== principalId) continue;
    if (!best || millisOf(h.createdAt) > millisOf(best.createdAt)) best = h;
  }
  return best;
}

// Lo que se copia de la última contratación con la misma contraparte.
const COPIED = ["employerId", "jobTitle", "workType"];

// Una contratación nueva parte de la última: la misma empresa, la misma
// contraparte, la labor y el tipo de trabajo. Las fechas parten hoy.
export function hiringDraft(hirings, today) {
  const last = latestHiring(hirings);
  return {
    employerId: last?.employerId || "",
    principalId: last?.principalId || "",
    signDate: today,
    startDate: today,
    endDate: "",
    jobTitle: last?.jobTitle || "",
    workType: last?.workType || "",
    expectedCount: "",
    notes: "",
  };
}

// Al elegir otra contraparte, la empresa, la labor y el tipo de trabajo pasan
// a ser los de su última contratación, si tiene una.
export function withPrincipal(draft, hirings, principalId) {
  const last = principalId ? latestHiring(hirings, principalId) : null;
  const next = { ...draft, principalId };
  if (!last) return next;
  for (const key of COPIED) if (last[key]) next[key] = last[key];
  return next;
}

// El primer problema de una contratación, o "".
export function hiringError(draft) {
  if (!draft.employerId) return "Elige la empresa que contrata.";
  if (!draft.principalId) return "Elige la contraparte.";
  if (!ISO.test(draft.signDate || "")) return "Falta la fecha de firma.";
  if (!ISO.test(draft.startDate || "")) return "Falta la fecha de entrada.";
  if (draft.endDate && !ISO.test(draft.endDate)) return "La fecha de término no es válida.";
  if (draft.endDate && draft.endDate < draft.startDate) return "La fecha de término es anterior a la de entrada.";
  if (!String(draft.jobTitle || "").trim()) return "Falta la labor.";
  const count = Number(draft.expectedCount);
  if (!Number.isInteger(count) || count < 1) return "Indica cuántas personas se esperan.";
  return "";
}

// Lo que se guarda: los textos sin espacios de más y, si vienen enteros en
// mayúsculas, como oración (`unshout`). La labor y el tipo de trabajo van
// dentro del texto del contrato.
export function hiringPatch(draft) {
  const text = (v) => unshout(String(v || "").trim().replace(/\s+/g, " "));
  return {
    employerId: draft.employerId,
    principalId: draft.principalId,
    signDate: draft.signDate,
    startDate: draft.startDate,
    endDate: draft.endDate || "",
    jobTitle: text(draft.jobTitle),
    workType: text(draft.workType),
    expectedCount: Number(draft.expectedCount),
    notes: text(draft.notes),
  };
}

// ── Links ───────────────────────────────────────────────────────────────────

const TOKEN_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const TOKEN_LENGTH = 24;

const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// El token de un link: 24 caracteres al azar de `[A-Za-z0-9_-]` (144 bits).
// Es el id del documento y va en la dirección.
export function newLinkToken(random = randomBytes) {
  return Array.from(random(TOKEN_LENGTH), (b) => TOKEN_CHARS[b & 63]).join("");
}

export const linkUrl = (token, base = ONBOARDING_FORM_URL) => `${base}?link=${token}`;

// El margen de un link para un RUT mal escrito o alguien de más: el 10% de las
// personas esperadas, al menos 2.
export const linkMargin = (expected) => Math.max(2, Math.ceil((Number(expected) || 0) * 0.1));

export function addDays(iso, days) {
  const [y, m, d] = String(iso).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

// Un link nuevo: los cupos son las personas esperadas más el margen, y vence
// una semana después de la entrada (o de hoy, si la entrada ya pasó).
export function linkDraft(hiring, today) {
  const expected = Math.max(1, Number(hiring?.expectedCount) || 1);
  const from = hiring?.startDate && hiring.startDate > today ? hiring.startDate : today;
  return { supervisorName: "", maxUses: String(expected + linkMargin(expected)), expiresOn: addDays(from, 7) };
}

// El primer problema de un link nuevo o editado, o "". Los cupos no bajan de
// las fichas que ya recibió.
export function linkError(draft, { usedCount = 0, today }) {
  if (String(draft.supervisorName || "").trim().length < 2) return "Escribe a quién se le entrega el link.";
  const max = Number(draft.maxUses);
  if (!Number.isInteger(max) || max < 1) return "Indica cuántos cupos tiene.";
  if (max < usedCount) return `Ya recibió ${usedCount} fichas: los cupos no pueden ser menos.`;
  if (!ISO.test(draft.expiresOn || "")) return "Falta la fecha de vencimiento.";
  if (draft.expiresOn < today) return "La fecha de vencimiento ya pasó.";
  return "";
}

export function linkPatch(draft) {
  return {
    supervisorName: String(draft.supervisorName || "").trim().replace(/\s+/g, " "),
    maxUses: Number(draft.maxUses),
    expiresOn: draft.expiresOn,
  };
}

export const LINK_STATES = {
  active: { label: "Recibe fichas", tone: "success" },
  full: { label: "Sin cupos", tone: "warning" },
  expired: { label: "Vencido", tone: "muted" },
  revoked: { label: "Revocado", tone: "danger" },
  closed: { label: "Contratación cerrada", tone: "muted" },
};

// Si un link recibe fichas, con las mismas reglas que la función
// `onboardingForm`: revocado, contratación cerrada, vencido (después de
// `expiresOn`) o sin cupos.
export function linkState(link, hiring, today) {
  if (link?.revoked) return "revoked";
  if (hiring?.status === "closed") return "closed";
  if (link?.expiresOn && today > link.expiresOn) return "expired";
  if ((Number(link?.usedCount) || 0) >= (Number(link?.maxUses) || 0)) return "full";
  return "active";
}

// El mensaje que el supervisor reenvía a su grupo.
export function linkMessage({ url, employerName, principalName, startDate, expiresOn }) {
  const where = principalName ? ` en ${principalName}` : "";
  return [
    `Ficha de ingreso para trabajar con ${employerName}${where}, desde el ${dmyOf(startDate)}.`,
    "Llénala desde tu teléfono, con tu carnet a mano para sacarle foto por los dos lados:",
    url,
    `El link sirve hasta el ${dmyOf(expiresOn)}.`,
  ].join("\n");
}

// Cuántas fichas hay de cada estado.
export function formCounts(forms) {
  const counts = { pending: 0, applied: 0, rejected: 0 };
  for (const f of forms || []) if (counts[f.status] !== undefined) counts[f.status] += 1;
  return counts;
}

// La mayoría de edad.
export const ADULT_AGE = 18;

// La edad de quien envió una ficha el día `onIso` (la entrada de la
// contratación), con la fecha de nacimiento que corrigió la oficina si la
// hay. null sin fecha de nacimiento.
export const formAgeOn = (form, onIso) => ageOn(form?.corrections?.birthDate || form?.birthDate, onIso);

// Las fichas de quien tiene menos de 18 años el día `onIso`.
export function minorForms(forms, onIso) {
  return (forms || []).filter((f) => {
    const age = formAgeOn(f, onIso);
    return age !== null && age < ADULT_AGE;
  });
}

// El aviso sobre la lista de fichas cuando hay menores de edad.
export function minorsMessage(count, startDate) {
  const who = count === 1 ? "Hay una persona menor de edad" : `Hay ${count} personas menores de edad`;
  return `${who} en la lista: ${count === 1 ? "tiene" : "tienen"} menos de ${ADULT_AGE} años el ${dmyOf(startDate)}, el día de la entrada.`;
}

// Lo que dice la confirmación al eliminar una contratación: lo que se va con
// ella.
export function hiringRemovalMessage(linkCount, formCount) {
  if (!linkCount && !formCount) return "No tiene links ni fichas. Se elimina.";
  const parts = [];
  if (linkCount) parts.push(linkCount === 1 ? "su link" : `sus ${linkCount} links`);
  if (formCount) parts.push(`${formCount === 1 ? "su ficha" : `sus ${formCount} fichas`} de ingreso, con las fotos del carnet`);
  const links = linkCount ? " Los links dejan de funcionar." : "";
  return `Se elimina junto con ${parts.join(" y ")}.${links} No se puede deshacer.`;
}
