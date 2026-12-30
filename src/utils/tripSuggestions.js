// Las sugerencias de una vuelta nueva, sacadas de las vueltas que ya tiene la
// misma subfaena: los recorridos (lugar y destino) que se usaron y la tarifa
// con que se le pagó al transportista elegido. El recorrido de una subfaena es
// casi siempre el mismo, así que el formulario llega con el último puesto y
// quien carga la vuelta lo cambia cuando corresponde.

import { millisOf } from "./syncedList";

const NONE = [];

// De la vuelta más nueva a la más vieja: por el día de la vuelta y, dentro del
// mismo día, por el momento en que se creó. Una recién creada en este equipo
// todavía no tiene `createdAt` del servidor y queda al final de su día.
function byRecency(trips) {
  return [...trips].sort((a, b) => {
    const dateA = String(a?.date || "");
    const dateB = String(b?.date || "");
    if (dateA !== dateB) return dateA < dateB ? 1 : -1;
    return millisOf(b?.createdAt) - millisOf(a?.createdAt);
  });
}

const trimmed = (value) => String(value ?? "").trim();

// Los recorridos distintos de las vueltas, del usado más recientemente al más
// antiguo, con el día en que se usó por última vez y cuántas vueltas lo
// repiten. Dos recorridos son el mismo sin distinguir mayúsculas, porque el
// lugar y el destino se guardan como nombre propio y pueden venir escritos de
// cualquier forma. Una vuelta sin lugar ni destino no sugiere nada.
export function routeSuggestions(trips = NONE, { limit = 3 } = {}) {
  const routes = new Map();
  for (const trip of byRecency(trips)) {
    const lugar = trimmed(trip?.lugar);
    const destino = trimmed(trip?.destino);
    if (!lugar && !destino) continue;
    const key = `${lugar.toLowerCase()}→${destino.toLowerCase()}`;
    const seen = routes.get(key);
    if (seen) {
      seen.count += 1;
      continue;
    }
    routes.set(key, { lugar, destino, date: String(trip?.date || ""), count: 1 });
  }
  return [...routes.values()].slice(0, Math.max(0, limit));
}

// La tarifa de la última vuelta del transportista, con el día en que se le
// pagó. Las vueltas en $0 no sugieren: un contratado en $0 es justamente la
// vuelta sin precio que hay que corregir, y las de un propio van en $0 a
// propósito.
export function rateSuggestion(trips = NONE, carrierId) {
  if (!carrierId) return null;
  for (const trip of byRecency(trips)) {
    if (trip?.carrierId !== carrierId) continue;
    const rate = Number(trip?.rate) || 0;
    if (rate <= 0) continue;
    return { rate, date: String(trip?.date || "") };
  }
  return null;
}

// Las sugerencias que muestra el formulario de la vuelta: los recorridos de la
// subfaena y la tarifa del transportista elegido.
export function tripSuggestions(trips = NONE, { carrierId = "", limit = 3 } = {}) {
  return {
    routes: routeSuggestions(trips, { limit }),
    rate: rateSuggestion(trips, carrierId),
  };
}

// Si dos recorridos son el mismo, para marcar cuál de las sugerencias está
// puesta en el formulario.
export function sameRoute(a, b) {
  return (
    trimmed(a?.lugar).toLowerCase() === trimmed(b?.lugar).toLowerCase() &&
    trimmed(a?.destino).toLowerCase() === trimmed(b?.destino).toLowerCase()
  );
}
