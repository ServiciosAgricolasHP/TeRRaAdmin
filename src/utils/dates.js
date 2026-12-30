// Fecha de calendario (`YYYY-MM-DD`) en la hora local del navegador.
// `toISOString()` la da en UTC: en Chile, desde las 20 o 21 h ya es el día
// siguiente. Devuelve "" si la fecha no es válida.
export function localIsoDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// "2026-10-05" → "05-10-2026", como se muestran las fechas en Contratos. Lo
// que no es una fecha `YYYY-MM-DD` vuelve tal cual, y sin fecha, "".
export function dmyOf(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(iso || "");
}

// Los años cumplidos el día `onIso`, con las dos fechas `YYYY-MM-DD`. Quien
// nació un 29 de febrero los cumple el 1 de marzo en un año no bisiesto. Sin
// una de las dos fechas, o con el nacimiento después de `onIso`, null.
export function ageOn(birthIso, onIso) {
  const birth = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthIso || ""));
  const on = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(onIso || ""));
  if (!birth || !on) return null;
  const beforeBirthday = `${on[2]}${on[3]}` < `${birth[2]}${birth[3]}`;
  const age = Number(on[1]) - Number(birth[1]) - (beforeBirthday ? 1 : 0);
  return age < 0 ? null : age;
}

// Las celdas de la grilla de un mes `YYYY-MM`, con la semana desde el lunes:
// la fecha de cada día y `null` en los huecos del principio y del final.
export function monthCells(month) {
  const [y, m] = String(month).split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells = Array(offset).fill(null);
  for (let d = 1; d <= last; d++) cells.push(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// "2026-10-05" → "Lun 05/10", como se nombran los días en las listas y las
// tarjetas. Con T00:00:00 el día de la semana se calcula en hora local y no se
// corre un día por UTC.
export function formatDayLabel(iso) {
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return String(iso ?? "");
  const [, month, day] = String(iso).split("-");
  return `${WEEKDAYS_SHORT[dt.getDay()]} ${day}/${month}`;
}
