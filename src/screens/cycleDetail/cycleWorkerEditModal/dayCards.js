import { DEFAULT_BASE_DAY } from "../../../utils/tratoHE";

// Formatos y clases de las tarjetas de día de la ficha de una persona.

export function effectiveDayPrice(labor, dayCfg) {
  return Number(dayCfg?.price) || Number(labor?.baseDayDefault) || DEFAULT_BASE_DAY;
}

export const inputCls =
  "w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-right text-sm outline-none focus:border-[var(--color-accent)] disabled:opacity-50";

// Borde izquierdo de acento: marca de un vistazo qué días de la lista ya
// tienen algo cargado.
export const cardAccentCls = (hasValue) =>
  `rounded-lg border border-l-4 p-3.5 border-[var(--color-border)] ${
    hasValue ? "border-l-emerald-500/70" : "border-l-transparent"
  }`;
