import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { listCycles, listJobs, listSubjobs } from "../services/jobLists";
import { newestFirst } from "../utils/syncedList";
import { attempt } from "../utils/attempt";
import { errorText } from "../utils/errorText";

const NONE = [];

// Las faenas, subfaenas y ciclos de sus listas sincronizadas, leídos al
// montar, con un mapa por id de cada uno: lo que necesita una pantalla que
// muestra o elige dónde va algo. Los ciclos, del más nuevo al más viejo.
// `error` trae el motivo en español si no se pudieron leer.
export function useJobPlaces() {
  const [lists, setLists] = useState(null);
  const [error, setError] = useState("");
  const load = async () => {
    const { value, error: err } = await attempt(() => Promise.all([listJobs(), listSubjobs(), listCycles().then(newestFirst)]));
    if (err) setError(errorText(err));
    else setLists({ jobs: value[0], subjobs: value[1], cycles: value[2] });
  };
  const loadOnMount = useEffectEvent(() => load());
  useEffect(() => {
    loadOnMount();
  }, []);

  const jobs = lists?.jobs || NONE;
  const subjobs = lists?.subjobs || NONE;
  const cycles = lists?.cycles || NONE;
  const places = useMemo(
    () => ({
      jobsById: new Map(jobs.map((j) => [j.id, j])),
      subjobsById: new Map(subjobs.map((s) => [s.id, s])),
      cyclesById: new Map(cycles.map((c) => [c.id, c])),
    }),
    [jobs, subjobs, cycles],
  );
  return { jobs, subjobs, cycles, places, loading: !lists && !error, error };
}
