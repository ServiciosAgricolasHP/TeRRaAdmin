// Buscar transportistas por texto: por su alias o su nombre, por el alias de
// alguno de sus vehículos o por el titular de su cuenta. Cada palabra escrita
// tiene que aparecer, en cualquier orden y sin importar tildes ni mayúsculas.
//
// Lo escrito vale también como parte de una patente o del RUT del titular: ahí
// no cuentan los puntos, los espacios ni el guion, porque cada quien los copia
// como los tiene anotados.
import { matchesSearchQuery } from "./textSearch";

const NONE = [];

const compact = (s) => String(s || "").replace(/[.\s-]/g, "").toUpperCase();

// Si lo escrito puede ser parte de una patente o de un RUT: al menos tres
// letras o dígitos, sin nada más.
const codeNeedle = (query) => {
  const c = compact(query);
  return /^[0-9A-Z]{3,}$/.test(c) ? c : "";
};

// Si un transportista calza con lo escrito. Sin nada escrito, calzan todos.
export function carrierMatchesSearch(carrier, query) {
  if (!String(query || "").trim()) return true;
  const vehicles = carrier?.vehicles || NONE;
  const text = [carrier?.alias, carrier?.name, carrier?.bank?.holderName, ...vehicles.map((v) => v?.alias)]
    .filter(Boolean)
    .join(" ");
  if (matchesSearchQuery(text, query)) return true;
  const needle = codeNeedle(query);
  if (!needle) return false;
  if (compact(carrier?.bank?.holderRut).includes(needle)) return true;
  return vehicles.some((v) => compact(v?.plate).includes(needle));
}

// Los que calzan. Sin nada escrito devuelve la misma lista, sin copiarla.
export function filterCarriers(carriers = NONE, query) {
  if (!String(query || "").trim()) return carriers;
  return carriers.filter((c) => carrierMatchesSearch(c, query));
}
