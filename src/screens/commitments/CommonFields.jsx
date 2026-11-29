import { similarCounterparty, splitVat, VAT_OPTIONS, vatValue } from "../../utils/commitments";
import { fmtCurrency } from "../../utils/format";
import { labelCls, inputCls } from "./styles";
import AmountInput from "../../components/AmountInput";

const NONE = [];

// Campos comunes de contraparte, concepto, monto, empresa y notas. La
// contraparte se autocompleta con las ya usadas y, si lo escrito se parece a
// una de ellas sin ser igual, ofrece usar esa. Con `withVat` (lo que no es
// cheque), el monto lleva al lado si incluye IVA y, debajo, su neto y su IVA.
export function CommonFields({ form, set, companies, counterparties = NONE, counterpartyLabel, amountLabel = "Monto", withVat = false }) {
  const similar = similarCounterparty(form.counterparty, counterparties);
  const vat = vatValue(form);
  const split = splitVat(form.amount, { kind: "payment", vat });
  return (
    <>
      <div className="sm:col-span-2">
        <label className={labelCls}>{counterpartyLabel}</label>
        <input
          list="commitment-counterparties"
          autoComplete="off"
          value={form.counterparty || ""}
          onChange={(e) => set({ counterparty: e.target.value })}
          className={inputCls}
        />
        <datalist id="commitment-counterparties">
          {counterparties.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {similar && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-warning)]">
            <span>
              Se parece a <b>{similar}</b>, que ya está registrado.
            </span>
            <button
              type="button"
              onClick={() => set({ counterparty: similar })}
              className="min-h-8 rounded-md border border-[var(--color-warning)] px-2 font-medium hover:bg-[var(--color-warning-soft)]"
            >
              Usar ese nombre
            </button>
          </div>
        )}
      </div>
      <div>
        <label className={labelCls}>{amountLabel}</label>
        <div className="flex gap-2">
          <AmountInput
            value={form.amount ?? ""}
            onChange={(v) => set({ amount: v })}
            className={`${inputCls} min-w-0 flex-1`}
          />
          {withVat && (
            <select
              aria-label="IVA"
              value={vat}
              onChange={(e) => set({ vat: e.target.value })}
              className={`${inputCls.replace("w-full ", "")} shrink-0`}
            >
              {VAT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}
        </div>
        {withVat && vat === "included" && split.net > 0 && (
          <div className="mt-1 text-xs tabular-nums text-[var(--color-muted)]">
            Neto {fmtCurrency(split.net)} · IVA {fmtCurrency(split.vat)}
          </div>
        )}
      </div>
      <div>
        <label className={labelCls}>Empresa / cuenta</label>
        <select
          value={form.companyId || ""}
          onChange={(e) => set({ companyId: e.target.value || null })}
          className={inputCls}
        >
          <option value="">{form.companyLabel ? `${form.companyLabel} (sin asignar)` : "— Sin empresa —"}</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>{c.alias || c.razonSocial}</option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls}>Concepto</label>
        <input value={form.concept || ""} onChange={(e) => set({ concept: e.target.value })} className={inputCls} />
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls}>Observaciones</label>
        <textarea rows={2} value={form.notes || ""} onChange={(e) => set({ notes: e.target.value })} className={inputCls} />
      </div>
    </>
  );
}
