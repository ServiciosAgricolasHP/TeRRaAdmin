import { useMemo, useState } from "react";
import { useValuesChanged } from "../../../hooks/useValuesChanged";
import { draftRowsOf, editedRow, periodOfRows, rowsTotals } from "../../../utils/carrierPayrollDraft";

// El borrador de una nómina de transporte: el origen que propone las filas
// (una quincena, un rango de fechas o todo lo pendiente) y lo que se edita
// sobre ellas: qué resúmenes paga cada una, el monto, la forma de pago, los
// datos del cheque y a quién se saca de la nómina.

const NO_IDS = new Set();
const NO_EDITS = {};
const NO_EDIT = {};
const NO_LIST = [];
const ALL = { kind: "all", fortnightIds: [], from: "", to: "", excludedFortnightIds: [], excludeLoose: false };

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

  // Las filas como quedan: sin las sacadas y con lo editado encima
  // (`editedRow`).
  const rows = useMemo(
    () => proposed.filter((r) => !excluded.has(r.carrierId)).map((r) => editedRow(r, edits[r.carrierId])),
    [proposed, excluded, edits],
  );

  const totals = useMemo(() => rowsTotals(rows), [rows]);
  const period = useMemo(() => periodOfRows(rows), [rows]);

  const editRow = (carrierId, patch) =>
    setEdits((prev) => ({ ...prev, [carrierId]: { ...prev[carrierId], ...patch } }));

  // Tilda o destilda un resumen de la fila. El monto vuelve a ser lo que suman
  // los que quedan: el que estaba escrito era para otro grupo.
  const togglePayment = (carrierId, paymentId) =>
    setEdits((prev) => {
      const edit = prev[carrierId] || NO_EDIT;
      const ids = new Set(edit.excludedPaymentIds || NO_LIST);
      if (ids.has(paymentId)) ids.delete(paymentId);
      else ids.add(paymentId);
      return { ...prev, [carrierId]: { ...edit, excludedPaymentIds: [...ids], amount: undefined } };
    });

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
    // Hay trabajo sin guardar: un monto editado, una forma de pago cambiada o
    // un transportista sacado.
    touched: Object.keys(edits).length > 0 || excluded.size > 0,
    removedCount: proposed.length - rows.length,
    setAmount: (carrierId, amount) => editRow(carrierId, { amount }),
    togglePayment,
    // Vuelve a tildar todos los resúmenes de la fila: paga toda su deuda.
    pickAllPayments: (carrierId) => editRow(carrierId, { excludedPaymentIds: NO_LIST, amount: undefined }),
    setMethod: (carrierId, method) => editRow(carrierId, { method }),
    setCheque: (carrierId, cheque) => editRow(carrierId, { cheque }),
    removeRow,
    restoreAll,
  };
}
