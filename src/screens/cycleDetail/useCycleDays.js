import { useState } from "react";
import { cyclesService, workdaysService } from "../../services";
import { tripsService } from "../../services/transportsService";
import { attempt } from "../../utils/attempt";
import { withDays } from "../../utils/cycleDays";
import { greeting, GREETING_SLOTS } from "../../utils/greetings";
import { errorText } from "../../utils/errorText";

// Días del ciclo: agregarlos desde el calendario, quitar uno que no tenga
// jornadas ni vueltas de transporte, y reponer los que quedaron fuera de la
// lista con jornadas adentro.
export function useCycleDays({ cycleWrite, days, id, setCycle, showToast, toast, user }) {
  const [addDayOpen, setAddDayOpen] = useState(false);
  const [selectedDays, setSelectedDays] = useState(() => new Set());
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const [confirmRemoveDay, setConfirmRemoveDay] = useState(null); // fecha (string) o null

  // Guarda los días del ciclo: `apply` recibe los que tiene el ciclo en el
  // servidor y devuelve los que quedan. El cambio se aplica sobre esos y no
  // sobre la lista que esta pestaña tiene cargada, porque con el ciclo abierto
  // en dos equipos escribir la lista entera borra los días que agregó el otro,
  // y sus jornadas quedan fuera de la grilla. Si la escritura falla muestra un
  // toast de error y devuelve `null`; si guarda, los días guardados, y el
  // llamador decide si avisa.
  const persistDays = async (apply) => {
    const { value, error } = await attempt(async () => {
      const fresh = await cyclesService.getById(id);
      const nextDays = apply(fresh?.days || []);
      await cycleWrite({ days: nextDays });
      setCycle((c) => ({ ...c, days: nextDays }));
      return nextDays;
    });
    if (error) {
      toast.error("No se pudo guardar el cambio de días: " + errorText(error));
      return null;
    }
    return value;
  };

  // ============================================================
  // Días
  // ============================================================

  const addSelectedDays = async () => {
    const toAdd = [...selectedDays].filter((d) => !days.includes(d));
    if (toAdd.length === 0) { setAddDayOpen(false); return; }
    const saved = await persistDays((current) => withDays(current, toAdd));
    setSelectedDays(new Set());
    setAddDayOpen(false);
    if (saved) showToast(`${toAdd.length} día${toAdd.length === 1 ? "" : "s"} agregado${toAdd.length === 1 ? "" : "s"}`);
  };

  const toggleSelectedDay = (date) => {
    setSelectedDays((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  // Un día se quita solo si no le queda nada: ni jornadas ni vueltas de
  // transporte. Las vueltas no se borran con el día, y quedarían colgando de
  // una fecha que el ciclo ya no muestra. El aviso dice todo lo que lo impide
  // de una vez, con el saludo del usuario al final.
  const removeDay = async (date) => {
    const [wds, cycleTrips] = await Promise.all([
      workdaysService.list({ wheres: [["cycleId", "==", id], ["date", "==", date]], take: 1 }),
      tripsService.listByCycle(id),
    ]);
    const trips = cycleTrips.filter((t) => t.date === date);
    const reasons = [];
    if (wds.length) {
      reasons.push("• Tiene producción registrada en alguna labor: bórrala primero desde la grilla.");
    }
    if (trips.length) {
      reasons.push(
        `• Tiene ${trips.length} vuelta${trips.length === 1 ? "" : "s"} de transporte: ` +
        `elimína${trips.length === 1 ? "la" : "las"} primero desde 🚐 Transportes.`,
      );
    }
    if (reasons.length) {
      const greetingText = greeting(user, GREETING_SLOTS.removeDayBlocked);
      toast.warning(
        [`No se puede quitar ${date}:`, ...reasons].join("\n") + (greetingText ? `\n\n${greetingText}` : ""),
      );
      return;
    }
    setConfirmRemoveDay(date);
  };
  const doRemoveDay = async (date) => {
    const saved = await persistDays((current) => current.filter((d) => d !== date));
    if (saved) showToast(`Día ${date} quitado`);
  };

  // Devuelve al ciclo los días que tienen jornadas y quedaron fuera de su
  // lista (ver `OrphanDaysNotice`), así su producción vuelve a la grilla.
  const restoreDays = async (dates) => {
    if (!dates?.length) return;
    setRestoreBusy(true);
    const saved = await persistDays((current) => withDays(current, dates));
    setRestoreBusy(false);
    if (saved) showToast(dates.length === 1 ? `Día ${dates[0]} repuesto` : `${dates.length} días repuestos`);
  };
  return {
    addDayOpen,
    addSelectedDays,
    confirmRemoveDay,
    doRemoveDay,
    removeDay,
    restoreBusy,
    restoreDays,
    selectedDays,
    setAddDayOpen,
    setConfirmRemoveDay,
    setSelectedDays,
    setViewMonth,
    toggleSelectedDay,
    viewMonth,
  };
}
