import { describe, expect, it } from "vitest";
import qrcode from "qrcode-generator";
import { qrImageUrls } from "./qrImages";

describe("imágenes de los QR", () => {
  it("una imagen SVG por código, distinta para cada uno", async () => {
    const urls = await qrImageUrls(["SE-101", "SE-102"]);
    expect(Object.keys(urls)).toEqual(["SE-101", "SE-102"]);
    for (const url of Object.values(urls)) {
      expect(url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
      expect(decodeURIComponent(url)).toContain("<svg");
    }
    expect(urls["SE-101"]).not.toBe(urls["SE-102"]);
  });

  it("lleva el texto del código, igual que un QR armado con él", async () => {
    const qr = qrcode(0, "M");
    qr.addData("SE-101");
    qr.make();
    const expected = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    expect(decodeURIComponent((await qrImageUrls(["SE-101"]))["SE-101"].split(",").slice(1).join(","))).toBe(expected);
  });

  it("sin códigos, nada", async () => {
    expect(await qrImageUrls([])).toEqual({});
  });
});
