// Ayudas que comparten las piezas de Pesajes QR: el contador de lecturas, el
// alto de toque, las fechas de la sincronización y el aviso de reconstruir los
// padrones.

// Contador de lecturas que ve el admin junto al título. Permite verificar que
// las listas compartidas salen de la caché ("desde caché" = 0 lecturas).
export const readsLabel = (reads) => (reads === 0 ? "· desde caché" : `· ${reads.toLocaleString("es-CL")} lecturas`);

// Alto mínimo de toque (32px) para los botones dentro de celdas y filas, sin
// agrandar la fuente ni ensanchar la columna.
export const TAP = "min-h-[32px] inline-flex items-center justify-center";

export const todayKey = () => new Date().toLocaleDateString("sv-SE");

export const daysAgoKey = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toLocaleDateString("sv-SE");
};

// Se arma con el constructor local y no con `new Date("2026-04-19")`, que
// parsea como UTC y en Chile devuelve el día anterior. El desborde de mes lo
// resuelve el propio constructor.
const addDaysKey = (key, n) => {
  const [y, m, d] = String(key || "").split("-").map(Number);
  if (!y || !m || !d) return key;
  return new Date(y, m - 1, d + n).toLocaleDateString("sv-SE");
};

// Rango de la próxima sincronización: desde el último día sincronizado,
// incluido, por hasta 14 días, sin pasar de hoy. Ese día entra otra vez porque
// pudo sincronizarse a media jornada; sincronizar escribe la suma del día
// entero, así que repetirlo no duplica nada. Sin sincronizaciones previas, los
// últimos 14 días.
export const nextSyncRange = (lastSync) => {
  const days = lastSync?.days || [];
  const today = todayKey();
  if (days.length === 0) return { from: daysAgoKey(14), to: today };
  const lastDay = [...days].sort().at(-1);
  const from = [lastDay, today].sort()[0];
  const to = [addDaysKey(from, 14), today].sort()[0];
  return { from, to };
};

// El rango sincronizado se muestra en día-mes: el año se sobreentiende y así
// entra en la celda sin romper la tabla.
export const dayMonth = (iso) => {
  const [, m, d] = String(iso || "").split("-");
  return d && m ? `${d}-${m}` : null;
};

export const lastSyncLabel = (lastSync) => {
  const days = (lastSync?.days || []).map(dayMonth).filter(Boolean);
  if (days.length === 0) return null;
  if (days.length === 1) return days[0];
  if (days.length <= 3) return days.join(", ");
  return `${days[0]} al ${days[days.length - 1]} · ${days.length} días`;
};

// El aviso de "Reconstruir padrones" con lo que difería (el resultado del job
// `rebuildHarvestWorkers`, functions/harvestWorkers.js).
export function rebuildSummary(result) {
  const roster = result?.roster || {};
  const cards = result?.cards || {};
  const count = (n) => Number(n).toLocaleString("es-CL");
  const rosterParts = [];
  if (roster.added) rosterParts.push(`${count(roster.added)} agregado(s)`);
  if (roster.removed) rosterParts.push(`${count(roster.removed)} quitado(s)`);
  if (roster.changed) rosterParts.push(`${count(roster.changed)} con otro dueño, nombre o líder`);
  const cardParts = [];
  if (cards.set) cardParts.push(`${count(cards.set)} escrita(s)`);
  if (cards.removed) cardParts.push(`${count(cards.removed)} quitada(s)`);
  const parts = [
    `Padrones: ${rosterParts.length ? rosterParts.join(", ") : "ya estaban al día"}`,
    `Fichas esenciales: ${cardParts.length ? cardParts.join(", ") : "ya estaban al día"}`,
  ];
  if (result?.duplicated?.length) parts.push(`${result.duplicated.length} código(s) en dos fichas: ${result.duplicated.join(", ")}`);
  if (result?.missingPrefixes?.length) parts.push(`sin prefijo configurado: ${result.missingPrefixes.join(", ")}`);
  return parts.join(" · ");
}

// Por qué no terminó el job: su mensaje, o que el servidor no respondió.
export const rebuildFailure = (outcome) =>
  outcome?.status === "timeout" ? "el servidor no respondió a tiempo." : outcome?.error || "el servidor devolvió un error.";
