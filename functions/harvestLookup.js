// Consulta pública de la cosecha (`harvestLookup`): lo que muestran los
// visores sin sesión (cosechasAgrofrutos), sin abrirles la base. Contesta un
// GET con uno de estos parámetros:
//
//   rut=12345678-9    una persona por su RUT (el id de su ficha o su campo
//                     `rut`), con sus pesajes
//   qr=HP-12          la persona que tiene ese código, con sus pesajes
//   leaders=1         los nombres de los líderes de grupo habilitados
//   leader=CHILENOS   el grupo de un líder habilitado: quién está hoy con él
//                     y quién estuvo
//
// Los pesajes aceptan además `from` y `to` (YYYY-MM-DD), que usan el índice
// compuesto `rut + dateKey`. La respuesta nunca trae datos de pago, correo ni
// quién pesó. El RUT va completo solo cuando se buscó por RUT; por QR y en un
// grupo va parcial (`12.345.***-K`), porque los códigos son correlativos y se
// pueden recorrer.
//
// Como es pública, se cuida sola: un tope de consultas por IP, otro por
// instancia para lo que llega a la base, cada respuesta guardada un minuto en
// memoria y un máximo de pesajes por consulta.

import { logger } from "firebase-functions/v2";
import { HARVEST_WORKERS } from "./harvestWorkers.js";

const HARVEST_WEIGHTS = "harvestWeights";
const QR_PREFIXES = "qrPrefixes";
const GROUP_LEADERS = "groupLeader";
const CATALOGS = "catalogs";

// Lo que ve el visor de un pesaje: el día, la faena, los kilos, la calidad y
// el envase (con la numeración del escáner) y si ya se pagó. `voidedAt` se lee
// solo para saltar los pesajes eliminados en la app de escaneo.
const WEIGHT_FIELDS = ["dateKey", "prefix", "amount", "weightProcess", "weightType", "paid"];
const READ_FIELDS = [...WEIGHT_FIELDS, "voidedAt"];
export const MAX_WEIGHTS = 10_000;
const MAX_GROUP = 3_000;

const META_TTL_MS = 10 * 60_000;
const RESPONSE_TTL_MS = 60_000;
// Por IP, según el primer valor de `X-Forwarded-For`: quien se inventa ese
// encabezado salta este tope, pero no el de la instancia.
export const CLIENT_LIMIT = { limit: 60, windowMs: 60_000 };
// Las consultas que llegan a la base en cada instancia; lo que sale de la
// memoria no cuenta.
export const INSTANCE_LIMIT = { limit: 120, windowMs: 60_000 };

// Los sitios que la llaman desde el navegador: el visor en GitHub Pages y el
// servidor local de desarrollo.
export const LOOKUP_ORIGINS = ["https://serviciosagricolashp.github.io", /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

const CODE_RE = /^[A-Z]{1,5}-\d{1,10}$/;
const RUT_RE = /^\d{1,9}-[0-9KBH]$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LEADER_LENGTH = 80;

// Express entrega un parámetro repetido como lista y uno con corchetes como
// objeto: vale el primero, y solo si es texto.
const first = (value) => (Array.isArray(value) ? value[0] : value);
const textOf = (value) => (typeof value === "string" ? value.trim() : "");

// El RUT como lo guarda TeRRa: sin puntos ni espacios, en mayúsculas y con
// guion antes del dígito verificador. "" si no tiene forma de RUT. No revisa
// el dígito: las fichas de extranjeros terminan en B o H.
export function normalizeRut(value) {
  let rut = String(value ?? "").replace(/[.\s]/g, "").toUpperCase();
  if (rut && !rut.includes("-")) rut = `${rut.slice(0, -1)}-${rut.slice(-1)}`;
  return RUT_RE.test(rut) ? rut : "";
}

// El RUT sin los tres últimos dígitos antes del verificador:
// `12345678-K` → `12.345.***-K`.
export function maskRut(rut) {
  const match = /^(\d+)-([0-9A-Z])$/.exec(String(rut ?? ""));
  if (!match) return "***";
  const digits = `${match[1].slice(0, -3)}***`;
  return `${digits.replace(/(?!^)(?=(.{3})+$)/g, ".")}-${match[2]}`;
}

function rangeOf(fromValue, toValue) {
  const from = textOf(first(fromValue));
  const to = textOf(first(toValue));
  if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to)) || (from && to && from > to)) return null;
  return { from, to };
}

