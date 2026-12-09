import { useEffect, useEffectEvent, useRef, useState } from "react";
import { findPage, loadPhoto, pageToJpeg, renderPage } from "../../utils/documentScan";
import { fullPageCorners } from "../../utils/scanImage";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";

// Limpiar una foto antes de subirla: al abrir, la foto se carga y se buscan
// los bordes de la hoja; en el paso "edges" se ajustan las esquinas y en
// "result" se elige el filtro, si se enderezan las líneas de la tabla
// (`straighten`) y se ve cómo queda. Las esquinas que se mueven
// en el editor van en un ref: el editor las tiene al día y la pantalla no se
// vuelve a dibujar con cada arrastre.
export function useScan(file) {
  const [photo, setPhoto] = useState(null); // { canvas, corners, found }
  const [step, setStep] = useState("edges");
  const [filter, setFilter] = useState("clean");
  const [straighten, setStraighten] = useState(true);
  const [result, setResult] = useState(null); // { blob, url, straightened }
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const cornersRef = useRef(null);

  const load = async () => {
    const { value, error: err } = await attempt(async () => {
      const canvas = await loadPhoto(file);
      const page = await findPage(canvas);
      return { canvas, ...page };
    });
    setBusy(false);
    if (err) {
      setError(errorText(err, "No se pudo abrir la foto."));
      return;
    }
    cornersRef.current = value.corners;
    setPhoto(value);
  };
  const loadOnMount = useEffectEvent(() => load());
  useEffect(() => {
    loadOnMount();
  }, []);

  // El enlace de la vista previa se suelta al cambiarla y al cerrar.
  useEffect(() => {
    if (!result) return undefined;
    const { url } = result;
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const render = async (options) => {
    if (!photo) return;
    setBusy(true);
    setError("");
    const { value, error: err } = await attempt(async () => {
      const page = await renderPage(photo.canvas, cornersRef.current, options);
      return { blob: await pageToJpeg(page.canvas), straightened: page.straightened };
    });
    setBusy(false);
    if (err) {
      setError(errorText(err, "No se pudo limpiar la foto."));
      return false;
    }
    setResult({ ...value, url: URL.createObjectURL(value.blob) });
    return true;
  };

  const setCorners = (corners) => {
    cornersRef.current = corners;
  };

  // Al volver a las esquinas, el editor abre con las que se dejaron.
  const backToEdges = () => {
    if (!photo) return;
    setPhoto({ ...photo, corners: cornersRef.current });
    setStep("edges");
  };

  const toResult = async () => {
    if (await render({ filter, straighten })) setStep("result");
  };

  const chooseFilter = async (next) => {
    if (next === filter || busy) return;
    setFilter(next);
    await render({ filter: next, straighten });
  };

  const toggleStraighten = async () => {
    if (busy) return;
    setStraighten(!straighten);
    await render({ filter, straighten: !straighten });
  };

  const fitWholePhoto = () => {
    if (!photo) return;
    const corners = fullPageCorners(photo.canvas.width, photo.canvas.height);
    cornersRef.current = corners;
    setPhoto({ ...photo, corners });
  };

  return {
    backToEdges,
    busy,
    chooseFilter,
    error,
    filter,
    fitWholePhoto,
    photo,
    result,
    setCorners,
    step,
    straighten,
    toggleStraighten,
    toResult,
  };
}
