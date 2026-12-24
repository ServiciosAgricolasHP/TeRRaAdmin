import { describe, expect, it } from "vitest";
import { cellsLine, groupedCells } from "./checkContext";

describe("cellsLine", () => {
  it("junta las celdas en una línea, sin las vacías", () => {
    expect(cellsLine(["03-nov", "Poda", "", "$1.000"])).toBe("03-nov · Poda · $1.000");
    expect(cellsLine([])).toBe("");
  });
});

describe("groupedCells", () => {
  const rows = [
    ["19-dic", "Supervisión", "Ciclo 2", "$37.400"],
    ["19-dic", "Cosecha", "Ciclo 3", "$48.500"],
    ["20-dic", "Supervisión", "Ciclo 2", "$33.700"],
  ];

  it("vacía las celdas de la izquierda que repiten las de la fila de arriba", () => {
    expect(groupedCells(rows)).toEqual([
      ["19-dic", "Supervisión", "Ciclo 2", "$37.400"],
      ["", "Cosecha", "Ciclo 3", "$48.500"],
      ["20-dic", "Supervisión", "Ciclo 2", "$33.700"],
    ]);
  });

  it("deja de vaciar en la primera celda que cambia, aunque la siguiente se repita", () => {
    expect(groupedCells([["19-dic", "Poda", "Ciclo 2"], ["19-dic", "Riego", "Ciclo 2"]])[1]).toEqual(["", "Riego", "Ciclo 2"]);
  });

  it("sin filas no devuelve nada", () => {
    expect(groupedCells([])).toEqual([]);
  });
});