// Lo que pide una consulta, o null si no se entiende.
export function parseLookup(query = {}) {
  if (query.rut !== undefined || query.qr !== undefined) {
    const range = rangeOf(query.from, query.to);
    if (!range) return null;
    if (query.rut !== undefined) {
      const rut = normalizeRut(textOf(first(query.rut)));
      return rut ? { kind: "rut", rut, ...range } : null;
    }
    const code = textOf(first(query.qr)).toUpperCase();
    return CODE_RE.test(code) ? { kind: "qr", code, ...range } : null;
  }
  if (query.leader !== undefined) {
    const leader = textOf(first(query.leader)).toUpperCase();
    return leader && leader.length <= MAX_LEADER_LENGTH ? { kind: "group", leader } : null;
  }
  if (query.leaders !== undefined) return { kind: "leaders" };
  return null;
}

// Un pesaje con solo lo que ve el visor.
const codeOf = (value) => (typeof value === "number" || typeof value === "string" ? value : null);
export const weightOf = (data) => ({
  dateKey: textOf(data?.dateKey),
  prefix: textOf(data?.prefix),
  amount: Number(data?.amount) || 0,
  weightProcess: codeOf(data?.weightProcess),
  weightType: codeOf(data?.weightType),
  paid: data?.paid === true,
});

// El nombre de un líder, en mayúsculas: `name` o, en los documentos viejos,
// `nombre` o el id.
const leaderNameOf = (id, data) => String(data?.name || data?.nombre || id || "").trim().toUpperCase();

const titleOf = (text) => text.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

// Cómo puede venir escrito un líder en el `groupLeader` de una ficha: su
// nombre, su `nombre` o su id, tal cual, en mayúsculas, en minúsculas o como
// título.
function spellingsOf(id, data) {
  const out = new Set();
  for (const value of [data?.name, data?.nombre, id]) {
    const text = textOf(value);
    if (!text) continue;
    for (const spelling of [text, text.toUpperCase(), text.toLowerCase(), titleOf(text)]) out.add(spelling);
  }
  return out;
}

// Un mapa de códigos del prefijo (`qualityMap`, `containerMap`), solo con
// valores simples.
function plainMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter(([, v]) => typeof v === "number" || typeof v === "string");
  return entries.length ? Object.fromEntries(entries) : undefined;
}

// Lo que necesita el visor de un prefijo para nombrar la faena y traducir los
// códigos de sus pesajes. Nunca el padrón.
function prefixOf(id, data) {
  const out = { label: textOf(data?.label) || id };
  const qualityMap = plainMap(data?.qualityMap);
  const containerMap = plainMap(data?.containerMap);
  if (qualityMap) out.qualityMap = qualityMap;
  if (containerMap) out.containerMap = containerMap;
  return out;
}

function entriesOf(snap) {
  const entries = snap.exists ? snap.data()?.entries : null;
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((e) => e && e.value !== undefined && e.value !== null)
    .map((e) => ({ value: Number(e.value), label: String(e.label ?? e.value) }));
}

// Cuántas consultas deja pasar cada clave por ventana de tiempo. Con
// `maxKeys` claves vivas a la vez, una nueva no pasa hasta que alguna vence.
export function createRateLimiter({ limit, windowMs, maxKeys = 5_000 }) {
  const windows = new Map();
  return (key, now = Date.now()) => {
    let window = windows.get(key);
    if (!window || now - window.start >= windowMs) {
      if (!window && windows.size >= maxKeys) {
        for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k);
        if (windows.size >= maxKeys) return false;
      }
      window = { start: now, count: 0 };
      windows.set(key, window);
    }
    window.count += 1;
    return window.count <= limit;
  };
}

