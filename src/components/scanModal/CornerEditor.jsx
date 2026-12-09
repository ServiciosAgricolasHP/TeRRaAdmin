import { useEffect, useEffectEvent, useRef } from "react";
import { openCornerEditor } from "../../utils/documentScan";

// El editor de las esquinas de la hoja sobre la foto (`openCornerEditor`). Se
// vuelve a armar cuando cambian la foto o las esquinas de partida; los
// arrastres no lo rehacen: llegan a `onChange`. Cada editor va en su propio
// contenedor dentro del recuadro, que se quita al cerrarlo: scanic le pone y
// le saca su clase al contenedor, y dos editores seguidos en el mismo se
// pisarían. Toma el color del tema.
export function CornerEditor({ canvas, corners, onChange }) {
  const hostRef = useRef(null);
  const changed = useEffectEvent((next) => onChange(next));
  useEffect(() => {
    const host = hostRef.current;
    const container = document.createElement("div");
    container.style.position = "absolute";
    container.style.inset = "0";
    container.style.setProperty("--scanic-accent", "var(--color-accent)");
    host.appendChild(container);
    let editor = null;
    let live = true;
    openCornerEditor(container, canvas, corners, (next) => changed(next)).then(
      (opened) => {
        if (live) editor = opened;
        else opened.destroy();
      },
      () => {},
    );
    return () => {
      live = false;
      editor?.destroy();
      container.remove();
    };
  }, [canvas, corners]);
  return (
    <div
      ref={hostRef}
      className="relative h-[55vh] w-full touch-none select-none overflow-hidden rounded-md bg-[var(--color-surface-2)]"
    />
  );
}
