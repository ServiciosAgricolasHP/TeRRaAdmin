import { useEffect, useEffectEvent, useState } from "react";
import { listHirings, listPendingForms } from "../../../services/hiringsService";
import { attempt } from "../../../utils/attempt";
import { errorText } from "../../../utils/errorText";

const NONE = [];

// Las contrataciones (de su lista sincronizada) y las fichas por revisar de
// todas, para los avisos. `reload` pone al día sin esperar el minuto.
export function useHirings() {
  const [hirings, setHirings] = useState(null);
  const [pending, setPending] = useState(NONE);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = async (fresh) => {
    setRefreshing(true);
    const { value, error: err } = await attempt(() => Promise.all([listHirings({ fresh }), listPendingForms()]));
    if (err) setError(errorText(err, "No se pudieron leer las contrataciones."));
    else {
      setError("");
      setHirings(value[0]);
      setPending(value[1]);
    }
    setRefreshing(false);
  };
  const loadOnMount = useEffectEvent(() => load(false));
  useEffect(() => {
    loadOnMount();
  }, []);

  const pendingByHiring = {};
  for (const f of pending) pendingByHiring[f.hiringId] = (pendingByHiring[f.hiringId] || 0) + 1;

  return { hirings, pendingCount: pending.length, pendingByHiring, error, refreshing, reload: () => load(true) };
}
