import { fmtCurrency } from "../../../utils/format";

// Los trabajadores de la nómina por forma de pago: una sección para los que
// cobran por transferencia y otra para los de efectivo, cada una con una
// tarjeta por líder. Las filas y las acciones del grupo las arma el detalle,
// igual que en la vista por grupo.
export function MethodGroupsView({ title, sectionPrefix, cols, groups, count, allCount, isCollapsed, toggleSection, workerRows, groupActions }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          {title} ({count}
          {count !== allCount ? `/${allCount}` : ""})
        </h3>
        <span className="text-xs font-normal tabular-nums text-[var(--color-muted)]">
          {fmtCurrency(groups.reduce((s, g) => s + g.total, 0))}
        </span>
      </div>
      <div className="space-y-2">
        {groups.map((g) => {
          const sectionKey = `${sectionPrefix}_${g.leader}`;
          const collapsed = isCollapsed(sectionKey);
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
              {!collapsed && workerRows(g.items, cols)}
            </div>
          );
        })}
      </div>
    </section>
  );
}
