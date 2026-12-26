import { useMemo, useState } from "react";
import { useValuesChanged } from "../../../hooks/useValuesChanged";
import { draftRowsOf, periodOfRows, rowsTotals } from "../../../utils/carrierPayrollDraft";

// El borrador de una nómina de transporte: el origen que propone las filas
// (una quincena, un rango de fechas o todo lo pendiente) y lo que se edita
// sobre ellas: el monto, la forma de pago, los datos del cheque y a quién se
// saca de la nómina.

const NO_IDS = new Set();
const NO_EDITS = {};
const ALL = { kind: "all", fortnightIds: [], from: "", to: "" };

export function useCarrierPayrollDraft({ payments, carriers }) {
  const [source, setSource] = useState(ALL);
  const [excluded, setExcluded] = useState(NO_IDS);
  const [edits, setEdits] = useState(NO_EDITS);

  const proposed = useMemo(() => draftRowsOf({ payments, carriers, source }), [payments, carriers, source]);

  // Otro origen propone otras filas: lo editado sobre las anteriores ya no
  // corresponde.
  if (useValuesChanged([source])) {
    setExcluded(NO_IDS);
    setEdits(NO_EDITS);
  }

  // Las filas como quedan: sin las sacadas y con lo editado encima. Un monto
  // mayor a la deuda queda marcado (`over`) en vez de topado mientras se
  // escribe, que haría saltar el campo; con uno así la nómina no se guarda.
  const rows = useMemo(
    () =>
      proposed
        .filter((r) => !excluded.has(r.carrierId))
        .map((r) => {
          const edit = edits[r.carrierId];
          if (!edit) return r;
          const amount = edit.amount === undefined ? r.debt : Math.max(0, edit.amount);
          return {
            ...r,
            amount,
            over: amount > r.debt,
            method: edit.method || r.method,
            cheque: edit.cheque || null,
          };
        }),
    [proposed, excluded, edits],
  );

  const totals = useMemo(() => rowsTotals(rows), [rows]);
  // Lo que impide guardar: una fila que paga más de lo que se debe, o ninguna
  // fila con monto.
  const overpaid = useMemo(() => rows.filter((r) => r.over), [rows]);
  const period = useMemo(() => periodOfRows(rows), [rows]);

  const editRow = (carrierId, patch) =>
    setEdits((prev) => ({ ...prev, [carrierId]: { ...prev[carrierId], ...patch } }));

  const removeRow = (carrierId) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      next.add(carrierId);
      return next;
    });

  const restoreAll = () => setExcluded(NO_IDS);

  return {
    source,
    setSource,
    proposed,
    rows,
    totals,
    period,
    overpaid,
    // Hay trabajo sin guardar: un monto editado, una forma de pago cambiada o
    // un transportista sacado.
    touched: Object.keys(edits).length > 0 || excluded.size > 0,
    removedCount: proposed.length - rows.length,
    setAmount: (carrierId, amount) => editRow(carrierId, { amount }),
    setMethod: (carrierId, method) => editRow(carrierId, { method }),
    setCheque: (carrierId, cheque) => editRow(carrierId, { cheque }),
    removeRow,
    restoreAll,
  };
}
