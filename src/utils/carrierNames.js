// El alias y el nombre de un transportista en una fila de Transportes. Sin
// ficha, "(transportista eliminado)". Con ficha, lo que tenga: sin alias, el
// nombre va como alias, y sin nombre, la fila muestra solo el alias.
export function carrierNamesOf(carrier) {
  if (!carrier) return { alias: "—", name: "(transportista eliminado)" };
  const alias = carrier.alias || carrier.name || "—";
  return { alias, name: carrier.alias ? carrier.name || "" : "" };
}
