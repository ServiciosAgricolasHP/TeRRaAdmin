// La ficha de ingreso (`onboardingForm`): recibe lo que llena un trabajador
// desde el link de una contratación, en el formulario público
// (`fichaIngreso_HP`), que no inicia sesión. Contesta:
//
//   GET  ?link=TOKEN   lo que el formulario muestra de la contratación: la
//                      empresa, la contraparte, la labor, el día de entrada y
//                      si el link todavía tiene cupos. Nunca datos de una
//                      persona.
//   POST {…}           guarda una ficha, con las fotos del carnet (abajo).
//
// La ficha queda en `onboardingForms` tal como llegó, y las fotos en Cloud
// Storage (`onboardingForms/{id}/front` y `…/back`). No toca `worker` ni
// `employments`: eso lo hace la oficina desde TeRRa.
//
// Cupos: una ficha nueva gasta uno del link (`usedCount`, hasta `maxUses`).
// Volver a enviar con el mismo RUT por el mismo link reemplaza la ficha
// pendiente sin gastar cupo, y con la clave que devolvió el envío anterior
// (`editKey`) se corrige aunque cambie el RUT. Cada envío devuelve una clave
// nueva y la anterior deja de servir. Una ficha que la oficina ya resolvió no
// se toca.
//
// Como es pública, se cuida sola: un tope de pedidos por IP y otro por
// instancia, el largo de cada campo, el tamaño y el tipo de cada foto, y un
// link que vence, se revoca o se llena. La respuesta nunca trae lo que otra
// persona escribió.
//
// El POST lleva un JSON:
//
//   { link, consent: true, form: {…}, photos: { front, back }, formId?, editKey? }
//
// `form` trae los datos personales con los nombres de `worker` y el banco en
// `form.bank` ({ code, type, number, paymentRut, holderName }), con las mismas
// reglas de la ficha de TeRRa. Las fotos van como data URL (JPEG, PNG o WebP);
// una ficha nueva las necesita las dos, y una corrección puede no traerlas.

import { Buffer } from "node:buffer";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { logger } from "firebase-functions/v2";
import { FieldValue } from "firebase-admin/firestore";
import { TIME_ZONE } from "./commitments.js";
import { createRateLimiter } from "./harvestLookup.js";

export const HIRINGS = "hirings";
export const ONBOARDING_LINKS = "onboardingLinks";
export const ONBOARDING_FORMS = "onboardingForms";
const EMPLOYERS = "employers";
const PRINCIPALS = "principals";

// Por IP, según el primer valor de `X-Forwarded-For`, y por instancia. Un
// grupo que llena la ficha a la vez desde la red móvil del campo puede salir
// por la misma IP de la compañía, así que el tope por IP es holgado: sin un
// link válido no se guarda nada, y con uno no entran más fichas que sus cupos.
export const CLIENT_LIMIT = { limit: 60, windowMs: 60_000 };
export const INSTANCE_LIMIT = { limit: 300, windowMs: 60_000 };

// Cada foto, ya decodificada. El formulario las achica antes de enviarlas: una
// foto del carnet pesa unos cientos de KB.
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;
const BODY_MAX_BYTES = 9 * 1024 * 1024;
export const PHOTO_SIDES = ["front", "back"];

