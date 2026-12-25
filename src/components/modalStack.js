// Los modales abiertos, del primero al último. Escape cierra solo el de
// arriba, así que `Modal` se anota al abrirse y pregunta por el último.
const openModals = [];

// Anota un modal abierto y devuelve cómo sacarlo.
export function pushModal(token) {
  openModals.push(token);
  return () => {
    const i = openModals.indexOf(token);
    if (i >= 0) openModals.splice(i, 1);
  };
}

// Si ese modal es el de más arriba, el único que Escape cierra.
export function isTopModal(token) {
  return openModals[openModals.length - 1] === token;
}

// Si hay algún modal abierto. Lo consulta una ventana con overlay propio
// (el detalle de una nómina) antes de cerrarse con Escape: con un hijo
// abierto, lo cierra el hijo.
export function hasOpenModal() {
  return openModals.length > 0;
}
