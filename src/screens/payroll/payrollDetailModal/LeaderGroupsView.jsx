import { splitBankAndCash } from "../../../utils/payroll";
import { fmtCurrency } from "../../../utils/format";

const sumOf = (items) => items.reduce((s, it) => s + (Number(it.amount) || 0), 0);

// Una forma de pago dentro de la tarjeta de un grupo: su encabezado, con
// cuántas personas y cuánto, y sus filas.
function MethodBlock({ label, items, actions = null, children }) {
  return (
    <div className="border-t border-[var(--color-border)] first:border-t-0">
      <div className="flex flex-wrap items-center gap-2 px-3 py-1 text-xs">
        <span className="flex-1 font-medium">
          {label} <span className="font-normal text-[var(--color-muted)]">· {items.length} pers.</span>
        </span>
        <span className="font-semibold tabular-nums">{fmtCurrency(sumOf(items))}</span>
        {actions}
      </div>
      {children}
    </div>
  );
}

// Los trabajadores de la nómina por grupo: una tarjeta por líder y, adentro,
// primero los que cobran por transferencia y después los de efectivo, cada uno
// con su subtotal. Las filas, las acciones del grupo y las del efectivo las
// arma el detalle, igual que en la vista por forma de pago.
export function LeaderGroupsView({ groups, allCount, isCollapsed, toggleSection, workerRows, groupActions, cashActions }) {
  const count = groups.reduce((s, g) => s + g.items.length, 0);
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          👥 Por grupo ({count}
          {count !== allCount ? `/${allCount}` : ""})
        </h3>
        <span className="text-xs font-normal tabular-nums text-[var(--color-muted)]">
          {fmtCurrency(groups.reduce((s, g) => s + g.total, 0))}
        </span>
      </div>
      <div className="space-y-2">
        {groups.map((g) => {
          const sectionKey = `group_${g.leader}`;
          const collapsed = isCollapsed(sectionKey);
          const { bank, cash } = splitBankAndCash(g.items);
          return (
            <div key={g.leader} className="rounded border border-[var(--color-border)]">
              <div className="flex flex-wrap items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => toggleSection(sectionKey)}
                  className="flex min-h-8 flex-1 items-center gap-2 text-left hover:text-[var(--color-accent)] md:min-h-0"
                >
                  <span>{collapsed ? "▸" : "▾"}</span>
                  <span className="font-medium">{g.leader}</span>
                  <span className="text-[10px] text-[var(--color-muted)]">· {g.items.length} pers.</span>
                </button>
                <span className="font-semibold tabular-nums">{fmtCurrency(g.total)}</span>
                {groupActions(g)}
              </div>
              {!collapsed && (
                <div>
                  {bank.length > 0 && (
                    <MethodBlock label="🏦 Transferencia" items={bank}>
                      {workerRows(bank, "bank")}
                    </MethodBlock>
                  )}
                  {cash.length > 0 && (
                    <MethodBlock label="💵 Efectivo" items={cash} actions={cashActions(cash)}>
                      {workerRows(cash, "cash")}
                    </MethodBlock>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
