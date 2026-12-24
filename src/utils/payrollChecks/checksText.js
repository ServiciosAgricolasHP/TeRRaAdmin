// La revisión de la nómina como texto, para avisar lo que hay que corregir.
// Va solo lo que falta revisar: las alertas revisadas no se copian.
import { normalizeRut } from "../rutUtils";
import { SEVERITY_ICON, listText, worstSeverity } from "./checkContext";
import { sharedAccountGroups } from "./paymentChecks";

// Una persona y lo encontrado: en la misma línea si es una sola cosa, y debajo
// si son varias. El RUT va sin puntos.
function alertText(a) {
  const who = a.general ? a.name : `${a.name || "(sin nombre)"} (${normalizeRut(a.rut)})`;
  if (a.lines.length === 1) return `• ${who}: ${a.lines[0]}`;
  return [`• ${who}:`, ...a.lines.map((line) => `   - ${line}`)].join("\n");
}

// Una cuenta compartida: su titular y quienes cobran en ella, en una línea.
function accountText({ account, alerts }) {
  const rut = normalizeRut(account.holderRut);
  const holder = account.holderName ? `${account.holderName}${rut ? ` (${rut})` : ""}` : `RUT ${rut}`;
  return `• Cuenta de ${holder}: ${listText(alerts.map((a) => `${a.name || "(sin nombre)"} (${normalizeRut(a.rut)})`))}`;
}

// Una revisión con columnas: una tabla con una fila por hallazgo, con la
// persona y su RUT adelante y las celdas separadas con tabulaciones, para
// pegarla en una planilla.
function tableText(check, alerts) {
  const head = ["Persona", "RUT", ...check.columns.map((c) => c.label)].join("\t");
  const rows = alerts.flatMap((a) => a.rows.map((cells) => [a.name || "(sin nombre)", normalizeRut(a.rut), ...cells].join("\t")));
  return [head, ...rows];
}

// Una revisión: su título, cuántas personas faltan y una línea por persona o,
// en las cuentas compartidas, una por cuenta. Las que se muestran como tabla
// se copian como tabla. Vacío si están todas revisadas.
export function checkGroupText(check, alerts) {
  const open = (alerts || []).filter((a) => !a.review);
  if (!open.length) return "";
  const byAccount = sharedAccountGroups(open);
  const rest = open.filter((a) => !a.account);
  const withRows = check.columns ? rest.filter((a) => a.rows?.length) : [];
  const plain = check.columns ? rest.filter((a) => !a.rows?.length) : rest;
  const lines = [...byAccount.map(accountText), ...(withRows.length ? tableText(check, withRows) : []), ...plain.map(alertText)];
  return [`${SEVERITY_ICON[worstSeverity(open.map((a) => a.severity))]} ${check.title} (${open.length})`, ...lines].join("\n");
}

// Todas las revisiones (`[{ check, alerts }]`, en el orden en que se ven),
// con el nombre de la nómina arriba. Vacío si no falta nada por revisar.
export function checksText(payrollName, groups) {
  const parts = (groups || []).map((g) => checkGroupText(g.check, g.alerts)).filter(Boolean);
  if (!parts.length) return "";
  const title = payrollName ? `Revisión de la nómina ${payrollName}` : "Revisión de la nómina";
  return [title, ...parts].join("\n\n");
}
