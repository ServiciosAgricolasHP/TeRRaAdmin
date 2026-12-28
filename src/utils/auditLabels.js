// Resuelve el `entity` + `entityId` de un log de auditoría (ver
// services/logger.js) a un texto legible ("Juan Pérez", "Ciclo Poda Lote 3")
// en vez del id crudo del doc. Lo usa Audit.jsx.
//
// Orden de búsqueda (gana la primera que encuentra algo):
//   1. El snapshot completo del log (before/after de create/delete), sin lectura.
//   2. En un update, el valor nuevo (`to`) si el diff tocó el campo de nombre.
//   3. Una lectura en vivo del doc actual (`service.getById`), cacheada en
//      memoria. Da el nombre actual, que puede no ser el que tenía al momento
//      del log.
//
// Una entidad borrada y sin snapshot no tiene nombre: quien llama muestra el id.

import {
  usersService,
  workersService,
  cyclesService,
  subjobsService,
  jobsService,
  costCentersService,
  laborGroupsService,
  companiesService,
} from "../services";
import { payrollsService } from "../services/payrollsService";
import { carrierPayrollsService } from "../services/carrierPayrollsService";
import { advancesService, normalizeAdvanceType } from "../services/advancesService";
import { carriersService } from "../services/carriersService";
import { tripsService, paymentsService, fortnightsService } from "../services/transportsService";
import { fmtCurrency } from "./format";

