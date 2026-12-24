import { useEffect, useState } from "react";
import { listGroupLeaders } from "../services/groupLeadersService";
import { listWorkers } from "../services/workersService";

const NONE = [];

// La lista de líderes de grupo y la de trabajadores, para elegir el líder de
// una ficha y ofrecer la cuenta de su líder (la ficha que lo lidera,
// `leadsGroup`). Las pide mientras `open`, de sus listas sincronizadas. Si una
// no se puede leer, queda vacía: sin líderes solo se puede crear uno, y sin
// trabajadores no se ofrece la cuenta del líder.
export function useLeaderData(open) {
  const [leaderDocs, setLeaderDocs] = useState(NONE);
  const [workers, setWorkers] = useState(NONE);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listGroupLeaders()
      .then((list) => {
        if (!cancelled) setLeaderDocs(list);
      })
      .catch(() => {
        /* sin la lista, solo se puede crear uno */
      });
    listWorkers()
      .then((list) => {
        if (!cancelled) setWorkers(list);
      })
      .catch(() => {
        /* sin la lista no se ofrece la cuenta del líder */
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return { leaderDocs, workers };
}
