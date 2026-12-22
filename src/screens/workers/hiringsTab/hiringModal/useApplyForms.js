import { useState } from "react";
import { applyOnboardingForms, freshApplyContext } from "../../../../services/hiringsService";
import { findWorkerByRut } from "../../../../services/workersService";
import { attempt } from "../../../../utils/attempt";
import { errorText } from "../../../../utils/errorText";
import { planApply } from "../../../../utils/onboardingApply";
import { normalizeRut } from "../../../../utils/rutUtils";

// Aplicar varias fichas de una contratación con lo que se toma por defecto
// (`planApply`). Primero arma el plan con las listas al día y revisa en la
// base que cada trabajador nuevo no exista ya; después de confirmar, lo
// escribe con su avance.
export function useApplyForms({ hiring, onApplied }) {
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");

  const prepare = async (forms) => {
    setBusy(true);
    setError("");
    const { value, error: err } = await attempt(async () => {
      const ctx = await freshApplyContext();
      const found = new Map();
      const workerOf = (rut) => found.get(normalizeRut(rut)) || ctx.workerOf(rut);
      const first = planApply(forms, { hiring, workerOf, employments: ctx.employments });
      for (const item of first.items.filter((i) => i.newWorker)) {
        const existing = await findWorkerByRut(item.workerId);
        if (existing) found.set(item.workerId, existing);
      }
      return found.size ? planApply(forms, { hiring, workerOf, employments: ctx.employments }) : first;
    });
    setBusy(false);
    if (err) return setError(errorText(err, "No se pudieron revisar las fichas."));
    setPlan(value);
  };

  const confirm = async () => {
    if (!plan) return;
    if (!plan.items.length) return setPlan(null);
    setBusy(true);
    setProgress({ label: "Aplicando fichas…", done: 0, total: plan.items.length });
    const { error: err } = await attempt(() =>
      applyOnboardingForms(plan.items, { onProgress: (done, total) => setProgress({ label: "Aplicando fichas…", done, total }) }),
    );
    setBusy(false);
    setProgress(null);
    if (err) return setError(errorText(err, "No se pudieron aplicar las fichas."));
    const count = plan.items.length;
    setPlan(null);
    onApplied(count);
  };

  return { plan, busy, progress, error, prepare, confirm, cancel: () => setPlan(null), clearError: () => setError("") };
}
