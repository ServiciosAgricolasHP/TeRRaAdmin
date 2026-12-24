import { useId } from "react";

// "👥 Lidera el grupo": el grupo que lidera la ficha (`leadsGroup`), de los
// que puede liderar (`choices`; los que no están en `leadable` quedan fuera de
// la lista). `previousLeadName` es la ficha que hoy lo lidera y lo deja al
// guardar.
export default function LeadsGroupField({ value, choices, leadable, previousLeadName, onChange }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
        👥 Lidera el grupo
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm"
      >
        <option value="">— No es líder —</option>
        {choices.map((l) => (
          <option key={l} value={l}>
            {leadable.includes(l) ? l : `${l} (fuera de la lista)`}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[10px] text-[var(--color-muted)]">
        {previousLeadName ? `Hoy lo lidera la ficha de ${previousLeadName}: pasa a esta al guardar.` : "Su cuenta es la que se ofrece a quienes tienen este líder."}
      </p>
    </div>
  );
}
