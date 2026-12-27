import { forwardRef } from "react";
import { bankName } from "../../../utils/banks";
import { dmyOf } from "../../../utils/dates";
import { fmtCurrency } from "../../../utils/format";
import { cell, cellH } from "../printStyles";

// La nómina de transporte para copiar, bajar o imprimir: una fila por
// transportista con su cuenta o su cheque, lo que se le paga y si ya salió.
// Es lo mismo que muestra el detalle en pantalla, con estilo en línea porque la
// ventana de impresión no carga el CSS de la app.

const NONE = [];

const period = (p) =>
  p.periodFrom || p.periodTo ? `${dmyOf(p.periodFrom) || "?"} → ${dmyOf(p.periodTo) || "?"}` : "—";

const payTo = (row) =>
  row.method === "cheque"
    ? `Cheque${row.cheque?.chequeNumber ? ` N° ${row.cheque.chequeNumber}` : ""}${
        row.cheque?.bankCode ? ` · ${bankName(row.cheque.bankCode)}` : ""
      }`
    : `${bankName(row.bank?.bankCode)} · ${row.bank?.accountNumber || "—"}`;

export const PrintableCarrierPayroll = forwardRef(function PrintableCarrierPayroll({ payroll }, ref) {
  const rows = payroll.items || NONE;
  const paidTotal = rows.filter((r) => r.paidAt).reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const pending = rows.filter((r) => !r.paidAt);
  return (
    <div ref={ref} style={{ background: "#ffffff", color: "#000", padding: 16, fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <div style={{ marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 15, textTransform: "uppercase" }}>
          NÓMINA DE TRANSPORTE — {payroll.name}
        </div>
        <div style={{ fontSize: 12, color: "#444" }}>{period(payroll)}</div>
      </div>
      <div style={{ marginBottom: 8, display: "flex", gap: 12, fontSize: 12 }}>
        <span>
          <strong>Total:</strong> {fmtCurrency(payroll.total)}
        </span>
        {payroll.bankTotal > 0 && (
          <span>
            <strong>Transferencias:</strong> {fmtCurrency(payroll.bankTotal)}
          </span>
        )}
        {payroll.chequeTotal > 0 && (
          <span>
            <strong>Cheques:</strong> {fmtCurrency(payroll.chequeTotal)}
          </span>
        )}
        {pending.length > 0 ? (
          <span style={{ color: "#a16207" }}>
            <strong>Falta pagar ({pending.length}):</strong>{" "}
            {fmtCurrency(payroll.total - paidTotal)}
          </span>
        ) : (
          <span style={{ color: "#15803d", fontWeight: 700 }}>NÓMINA PAGADA</span>
        )}
      </div>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr style={{ background: "#92d050" }}>
            <th style={{ ...cellH, width: 36, textAlign: "center" }}>#</th>
            <th style={cellH}>TRANSPORTISTA</th>
            <th style={cellH}>TITULAR</th>
            <th style={cellH}>CÓMO SE LE PAGA</th>
            <th style={cellH}>ESTADO</th>
            <th style={{ ...cellH, textAlign: "right" }}>SE LE PAGA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.carrierId}>
              <td style={{ ...cell, textAlign: "center" }}>{i + 1}</td>
              <td style={cell}>{row.carrierName}</td>
              <td style={cell}>{row.method === "bank" ? row.bank?.holderName || "—" : "—"}</td>
              <td style={cell}>{payTo(row)}</td>
              <td style={cell}>{row.paidAt ? `Pagada ${dmyOf(row.paidAt.slice(0, 10))}` : "Pendiente"}</td>
              <td style={{ ...cell, textAlign: "right", whiteSpace: "nowrap" }}>{fmtCurrency(row.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr style={{ background: "#f2f2f2", fontWeight: 700 }}>
            <td style={cell} colSpan={5}>
              TOTAL · {rows.length} transportista{rows.length === 1 ? "" : "s"}
            </td>
            <td style={{ ...cell, textAlign: "right", whiteSpace: "nowrap" }}>{fmtCurrency(payroll.total)}</td>
          </tr>
        </tfoot>
      </table>
      {payroll.notes && <div style={{ marginTop: 8, fontSize: 12, color: "#444" }}>{payroll.notes}</div>}
    </div>
  );
});
