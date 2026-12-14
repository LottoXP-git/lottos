import { describe, it, expect } from "vitest";
import { analyzeBet } from "./betAnalysis";

const history = [
  { concurso: 3, numbers: [1, 2, 3] },
  { concurso: 2, numbers: [1, 4, 5] },
  { concurso: 1, numbers: [2, 3, 6] },
];

describe("analyzeBet", () => {
  it("conta frequência e atraso de cada dezena", () => {
    const r = analyzeBet([1, 6], history, 3, 10);
    expect(r.numbers).toEqual([
      { number: 1, hits: 2, percent: 66.7, delay: 0 },
      { number: 6, hits: 1, percent: 33.3, delay: 2 },
    ]);
  });

  it("encontra o sorteio com mais coincidências e a distribuição", () => {
    const r = analyzeBet([2, 3, 9], history, 3, 10);
    expect(r.bestMatch).toEqual({ concurso: 3, date: undefined, matches: [2, 3] });
    expect(r.matchDistribution).toEqual({ 2: 2, 0: 1 });
    expect(r.expectedPercent).toBe(30);
  });
});