// Respuestas guardadas `ttlMs`, como mucho `maxEntries` (sale la más vieja).
export function createTtlCache({ ttlMs, maxEntries = 500 }) {
  const entries = new Map();
  return {
    get(key, now = Date.now()) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (now - entry.at >= ttlMs) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value, now = Date.now()) {
      entries.delete(key);
      entries.set(key, { at: now, value });
      while (entries.size > maxEntries) entries.delete(entries.keys().next().value);
    },
  };
}

// Un valor que se lee de la base y se reusa `ttlMs`; las llamadas que llegan
// mientras se lee esperan esa misma lectura, y una lectura fallida se reintenta
// en la siguiente.
function reused(ttlMs, load) {
  let value;
  let at = 0;
  let pending = null;
  return () => {
    if (value !== undefined && Date.now() - at < ttlMs) return Promise.resolve(value);
    if (!pending) {
      pending = load()
        .then((loaded) => {
          value = loaded;
          at = Date.now();
          return loaded;
        })
        .finally(() => {
          pending = null;
        });
    }
    return pending;
  };
}

const clientOf = (req) => textOf(String(req.headers?.["x-forwarded-for"] || "").split(",")[0]) || req.ip || "?";

function send(res, status, body) {
  res.set("Cache-Control", status === 200 || status === 404 ? "private, max-age=60" : "no-store");
  res.status(status).json(body);
}

