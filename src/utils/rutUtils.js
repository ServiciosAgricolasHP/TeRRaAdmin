// Helpers de RUT: aceptan el RUT chileno y el identificador de extranjero (7 a 9 dígitos terminados en -B o -H).

const FOREIGN_SUFFIX = /^[BH]$/;

export function normalizeRut(value) {
  if (!value) return "";
  // El cero inicial de un RUT chileno no cambia la persona: 07.337.750-1 y
  // 7.337.750-1 son el mismo. Se quita solo cuando hay guion, para no tocar
  // entradas sin DV.
  return String(value).replace(/[.\s]/g, "").toUpperCase().replace(/^0+(?=\d+-)/, "");
}

export function isForeignRut(rut) {
  const r = normalizeRut(rut);
  const m = r.match(/^(\d{7,9})-([BH])$/);
  return Boolean(m);
}

function computeChileanDv(numStr) {
  let sum = 0;
  let mul = 2;
  for (let i = numStr.length - 1; i >= 0; i--) {
    sum += Number(numStr[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const rem = 11 - (sum % 11);
  if (rem === 11) return "0";
  if (rem === 10) return "K";
  return String(rem);
}

export function validateRut(value) {
  const r = normalizeRut(value);
  if (!r) return false;

  // Extranjero: 7 a 9 dígitos + -B o -H
  const foreign = r.match(/^(\d{7,9})-([BH])$/);
  if (foreign) return FOREIGN_SUFFIX.test(foreign[2]);

  // Chileno: 1 a 8 dígitos + -DV (0–9 o K)
  const chilean = r.match(/^(\d{1,8})-([0-9K])$/);
  if (!chilean) return false;
  return computeChileanDv(chilean[1]) === chilean[2];
}

export function formatRutForDisplay(value) {
  const r = normalizeRut(value);
  if (!r) return "";
  const m = r.match(/^(\d+)-([0-9KBH])$/);
  if (!m) return r;
  const [, num, dv] = m;
  const withDots = num.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${withDots}-${dv}`;
}

export function cleanRutForStorage(value) {
  return normalizeRut(value);
}
