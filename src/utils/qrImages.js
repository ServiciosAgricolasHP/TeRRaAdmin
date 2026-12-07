// Los códigos QR como imágenes SVG (data URL), por código. Llevan el texto del
// código, como los que genera el escáner, así que se escanean igual. La
// librería se carga recién al pedirlas.
export async function qrImageUrls(codes) {
  const { default: qrcode } = await import("qrcode-generator");
  const urls = {};
  for (const code of codes) {
    const qr = qrcode(0, "M");
    qr.addData(code);
    qr.make();
    const svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    urls[code] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  return urls;
}