// El manejador de la función, con su memoria y sus topes.
export function createHarvestLookup(db) {
  const perClient = createRateLimiter(CLIENT_LIMIT);
  const perInstance = createRateLimiter(INSTANCE_LIMIT);
  const responses = createTtlCache({ ttlMs: RESPONSE_TTL_MS });

  const loadMeta = reused(META_TTL_MS, async () => {
    const [prefixesSnap, qualities, containers] = await Promise.all([
      db.collection(QR_PREFIXES).select("label", "qualityMap", "containerMap").get(),
      db.collection(CATALOGS).doc("qualities").get(),
      db.collection(CATALOGS).doc("containers").get(),
    ]);
    const prefixes = {};
    for (const doc of prefixesSnap.docs) prefixes[doc.id] = prefixOf(doc.id, doc.data());
    return { prefixes, catalogs: { qualities: entriesOf(qualities), containers: entriesOf(containers) } };
  });

  // Cada líder habilitado, por su nombre, con cómo puede venir escrito.
  const loadLeaders = reused(META_TTL_MS, async () => {
    const snap = await db.collection(GROUP_LEADERS).where("habilitado", "==", true).get();
    const leaders = new Map();
    for (const doc of snap.docs) {
      const name = leaderNameOf(doc.id, doc.data());
      if (!name) continue;
      if (!leaders.has(name)) leaders.set(name, new Set());
      for (const spelling of spellingsOf(doc.id, doc.data())) leaders.get(name).add(spelling);
    }
    return leaders;
  });

  const cardOf = (doc) => ({ id: doc.id, ...doc.data() });

  async function findCard(lookup) {
    const cards = db.collection(HARVEST_WORKERS);
    if (lookup.kind === "qr") {
      const snap = await cards.where("idQr", "array-contains", lookup.code).limit(1).get();
      return snap.empty ? null : cardOf(snap.docs[0]);
    }
    const byId = await cards.doc(lookup.rut).get();
    if (byId.exists) return cardOf(byId);
    const snap = await cards.where("rut", "==", lookup.rut).limit(1).get();
    return snap.empty ? null : cardOf(snap.docs[0]);
  }

  // Los pesajes se guardan con el RUT que leyó el escáner: el id de la ficha
  // o su RUT legal, si cambió (de una cédula provisoria al definitivo).
  async function weightsOf(ruts, { from, to }) {
    let query = db.collection(HARVEST_WEIGHTS);
    query = ruts.length > 1 ? query.where("rut", "in", ruts) : query.where("rut", "==", ruts[0]);
    if (from) query = query.where("dateKey", ">=", from);
    if (to) query = query.where("dateKey", "<=", to);
    const snap = await query.select(...READ_FIELDS).limit(MAX_WEIGHTS + 1).get();
    const weights = snap.docs
      .slice(0, MAX_WEIGHTS)
      .filter((doc) => !doc.data()?.voidedAt)
      .map((doc) => weightOf(doc.data()))
      .filter((w) => w.dateKey);
    return { weights, truncated: snap.size > MAX_WEIGHTS };
  }

  async function personOf(lookup) {
    const card = await findCard(lookup);
    if (!card) return null;
    const ruts = [...new Set([card.id, textOf(card.rut), lookup.rut].filter(Boolean))];
    const [{ weights, truncated }, meta] = await Promise.all([weightsOf(ruts, lookup), loadMeta()]);
    const prefixes = {};
    for (const w of weights) if (w.prefix && meta.prefixes[w.prefix]) prefixes[w.prefix] = meta.prefixes[w.prefix];
    return {
      worker: {
        name: textOf(card.name),
        rut: lookup.kind === "rut" ? lookup.rut : maskRut(textOf(card.rut) || card.id),
        idQr: Array.isArray(card.idQr) ? card.idQr.map(String) : [],
      },
      weights,
      truncated,
      prefixes,
      catalogs: meta.catalogs,
    };
  }

  async function groupOf(leader) {
    const spellings = (await loadLeaders()).get(leader);
    if (!spellings) return null;
    const list = [...spellings].slice(0, 30);
    const current = new Set(list.map((s) => s.toUpperCase()));
    const snap = await db
      .collection(HARVEST_WORKERS)
      .where("groupLeader", "array-contains-any", list)
      .select("name", "rut", "groupLeader")
      .limit(MAX_GROUP)
      .get();
    const workers = snap.docs.map((doc) => {
      const data = doc.data();
      const head = Array.isArray(data.groupLeader) ? String(data.groupLeader[0] ?? "") : "";
      return {
        name: textOf(data.name),
        rut: maskRut(textOf(data.rut) || doc.id),
        status: current.has(head.trim().toUpperCase()) ? "active" : "past",
      };
    });
    workers.sort((a, b) => a.name.localeCompare(b.name, "es"));
    return { leader, workers };
  }

  async function answer(lookup) {
    if (lookup.kind === "leaders") {
      const names = [...(await loadLeaders()).keys()].sort((a, b) => a.localeCompare(b, "es"));
      return { leaders: names };
    }
    if (lookup.kind === "group") return groupOf(lookup.leader);
    return personOf(lookup);
  }

  return async (req, res) => {
    if (req.method !== "GET") return send(res, 405, { error: "methodNotAllowed" });
    if (!perClient(clientOf(req))) return send(res, 429, { error: "tooManyRequests" });
    const lookup = parseLookup(req.query);
    if (!lookup) return send(res, 400, { error: "badRequest" });

    const key = JSON.stringify(lookup);
    const saved = responses.get(key);
    if (saved) return send(res, saved.status, saved.body);
    if (!perInstance("all")) return send(res, 429, { error: "tooManyRequests" });

    try {
      const body = await answer(lookup);
      const result = body ? { status: 200, body } : { status: 404, body: { error: "notFound" } };
      responses.set(key, result);
      return send(res, result.status, result.body);
    } catch (err) {
      logger.error("harvestLookup", { kind: lookup.kind, message: err?.message });
      return send(res, 500, { error: "internal" });
    }
  };
}