const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
const FORM_ID_RE = /^[A-Za-z0-9]{20}$/;
const EDIT_KEY_RE = /^[A-Za-z0-9_-]{32}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Las mismas listas que la ficha de TeRRa (`src/utils/workerPersonalData.js`
// y `src/utils/banks.js`).
const SEXES = ["male", "female"];
const MARITAL_STATUSES = ["single", "married", "civilUnion", "divorced", "widowed"];
const CASH_BANK_CODE = "EFE";
const DEFAULT_BANK_CODE = "012";
const ACCOUNT_TYPE_RUT = 3;
const ACCOUNT_TYPES = [0, 1, ACCOUNT_TYPE_RUT];
const BANK_CODES = new Set(["012", "001", "037", "016", "504", "027", "028", "055", "507", "051", "009", "039", "053", "031", "014", "730", "875", "672", "732"]);

// El largo máximo de cada texto. Un texto más largo no se recorta: se rechaza.
const MAX = { name: 120, nationality: 60, address: 200, commune: 80, email: 120, phone: 30, pensionFund: 60, healthInsurance: 60, holderName: 120 };

// La fecha de hoy en Chile (`YYYY-MM-DD`).
export const todayInChile = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

// El RUT como lo guarda TeRRa (`normalizeRut` de `src/utils/rutUtils.js`): sin
// puntos ni espacios, en mayúsculas, sin el cero de la izquierda y con guion
// antes del dígito verificador.
export function normalizeRut(value) {
  let rut = String(value ?? "").replace(/[.\s]/g, "").toUpperCase();
  if (rut.length > 1 && !rut.includes("-")) rut = `${rut.slice(0, -1)}-${rut.slice(-1)}`;
  return rut.replace(/^0+(?=\d+-)/, "");
}

function chileanDv(digits) {
  let sum = 0;
  let mul = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const rest = 11 - (sum % 11);
  return rest === 11 ? "0" : rest === 10 ? "K" : String(rest);
}

// Un RUT chileno con su dígito verificador, o el identificador de un
// extranjero (7 a 9 dígitos y -B o -H), como `validateRut` de TeRRa.
export function validRut(rut) {
  if (/^\d{7,9}-[BH]$/.test(rut)) return true;
  const chilean = /^(\d{1,8})-([0-9K])$/.exec(rut);
  return Boolean(chilean) && chileanDv(chilean[1]) === chilean[2];
}

const rutWithoutDv = (rut) => String(rut).split("-")[0];
const cleanAccountNumber = (value) => String(value ?? "").replace(/\D/g, "").replace(/^0+/, "");

// Un texto del formulario: sin caracteres de control ni espacios de más. `null`
// si no es texto o pasa del largo.
const visible = (c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? " " : c);
function textOf(value, max) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = Array.from(value, visible).join("").replace(/\s+/g, " ").trim();
  return text.length > max ? null : text;
}

function validDate(value, today) {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && y >= 1900 && value <= today;
}

// El banco como lo guarda la ficha de TeRRa: `bankDetails` =
// [paymentRut, accountNumber, accountType, bankCode] y `paymentName`, el
// titular cuando la cuenta es de otra persona. En efectivo no hay cuenta; la
// Cuenta RUT es del Banco Estado y su número es el RUT sin dígito.
export function bankOf(raw, rut) {
  if (!raw || typeof raw !== "object") return { error: "bank" };
  const code = textOf(raw.code, 3);
  if (code === CASH_BANK_CODE) return { bankDetails: [rut, rutWithoutDv(rut), ACCOUNT_TYPE_RUT, CASH_BANK_CODE], paymentName: "" };
  const type = Number(raw.type);
  if (!ACCOUNT_TYPES.includes(type) || raw.type === "" || raw.type === null) return { error: "bank.type" };
  const paymentRut = raw.paymentRut ? normalizeRut(textOf(raw.paymentRut, 20) ?? "") : rut;
  if (!validRut(paymentRut)) return { error: "bank.paymentRut" };
  const holderName = textOf(raw.holderName, MAX.holderName);
  if (holderName === null) return { error: "bank.holderName" };
  const paymentName = paymentRut === rut ? "" : holderName;
  if (paymentRut !== rut && !paymentName) return { error: "bank.holderName" };
  if (type === ACCOUNT_TYPE_RUT) return { bankDetails: [paymentRut, rutWithoutDv(paymentRut), type, DEFAULT_BANK_CODE], paymentName };
  if (!BANK_CODES.has(code)) return { error: "bank.code" };
  const number = cleanAccountNumber(textOf(raw.number, 40) ?? "");
  if (!number || number.length > 20) return { error: "bank.number" };
  return { bankDetails: [paymentRut, number, type, code], paymentName };
}

// Los datos de la persona, con los nombres y los valores de `worker`, o el
// campo que está mal.
export function formOf(raw, today = todayInChile()) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "form" };
  const out = {};
  for (const key of ["name", "nationality", "address", "commune", "phone", "pensionFund", "healthInsurance", "email"]) {
    const value = textOf(raw[key], MAX[key]);
    if (value === null) return { error: key };
    out[key] = value;
  }
  for (const key of ["name", "nationality", "address", "commune", "phone", "pensionFund", "healthInsurance"]) {
    if (!out[key]) return { error: key };
  }
  if (out.name.length < 3) return { error: "name" };
  if (out.email && !EMAIL_RE.test(out.email)) return { error: "email" };
  const phoneDigits = out.phone.replace(/\D/g, "");
  if (phoneDigits.length < 8 || phoneDigits.length > 15) return { error: "phone" };

  out.rut = normalizeRut(textOf(raw.rut, 20) ?? "");
  if (!validRut(out.rut)) return { error: "rut" };
  out.sex = SEXES.includes(raw.sex) ? raw.sex : "";
  if (!out.sex) return { error: "sex" };
  out.maritalStatus = MARITAL_STATUSES.includes(raw.maritalStatus) ? raw.maritalStatus : "";
  if (!out.maritalStatus) return { error: "maritalStatus" };
  out.birthDate = typeof raw.birthDate === "string" ? raw.birthDate : "";
  if (!validDate(out.birthDate, today)) return { error: "birthDate" };

  const bank = bankOf(raw.bank, out.rut);
  if (bank.error) return bank;
  out.bankDetails = bank.bankDetails;
  out.paymentName = bank.paymentName;
  return { value: out };
}