// Fecha corta para los labels de vueltas/resúmenes ("2026-08-12" → "12-ago").
const MONTHS_ABBR = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const shortDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}-${MONTHS_ABBR[Number(m[2]) - 1] || m[2]}` : null;
};

// Campos candidatos genéricos, en orden de preferencia, para entidades sin
// entrada explícita en ENTITY_META o cuyo labelOf no encontró nada.
const GENERIC_LABEL_FIELDS = ["name", "label", "razonSocial", "alias", "detail", "title"];

export const ENTITY_META = {
  worker: { labelEs: "Trabajador", service: workersService, searchFields: ["name", "rut"], labelOf: (d) => (d?.name ? `${d.name}${d.rut ? " · " + d.rut : ""}` : d?.rut), searchable: true },
  cycle: { labelEs: "Ciclo", service: cyclesService, searchFields: ["label"], labelOf: (d) => d?.label, searchable: true },
  faena: { labelEs: "Faena", service: jobsService, searchFields: ["name"], labelOf: (d) => d?.name, searchable: true },
  subfaena: { labelEs: "Subfaena", service: subjobsService, searchFields: ["name"], labelOf: (d) => d?.name, searchable: true },
  // `listDetailOf`: lo que acompaña al nombre en la lista del buscador.
  payroll: {
    labelEs: "Nómina",
    service: payrollsService,
    searchFields: ["name"],
    labelOf: (d) => d?.name,
    listDetailOf: (d) => `${d.status === "paid" ? "pagada" : "pendiente"} · ${fmtCurrency(d.total || 0)}`,
    searchable: true,
  },
  // Un usuario de la app: su historial es lo que hizo (los logs con su `uid`)
  // más los cambios a su perfil.
  user: {
    labelEs: "Usuario",
    service: usersService,
    searchFields: ["alias", "email"],
    labelOf: (d) => d?.alias || d?.email,
    listDetailOf: (d) => [d.alias ? d.email : "", d.role === "admin" ? "admin" : "", d.disabled ? "suspendido" : ""].filter(Boolean).join(" · "),
    searchable: true,
  },
  carrier: { labelEs: "Transportista", service: carriersService, searchFields: ["alias", "name"], labelOf: (d) => d?.alias || d?.name, searchable: true },
  // Las escribe la app de asistencia, que no tiene servicio en TeRRa: el
  // nombre sale del snapshot del log, y si no, se muestra el id.
  attendanceSheet: { labelEs: "Planilla de asistencia", labelOf: (d) => (d?.date ? `${d.date}${d.faenaName ? " · " + d.faenaName : ""}` : null) },
  workerRequest: { labelEs: "Solicitud de alta", labelOf: (d) => d?.name },
  company: { labelEs: "Empresa", service: companiesService, searchFields: ["alias", "razonSocial", "rut"], labelOf: (d) => d?.alias || d?.razonSocial, searchable: true },
  costCenter: { labelEs: "Centro de costo", service: costCentersService, searchFields: ["label"], labelOf: (d) => (d?.emoji ? `${d.emoji} ${d.label}` : d?.label), searchable: true },
  laborGroup: { labelEs: "Grupo de labor", service: laborGroupsService, searchFields: ["name"], labelOf: (d) => d?.name, searchable: true },
  advance: {
    labelEs: "Anticipo / bono",
    service: advancesService,
    searchFields: ["workerName", "workerRut"],
    labelOf: (d) => {
      if (!d) return null;
      const tipo = normalizeAdvanceType(d.type) === "bono" ? "Bono" : "Anticipo";
      const monto = Number(d.amount) || 0;
      const quien = d.workerName || d.workerRut || "";
      return `${tipo} ${monto.toLocaleString("es-CL")}${quien ? " · " + quien : ""}`;
    },
    searchable: true,
  },

  // Las entidades de aquí abajo no son `searchable`: no aparecen en el
  // buscador por registro porque no tienen un campo de nombre confiable.
  // El entityId de un workday codifica `cycleId__laborId__rut__date[__ck]`
  // (ver utils/cosechaCombos.js → workdayDocId); `idLabel` lo muestra como
  // "rut · fecha".
  workday: {
    labelEs: "Jornada",
    idLabel: (id) => {
      const parts = String(id || "").split("__");
      if (parts.length < 4) return null;
      const [, , rut, date] = parts;
      return `${rut} · ${date}`;
    },
  },
  // Transporte: el `entityId` es el id de la vuelta o del resumen, no del
  // transportista; el carrier viaja en `meta.carrierId` (ver
  // transportsService.js → carrierMeta) y lo usa Audit.jsx. Aquí solo se arma
  // el label. No son `searchable`: sus services no exponen `list()`.
  transport: {
    labelEs: "Vuelta",
    service: tripsService,
    labelOf: (d) => {
      if (!d) return null;
      const head = [shortDate(d.date), d.vehicleAlias].filter(Boolean).join(" · ");
      return [head, d.destino].filter(Boolean).join(" → ") || null;
    },
  },
  transportPayment: {
    labelEs: "Resumen de pago",
    service: paymentsService,
    labelOf: (d) => {
      if (!d) return null;
      const period = [shortDate(d.periodFrom), shortDate(d.periodTo)].filter(Boolean).join(" → ");
      const count = (d.tripIds || []).length;
      return [period || null, count ? `${count} vuelta${count === 1 ? "" : "s"}` : null]
        .filter(Boolean)
        .join(" · ") || null;
    },
  },
  transportPayroll: { labelEs: "Quincena de transporte", service: fortnightsService, labelOf: (d) => d?.name },
  // Una nómina de transporte toca a varios transportistas, así que su log no
  // lleva `meta.carrierId`: lo que le pasó a uno queda en los logs de sus
  // resúmenes, que son los que la nómina abona y marca pagados.
  carrierPayroll: { labelEs: "Nómina de transporte", service: carrierPayrollsService, labelOf: (d) => d?.name },
  informalExpense: { labelEs: "Gasto informal", labelOf: (d) => d?.detail },
  informalInvoice: { labelEs: "Factura informal", labelOf: (d) => [d?.clientName, d?.detail].filter(Boolean).join(" · ") || null },
  contactCard: { labelEs: "Ficha de contacto" },
  phoneContact: { labelEs: "Contacto de la agenda", labelOf: (d) => d?.name },
  employment: { labelEs: "Contrato u honorarios", labelOf: (d) => d?.workerName },
  employer: { labelEs: "Empleador", labelOf: (d) => d?.name },
  feeList: { labelEs: "Lista de honorarios", labelOf: (d) => (d?.employerName ? `${d.employerName} ${d.from} → ${d.to}` : null) },
  contributionList: { labelEs: "Lista de imposiciones", labelOf: (d) => (d?.employerName ? `${d.employerName} ${d.month}` : null) },
  employmentConfig: { labelEs: "Config. de honorarios" },
  dteDocument: { labelEs: "Documento SII" },
  catalog: { labelEs: "Catálogo", labelOf: (_d, id) => id },
  priceBookEntry: { labelEs: "Libro de precios" },
  priceBookConfig: { labelEs: "Config. libro de precios" },
  qrPrefix: { labelEs: "Prefijo QR", labelOf: (_d, id) => id },
  indicator: { labelEs: "Indicador", labelOf: (_d, id) => id },
  interestLink: { labelEs: "Link de interés", labelOf: (d) => d?.title || d?.name },
  harvestWeight: { labelEs: "Pesaje cosecha" },
  payrollSnapshot: { labelEs: "JSON de nómina" },
  payrollConfig: { labelEs: "Config. de nómina" },
  groupLeader: { labelEs: "Líder de grupo", labelOf: (d) => d?.name },
};

export function entityLabelEs(entity) {
  return ENTITY_META[entity]?.labelEs || entity || "?";
}

export const searchableEntityTypes = () =>
  Object.entries(ENTITY_META)
    .filter(([, m]) => m.searchable)
    .map(([key, m]) => ({ value: key, label: m.labelEs }));

// Intenta sacar un label de un objeto completo (snapshot de create/delete, o
// el doc actual traído en vivo).
export function snapshotLabel(entity, obj, id) {
  if (!obj) return null;
  const meta = ENTITY_META[entity];
  if (meta?.labelOf) {
    try {
      const l = meta.labelOf(obj, id);
      if (l) return l;
    } catch {
      /* noop */
    }
  }
  for (const f of GENERIC_LABEL_FIELDS) {
    if (obj[f]) return obj[f];
  }
  return null;
}

// Saca un label del diff de un update: si el diff tocó un campo de nombre,
// devuelve su valor nuevo.
export function diffLabelHint(entity, changes) {
  if (!changes) return null;
  const meta = ENTITY_META[entity];
  const fields = meta?.searchFields || GENERIC_LABEL_FIELDS;
  for (const f of fields) {
    if (changes[f]?.to) return changes[f].to;
  }
  return null;
}

const _cache = new Map(); // `${entity}:${id}` -> label | null
const _inflight = new Map();

export const labelKey = (entity, entityId) => `${entity}:${entityId}`;

// El label de un log sin leer nada: el del documento creado o eliminado, el
// nombre nuevo si la edición lo cambió, o el que ya se buscó antes.
// `undefined` si hace falta leer el registro para saberlo.
export function knownEntityLabel(log) {
  const label = snapshotLabel(log.entity, log.after || log.before) || diffLabelHint(log.entity, log.changes);
  if (label) return label;
  const key = labelKey(log.entity, log.entityId);
  return _cache.has(key) ? _cache.get(key) : undefined;
}

// Los registros de `logs` cuyo nombre solo se sabe leyéndolos: uno por
// registro y solo de las entidades con servicio.
export function missingLabelKeys(logs) {
  const missing = new Map();
  for (const log of logs) {
    if (!log.entityId || !ENTITY_META[log.entity]?.service) continue;
    const key = labelKey(log.entity, log.entityId);
    if (!missing.has(key) && knownEntityLabel(log) === undefined) {
      missing.set(key, { key, entity: log.entity, entityId: log.entityId });
    }
  }
  return [...missing.values()];
}

// Lee el doc en vivo y cachea el label. Devuelve null si la entidad no tiene
// service registrado, si el doc ya no existe o si la lectura falla.
export async function resolveEntityLabel(entity, entityId) {
  if (!entityId) return null;
  const meta = ENTITY_META[entity];
  if (!meta?.service) return null;
  const key = labelKey(entity, entityId);
  if (_cache.has(key)) return _cache.get(key);
  if (_inflight.has(key)) return _inflight.get(key);
  const p = meta.service
    .getById(entityId)
    .then((doc) => {
      const label = doc ? snapshotLabel(entity, doc, entityId) : null;
      _cache.set(key, label);
      return label;
    })
    .catch(() => {
      _cache.set(key, null);
      return null;
    })
    .finally(() => _inflight.delete(key));
  _inflight.set(key, p);
  return p;
}
