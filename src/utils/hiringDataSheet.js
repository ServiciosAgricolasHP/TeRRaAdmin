import { formatRutForDisplay } from "./rutUtils";

// La hoja `Datos` para el generador de contratos: una fila por persona con
// las columnas de la planilla de la secretaria. El generador lee la primera
// fila como encabezados y reemplaza `<COLUMNA>` en la plantilla del contrato,
// así que los nombres van tal cual y los valores, como texto.

export const DATA_COLUMNS = [
  "NOMBRE",
  "RUT",
  "NACIONALIDAD",
  "FECHAINICIO",
  "FECHANAC",
  "ESTADOCIVIL",
  "DIRECCION",
  "COMUNA",
  "EMAILT",
  "FONO",
  "AFP",
  "PREVISION",
  "LABOR",
  "FECHAT",
  "EMPRESA",
  "RUTE",
  "DIRECCIONE",
  "COMUNAE",
  "FECHAE",
  "TIPODETRABAJO",
];

// "2026-03-05" → "05/03/2026". El generador lee las celdas en crudo: una
// fecha de Excel le llegaría como número.
export function slashDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

// Las que no cambian con el sexo aunque terminen en "a".
const INVARIABLE = new Set(["belga", "croata", "vietnamita", "israelita", "maya", "azteca", "inca"]);

// La nacionalidad según el sexo: TeRRa la guarda en femenino ("Chilena") y a
// un hombre se le dice "Chileno"; "Francesa" pasa a "Francés". Las que no
// terminan en "a" ("Estadounidense") quedan igual.
export function nationalityFor(nationality, sex) {
  const text = String(nationality || "").trim();
  if (sex !== "male" || !text) return text;
  return text.replace(/(\p{L}+)$/u, (word) => {
    const lower = word.toLowerCase();
    if (INVARIABLE.has(lower) || !lower.endsWith("a")) return word;
    if (lower.endsWith("esa")) return `${word.slice(0, -3)}és`;
    return `${word.slice(0, -1)}o`;
  });
}

const MARITAL_FORMS = {
  single: ["Soltero", "Soltera", "Soltero(a)"],
  married: ["Casado", "Casada", "Casado(a)"],
  civilUnion: ["Conviviente civil", "Conviviente civil", "Conviviente civil"],
  divorced: ["Divorciado", "Divorciada", "Divorciado(a)"],
  widowed: ["Viudo", "Viuda", "Viudo(a)"],
};

// El estado civil según el sexo: "Soltero" o "Soltera"; sin sexo,
// "Soltero(a)".
export function maritalFor(status, sex) {
  const forms = MARITAL_FORMS[status];
  if (!forms) return "";
  return forms[sex === "male" ? 0 : sex === "female" ? 1 : 2];
}

// La fila de una persona: sus datos de la ficha del trabajador y los de la
// contratación, iguales para todo el grupo.
export function dataRow({ worker, hiring, principal }) {
  const w = worker || {};
  const h = hiring || {};
  const p = principal || {};
  return {
    NOMBRE: String(w.name || ""),
    RUT: formatRutForDisplay(w.rut || w.id),
    NACIONALIDAD: nationalityFor(w.nationality, w.sex),
    FECHAINICIO: slashDate(h.signDate),
    FECHANAC: slashDate(w.birthDate),
    ESTADOCIVIL: maritalFor(w.maritalStatus, w.sex),
    DIRECCION: String(w.address || ""),
    COMUNA: String(w.commune || ""),
    EMAILT: String(w.email || ""),
    FONO: String(w.phone || ""),
    AFP: String(w.pensionFund || ""),
    PREVISION: String(w.healthInsurance || ""),
    LABOR: String(h.jobTitle || ""),
    FECHAT: slashDate(h.endDate),
    EMPRESA: String(p.name || ""),
    RUTE: formatRutForDisplay(p.rut),
    DIRECCIONE: String(p.address || ""),
    COMUNAE: String(p.commune || ""),
    FECHAE: slashDate(h.startDate),
    TIPODETRABAJO: String(h.workType || ""),
  };
}

// Lo que le falta a una persona para su contrato (el correo es opcional).
const WORKER_NEEDS = [
  ["sex", "sexo"],
  ["nationality", "nacionalidad"],
  ["birthDate", "fecha de nacimiento"],
  ["maritalStatus", "estado civil"],
  ["address", "dirección"],
  ["commune", "comuna"],
  ["phone", "teléfono"],
  ["pensionFund", "AFP"],
  ["healthInsurance", "salud"],
];

export function workerGaps(worker) {
  return WORKER_NEEDS.filter(([key]) => !String(worker?.[key] ?? "").trim()).map(([, label]) => label);
}

// Lo que le falta a la contraparte para los contratos.
export function principalGaps(principal) {
  const gaps = [];
  if (!String(principal?.rut || "").trim()) gaps.push("RUT");
  if (!String(principal?.address || "").trim()) gaps.push("dirección");
  if (!String(principal?.commune || "").trim()) gaps.push("comuna");
  return gaps;
}