// Las primeras letras de cada tipo de imagen que acepta.
function looksLike(contentType, b) {
  if (contentType === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (contentType === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  return b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
}

// Una foto del carnet desde su data URL, o null si no es una imagen que se
// acepta o pasa del tamaño.
export function photoOf(value) {
  if (typeof value !== "string" || value.length > Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 40) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 12 || buffer.length > PHOTO_MAX_BYTES || !looksLike(match[1], buffer)) return null;
  return { contentType: match[1], buffer };
}

// Lo que pide un POST, o el campo que está mal.
export function parseSubmission(body, today = todayInChile()) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "body" };
  const link = typeof body.link === "string" ? body.link : "";
  if (!TOKEN_RE.test(link)) return { error: "link" };
  const formId = body.formId ?? "";
  const editKey = body.editKey ?? "";
  if (formId && (typeof formId !== "string" || !FORM_ID_RE.test(formId) || typeof editKey !== "string" || !EDIT_KEY_RE.test(editKey))) {
    return { error: "editKey" };
  }
  if (body.consent !== true) return { error: "consent" };
  const form = formOf(body.form, today);
  if (form.error) return form;
  const photos = {};
  for (const side of PHOTO_SIDES) {
    const value = body.photos?.[side];
    if (value === undefined || value === null || value === "") continue;
    const photo = photoOf(value);
    if (!photo) return { error: `photos.${side}` };
    photos[side] = photo;
  }
  return { link, formId: formId || null, editKey: formId ? editKey : null, form: form.value, photos };
}

// Por qué un link no recibe fichas, o null si las recibe. Vence al terminar
// `expiresOn`, hora de Chile.
export function linkProblem(link, hiring, today) {
  if (!link) return "notFound";
  if (link.revoked === true) return "revoked";
  if (link.expiresOn && today > link.expiresOn) return "expired";
  if (!hiring || hiring.status !== "open") return "closed";
  return null;
}

export const hashOf = (key) => createHash("sha256").update(String(key)).digest("hex");

export function keyMatches(key, hash) {
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return false;
  return timingSafeEqual(Buffer.from(hashOf(key), "hex"), Buffer.from(hash, "hex"));
}

const clientOf = (req) => String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || req.ip || "?";
const statusOf = (problem) => (problem === "notFound" ? 404 : 410);

function send(res, status, body) {
  res.set("Cache-Control", "no-store");
  res.status(status).json(body);
}

