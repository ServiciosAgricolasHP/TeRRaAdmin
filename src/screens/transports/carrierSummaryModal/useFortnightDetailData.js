import { useEffect, useEffectEvent, useState } from "react";
import { useToast } from "../../../contexts/ToastContext";
import { loadFortnightDetailData } from "../../../services/carrierSummaryService";
import { attempt } from "../../../utils/attempt";
import { errorText } from "../../../utils/errorText";

// Los datos del detalle de una quincena abierta desde el resumen de un
// transportista (`loadFortnightDetailData`): se leen al abrirla y otra vez con
// `reload`, después de cada cambio.
export function useFortnightDetailData(fortnightId) {
  const toast = useToast();
  const [data, setData] = useState(null);

  const reload = async () => {
    const { value, error } = await attempt(() => loadFortnightDetailData(fortnightId));
    if (error) toast.error("No se pudo cargar la quincena: " + errorText(error));
    else setData(value);
  };

  const loadOnMount = useEffectEvent(() => reload());
  useEffect(() => {
    loadOnMount();
  }, []);

  return { data, reload };
}
