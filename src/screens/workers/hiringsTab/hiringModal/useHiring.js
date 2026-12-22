import { useEffect, useEffectEvent, useState } from "react";
import { listEmployments } from "../../../../services/employmentsService";
import { listHiringForms, listHiringLinks } from "../../../../services/hiringsService";
import { listWorkers } from "../../../../services/workersService";
import { attempt } from "../../../../utils/attempt";
import { errorText } from "../../../../utils/errorText";
import { millisOf } from "../../../../utils/syncedList";

const NONE = [];

// Lo que muestra una contratación: sus links y sus fichas, leídos al abrirla
// (los escribe también la función), y los trabajadores y los contratos de sus
// listas sincronizadas, para saber quién ya tiene ficha y si un contrato se
// cruza. `reload` lo vuelve a leer todo, con las listas al día.
export function useHiring(hiringId) {
  const [state, setState] = useState({ links: NONE, forms: NONE, workers: NONE, employments: NONE });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = async (fresh) => {
    setRefreshing(true);
    const { value, error: err } = await attempt(() =>
      Promise.all([listHiringLinks(hiringId), listHiringForms(hiringId), listWorkers({ fresh }), listEmployments({ fresh })]),
    );
    if (err) setError(errorText(err, "No se pudo leer la contratación."));
    else {
      setError("");
      const [links, forms, workers, employments] = value;
      setState({
        links: [...links].sort((a, b) => millisOf(a.createdAt) - millisOf(b.createdAt)),
        forms: [...forms].sort((a, b) => millisOf(b.submittedAt) - millisOf(a.submittedAt)),
        workers,
        employments,
      });
    }
    setLoading(false);
    setRefreshing(false);
  };
  const loadOnMount = useEffectEvent(() => load(false));
  useEffect(() => {
    loadOnMount();
  }, [hiringId]);

  return { ...state, loading, refreshing, error, reload: () => load(true) };
}