// El manejador de la función, con sus topes. `bucketOf` da el bucket de las
// fotos recién al guardarlas: al cargar el módulo para el deploy todavía no hay
// bucket configurado.
export function createOnboardingForm(db, bucketOf) {
  const perClient = createRateLimiter(CLIENT_LIMIT);
  const perInstance = createRateLimiter(INSTANCE_LIMIT);
  const links = db.collection(ONBOARDING_LINKS);
  const forms = db.collection(ONBOARDING_FORMS);

  async function nameOf(collection, id) {
    if (!id) return "";
    const snap = await db.collection(collection).doc(String(id)).get();
    return snap.exists ? String(snap.data()?.name || "") : "";
  }

  async function infoOf(token) {
    const linkSnap = await links.doc(token).get();
    const link = linkSnap.exists ? linkSnap.data() : null;
    const hiringSnap = link?.hiringId ? await db.collection(HIRINGS).doc(String(link.hiringId)).get() : null;
    const hiring = hiringSnap?.exists ? hiringSnap.data() : null;
    const problem = linkProblem(link, hiring, todayInChile());
    if (problem) return { status: statusOf(problem), body: { error: problem } };
    const [employer, principal] = await Promise.all([nameOf(EMPLOYERS, hiring.employerId), nameOf(PRINCIPALS, hiring.principalId)]);
    return {
      status: 200,
      body: {
        employer,
        principal,
        jobTitle: String(hiring.jobTitle || ""),
        workType: String(hiring.workType || ""),
        startDate: String(hiring.startDate || ""),
        expiresOn: String(link.expiresOn || ""),
        full: (Number(link.usedCount) || 0) >= (Number(link.maxUses) || 0),
      },
    };
  }

  // Decide en una transacción qué ficha escribe (nueva, la del mismo RUT o la
  // de la clave) y la escribe, junto con el cupo que gasta.
  async function save(sub, today) {
    const linkRef = links.doc(sub.link);
    return db.runTransaction(async (tx) => {
      const linkSnap = await tx.get(linkRef);
      const link = linkSnap.exists ? linkSnap.data() : null;
      const hiringSnap = link?.hiringId ? await tx.get(db.collection(HIRINGS).doc(String(link.hiringId))) : null;
      const problem = linkProblem(link, hiringSnap?.exists ? hiringSnap.data() : null, today);
      if (problem) return { status: statusOf(problem), body: { error: problem } };

      const sameRut = await tx.get(forms.where("linkId", "==", sub.link).where("rut", "==", sub.form.rut).limit(2));
      let target = null;
      if (sub.formId) {
        const snap = await tx.get(forms.doc(sub.formId));
        if (!snap.exists || snap.data()?.linkId !== sub.link || !keyMatches(sub.editKey, snap.data()?.editKeyHash)) {
          return { status: 403, body: { error: "badKey" } };
        }
        if (sameRut.docs.some((d) => d.id !== snap.id)) return { status: 409, body: { error: "rutTaken" } };
        target = snap;
      } else if (!sameRut.empty) {
        target = sameRut.docs[0];
      }
      if (target && target.data()?.status !== "pending") return { status: 409, body: { error: "resolved" } };
      if (!target && (Number(link.usedCount) || 0) >= (Number(link.maxUses) || 0)) return { status: 409, body: { error: "full" } };
      if (!target && PHOTO_SIDES.some((side) => !sub.photos[side])) return { status: 400, body: { error: "invalid", field: "photos" } };

      const editKey = randomBytes(24).toString("base64url");
      const now = FieldValue.serverTimestamp();
      const data = { ...sub.form, linkId: sub.link, hiringId: String(link.hiringId), consentAt: now, editKeyHash: hashOf(editKey), updatedAt: now };
      if (target) {
        tx.update(target.ref, data);
        return { ref: target.ref, editKey, replaced: true };
      }
      const ref = forms.doc();
      tx.create(ref, { ...data, idPhotos: {}, status: "pending", submittedAt: now });
      tx.update(linkRef, { usedCount: FieldValue.increment(1), updatedAt: now });
      return { ref, editKey, replaced: false };
    });
  }

  async function savePhotos(ref, photos) {
    const paths = {};
    for (const side of PHOTO_SIDES) {
      const photo = photos[side];
      if (!photo) continue;
      const path = `${ONBOARDING_FORMS}/${ref.id}/${side}`;
      await bucketOf().file(path).save(photo.buffer, { contentType: photo.contentType, resumable: false });
      paths[`idPhotos.${side}`] = path;
    }
    if (Object.keys(paths).length) await ref.update(paths);
  }

  async function submit(req) {
    if (Number(req.headers?.["content-length"]) > BODY_MAX_BYTES) return { status: 413, body: { error: "tooLarge" } };
    const today = todayInChile();
    const sub = parseSubmission(req.body, today);
    if (sub.error) return { status: 400, body: { error: "invalid", field: sub.error } };
    const saved = await save(sub, today);
    if (!saved.ref) return saved;
    const body = { formId: saved.ref.id, editKey: saved.editKey, replaced: saved.replaced };
    try {
      await savePhotos(saved.ref, sub.photos);
    } catch (err) {
      logger.error("onboardingForm photos", { formId: saved.ref.id, message: err?.message });
      return { status: 500, body: { error: "photosFailed", ...body } };
    }
    logger.info("onboardingForm", { formId: saved.ref.id, replaced: saved.replaced });
    return { status: 200, body };
  }

  return async (req, res) => {
    if (req.method !== "GET" && req.method !== "POST") return send(res, 405, { error: "methodNotAllowed" });
    if (!perClient(clientOf(req)) || !perInstance("all")) return send(res, 429, { error: "tooManyRequests" });
    try {
      if (req.method === "GET") {
        const token = typeof req.query?.link === "string" ? req.query.link : "";
        if (!TOKEN_RE.test(token)) return send(res, 400, { error: "invalid", field: "link" });
        const info = await infoOf(token);
        return send(res, info.status, info.body);
      }
      const result = await submit(req);
      return send(res, result.status, result.body);
    } catch (err) {
      logger.error("onboardingForm", { method: req.method, message: err?.message });
      return send(res, 500, { error: "internal" });
    }
  };
}
