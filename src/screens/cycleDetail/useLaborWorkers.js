import { useState } from "react";
import { workdayDocId, workdayMapKey } from "../../utils/cosechaCombos";
import { SINGLE_COMBO } from "./rows";
import { workdaysService } from "../../services";
import { createTempWorker } from "../../services/workersService";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";

// Trabajadores de la labor activa: agregar a alguien, sueldo mensual con su
// asistencia, quitar a una persona y asignarle el RUT a un temporal.
export function useLaborWorkers({ activeLabor, addWorkerToList, allWorkers, cycle, cycleWrite, id, isOvertimeDayLabor, readOnly, setCycle, setWorkdaysByLabor, showToast, toast, wdWrite, workdaysByLabor, workerIdFor, workers }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  // La ficha del temporal al que se le está asignando el RUT. Con valor, abre
  // la unión de fichas: esa ficha se une a la del trabajador real.
  const [assignTemp, setAssignTemp] = useState(null);

  const [removeWorker, setRemoveWorker] = useState(null);
  // Aviso al marcar como mensual a alguien con días con monto (ver toggleMonthly).
  const [monthlyConfirm, setMonthlyConfirm] = useState(null);
  const [monthlyBusy, setMonthlyBusy] = useState(false);
  const [removeBusy, setRemoveBusy] = useState(false);

  const persistLabor = async (next) => {
    try {
      const nextLabors = cycle.labors.map((l) => (l.id === next.id ? next : l));
      await cycleWrite({ labors: nextLabors });
      setCycle((c) => ({ ...c, labors: nextLabors }));
      return true;
    } catch (err) {
      toast.error("No se pudo guardar el cambio: " + errorText(err));
      return false;
    }
  };

  // ============================================================
  // Trabajadores
  // ============================================================

  const pickWorker = async (worker) => {
    const pickedId = worker.id || worker.rut;
    // La ficha elegida entra a la lista de la pantalla: la recién creada
    // todavía no está en la copia del navegador, y sin ella la grilla no
    // encuentra su líder ni su nombre.
    if (worker.doc) addWorkerToList(worker.doc);
    if (workers.find((w) => (w.id || w.rut) === pickedId)) { setPickerOpen(false); return; }
    const entry = { id: pickedId, rut: worker.rut, name: worker.name };
    // Un temporal lleva la marca también en la entrada de la labor: es lo que
    // la grilla mira para mostrar su fila sin RUT.
    if (worker.isTemp) entry.isTemp = true;
    const ok = await persistLabor({ ...activeLabor, workers: [...workers, entry] });
    setPickerOpen(false);
    if (ok) showToast(`${worker.name || "Trabajador"} agregado`);
  };

  // Toggle de sueldo mensual de un trabajador en la labor activa (`monthly:
  // true` en su entrada de labor.workers). Solo donde `allowsMonthly`: las
  // celdas del día pasan a casilla de asistencia y el workday se guarda con
  // amount 0, así no suma a la transferencia de la nómina.
  //
  // Al marcarlo, si ya tiene días con monto en la labor, pregunta antes
  // (`monthlyConfirm`): la grilla mostraría ✓ en esos días, pero sus montos se
  // seguirían pagando. Los días que ya están en una nómina no se tocan.
  const setMonthlyFlag = async (rut, monthly) => {
    const nextWorkers = workers.map((w) => (w.rut === rut ? { ...w, monthly } : w));
    await persistLabor({ ...activeLabor, workers: nextWorkers });
  };

  const toggleMonthly = async (rut) => {
    if (readOnly || !activeLabor) return;
    const worker = workers.find((w) => w.rut === rut);
    if (!worker) return;
    if (worker.monthly) {
      await setMonthlyFlag(rut, false);
      return;
    }
    const lab = workdaysByLabor[activeLabor.id] || {};
    const withAmount = Object.entries(lab).filter(
      ([, wd]) => wd?.workerRut === rut && Number(wd.amount) !== 0,
    );
    if (withAmount.length === 0) {
      await setMonthlyFlag(rut, true);
      return;
    }
    const free = withAmount.filter(([, wd]) => !wd.payrollId);
    setMonthlyConfirm({
      rut,
      name: worker.name || rut,
      free,
      freeTotal: free.reduce((s, [, wd]) => s + (Number(wd.amount) || 0), 0),
      inPayroll: withAmount.length - free.length,
    });
  };

  // Marca al trabajador como mensual. Con `convert`, deja en asistencia de $0
  // los días con monto que todavía no están en una nómina.
  const confirmMonthly = async (convert) => {
    const req = monthlyConfirm;
    if (!req || !activeLabor) return;
    setMonthlyBusy(true);
    const { error: err } = await attempt(async () => {
      if (convert) {
        const patch = { amount: 0, attendanceOnly: true };
        if (isOvertimeDayLabor) {
          Object.assign(patch, { qty: 0, overtimeHours: 0, extras: 0, hasManejo: false, hasSupervision: false });
        }
        for (const [, wd] of req.free) {
          const docId = wd.id || workdayDocId(id, activeLabor.id, req.rut, wd.date, SINGLE_COMBO);
          await wdWrite.upsert(docId, patch);
        }
        setWorkdaysByLabor((prev) => {
          const lab = { ...(prev[activeLabor.id] || {}) };
          for (const [mapKey] of req.free) {
            if (lab[mapKey]) lab[mapKey] = { ...lab[mapKey], ...patch };
          }
          return { ...prev, [activeLabor.id]: lab };
        });
      }
      await setMonthlyFlag(req.rut, true);
      setMonthlyConfirm(null);
    });
    if (err) toast.error("No se pudo marcar como mensual: " + errorText(err));
    setMonthlyBusy(false);
  };

  // Crea o borra el workday en $0 (`attendanceOnly`) de un trabajador mensual:
  // la casilla "presente sin pago" de la celda del día. Como es un workday más,
  // cuenta en las métricas y en las jornadas. El llamador pasa
  // `currentlyPresent` desde la fila, sin depender del wdMap del closure.
  const toggleAttendance = async (rut, date, currentlyPresent) => {
    if (readOnly || !activeLabor) return;
    const mapKey = workdayMapKey(rut, date, SINGLE_COMBO);
    const docId = workdayDocId(id, activeLabor.id, rut, date, SINGLE_COMBO);
    if (currentlyPresent) {
      await wdWrite.remove(docId);
      setWorkdaysByLabor((prev) => {
        const lab = { ...(prev[activeLabor.id] || {}) };
        delete lab[mapKey];
        return { ...prev, [activeLabor.id]: lab };
      });
    } else {
      const workerId = workerIdFor(activeLabor.id, rut);
      await wdWrite.upsert(docId, {
        cycleId: id, laborId: activeLabor.id, workerRut: rut, date,
        amount: 0, attendanceOnly: true, workerId,
      });
      setWorkdaysByLabor((prev) => {
        const lab = { ...(prev[activeLabor.id] || {}) };
        lab[mapKey] = { cycleId: id, laborId: activeLabor.id, workerRut: rut, date, amount: 0, attendanceOnly: true, workerId };
        return { ...prev, [activeLabor.id]: lab };
      });
    }
  };

  const askRemoveWorker = (rut) => {
    const w = workers.find((x) => x.rut === rut);
    if (w) setRemoveWorker(w);
  };

  // Quita a un trabajador de la labor activa, sin pasar por el ConfirmDialog:
  // la usan el diálogo de escritorio y el modal mobile, que confirma por su
  // cuenta. Devuelve true si lo quitó.
  const removeWorkerNow = async (worker) => {
    if (!worker || !activeLabor) return false;
    // Temporales: también se borran sus workdays en todo el ciclo.
    if (worker.isTemp) {
      const all = await workdaysService.list({
        wheres: [["cycleId", "==", id], ["workerRut", "==", worker.rut]],
      });
      for (const wd of all) await wdWrite.remove(wd.id);
      setWorkdaysByLabor((prev) => {
        const next = {};
        for (const [lid, m] of Object.entries(prev)) {
          const filtered = {};
          for (const [k, v] of Object.entries(m)) {
            if (v?.workerRut !== worker.rut) filtered[k] = v;
          }
          next[lid] = filtered;
        }
        return next;
      });
      const ok = await persistLabor({ ...activeLabor, workers: workers.filter((w) => w.rut !== worker.rut) });
      if (ok) showToast(`${worker.name || "Trabajador"} quitado`);
      return ok;
    }
    const existing = await workdaysService.list({
      wheres: [["cycleId", "==", id], ["laborId", "==", activeLabor.id], ["workerRut", "==", worker.rut]],
      take: 1,
    });
    if (existing.length) {
      toast.warning("No se puede quitar: el trabajador tiene producción registrada en esta labor.");
      return false;
    }
    const ok = await persistLabor({ ...activeLabor, workers: workers.filter((w) => w.rut !== worker.rut) });
    if (ok) showToast(`${worker.name || "Trabajador"} quitado`);
    return ok;
  };

  const confirmRemoveWorker = async () => {
    if (!removeWorker) return;
    setRemoveBusy(true);
    const { error: err } = await attempt(() => removeWorkerNow(removeWorker));
    setRemoveBusy(false);
    setRemoveWorker(null);
    if (err) throw err;
  };

  // Wrapper por rut para el modal mobile, que solo conoce el rut (viene de
  // rowDataRaw) y no la entrada cruda de activeLabor.workers.
  const removeWorkerByRut = async (rut) => {
    const w = workers.find((x) => x.rut === rut);
    if (!w) return false;
    return await removeWorkerNow(w);
  };

  // Asignar RUT a un temporal: su ficha se une a la del trabajador real, que
  // se elige en la unión de fichas (`WorkerMergeModal`), y de ahí pasan sus
  // jornadas y su lugar en las labores. La ficha de un temporal que todavía no
  // la tiene se crea con lo que guarda su entrada de la labor.
  const askAssignRut = async (rut) => {
    const entry = workers.find((w) => w.rut === rut);
    if (!entry) return;
    const key = entry.id || entry.rut;
    const ficha = (allWorkers || []).find((w) => (w.id || w.rut) === key);
    if (ficha) {
      setAssignTemp(ficha);
      return;
    }
    const { value: created, error: err } = await attempt(() =>
      createTempWorker({ id: key, name: entry.name, groupLeader: entry.groupLeader }),
    );
    if (err) {
      toast.error("No se pudo abrir Asignar RUT: " + errorText(err));
      return;
    }
    addWorkerToList(created);
    setAssignTemp(created);
  };

  return {
    askAssignRut,
    askRemoveWorker,
    assignTemp,
    confirmMonthly,
    confirmRemoveWorker,
    monthlyBusy,
    monthlyConfirm,
    pickerOpen,
    pickWorker,
    removeBusy,
    removeWorker,
    removeWorkerByRut,
    setAssignTemp,
    setMonthlyConfirm,
    setPickerOpen,
    setRemoveWorker,
    toggleAttendance,
    toggleMonthly,
  };
}
