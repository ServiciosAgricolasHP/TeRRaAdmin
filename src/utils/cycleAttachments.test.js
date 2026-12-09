import { describe, expect, it } from "vitest";
import { cycleFiles } from "./cycleAttachments";

const labors = [
  { id: "L1", name: "Cosecha" },
  { id: "L2", name: "Poda" },
];

describe("cycleFiles", () => {
  it("ordena por día, por labor y por cuándo se subieron", () => {
    const files = cycleFiles(
      [
        { id: "c", laborId: "L1", date: "2026-12-08", uploadedAt: "2026-12-08T20:00:00Z", name: "c.jpg" },
        { id: "b", laborId: "L2", date: "2026-12-07", uploadedAt: "2026-12-07T10:00:00Z", name: "b.jpg" },
        { id: "a", laborId: "L1", date: "2026-12-07", uploadedAt: "2026-12-07T12:00:00Z", name: "a.jpg" },
        { id: "d", laborId: "L1", date: "2026-12-08", uploadedAt: "2026-12-08T09:00:00Z", name: "d.jpg" },
      ],
      labors,
    );
    expect(files.map((f) => f.id)).toEqual(["a", "b", "d", "c"]);
  });

  it("dice de qué labor y de qué día es cada uno", () => {
    const [file] = cycleFiles([{ id: "a", laborId: "L2", date: "2026-12-07", name: "asistencia.jpg" }], labors);
    expect(file).toMatchObject({
      laborName: "Poda",
      context: "Poda · 07-12-2026",
      groupKey: "2026-12-07",
      groupLabel: "07-12-2026",
      caption: "Poda · 07-12-2026 · asistencia.jpg",
    });
  });

  it("una labor que ya no está queda al final de su día", () => {
    const files = cycleFiles(
      [
        { id: "x", laborId: "L9", date: "2026-12-07", name: "x.jpg" },
        { id: "a", laborId: "L1", date: "2026-12-07", name: "a.jpg" },
      ],
      labors,
    );
    expect(files.map((f) => [f.id, f.laborName])).toEqual([
      ["a", "Cosecha"],
      ["x", "Labor eliminada"],
    ]);
  });

  it("sin adjuntos devuelve una lista vacía", () => {
    expect(cycleFiles(undefined, labors)).toEqual([]);
  });
});
