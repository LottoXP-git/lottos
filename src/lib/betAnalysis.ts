export interface HistoryDraw {
  concurso: number;
  date?: string;
  numbers: number[];
}

export interface NumberStat {
  number: number;
  hits: number;
  /** Percentual de sorteios em que a dezena saiu (0-100, 1 casa). */
  percent: number;
  /** Concursos desde a última aparição (null se não apareceu na amostra). */
  delay: number | null;
}

export interface BetAnalysisStats {
  sampleSize: number;
  firstConcurso: number;
  lastConcurso: number;
  numbers: NumberStat[];
  /** Média esperada de acertos por sorteio, se as dezenas fossem aleatórias. */
  expectedPercent: number;
  /** Quantas vezes houve N coincidências num mesmo sorteio. */
  matchDistribution: Record<number, number>;
  bestMatch: { concurso: number; date?: string; matches: number[] } | null;
}

/** Compara uma combinação com um histórico de sorteios. */
export function analyzeBet(
  picks: number[],
  history: HistoryDraw[],
  drawSize: number,
  maxNumber: number,
): BetAnalysisStats {
  const draws = [...history].sort((a, b) => b.concurso - a.concurso);
  const n = draws.length;
  const pickSet = new Set(picks);
  const numbers: NumberStat[] = [...pickSet]
    .sort((a, b) => a - b)
    .map((num) => {
      let hits = 0;
      let delay: number | null = null;
      draws.forEach((d, i) => {
        if (d.numbers.includes(num)) {
          hits++;
          if (delay === null) delay = i;
        }
      });
      return { number: num, hits, percent: n ? Math.round((hits / n) * 1000) / 10 : 0, delay };
    });

  const matchDistribution: Record<number, number> = {};
  let bestMatch: BetAnalysisStats["bestMatch"] = null;
  for (const d of draws) {
    const matches = d.numbers.filter((x) => pickSet.has(x));
    matchDistribution[matches.length] = (matchDistribution[matches.length] ?? 0) + 1;
    if (!bestMatch || matches.length > bestMatch.matches.length) {
      bestMatch = { concurso: d.concurso, date: d.date, matches: [...matches].sort((a, b) => a - b) };
    }
  }

  return {
    sampleSize: n,
    firstConcurso: n ? draws[n - 1].concurso : 0,
    lastConcurso: n ? draws[0].concurso : 0,
    numbers,
    expectedPercent: Math.round((drawSize / maxNumber) * 1000) / 10,
    matchDistribution,
    bestMatch,
  };
}
