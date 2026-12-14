import { useState } from "react";
import { BarChart3, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { analyzeBet, type BetAnalysisStats, type HistoryDraw } from "@/lib/betAnalysis";

const LOTTERIES = [
  { id: "megasena", name: "Mega-Sena", max: 60, min: 1, draw: 6, pick: [6, 20] },
  { id: "lotofacil", name: "Lotofácil", max: 25, min: 1, draw: 15, pick: [15, 20] },
  { id: "quina", name: "Quina", max: 80, min: 1, draw: 5, pick: [5, 15] },
  { id: "lotomania", name: "Lotomania", max: 99, min: 0, draw: 20, pick: [50, 50] },
  { id: "duplasena", name: "Dupla Sena", max: 50, min: 1, draw: 6, pick: [6, 15] },
  { id: "diadesorte", name: "Dia de Sorte", max: 31, min: 1, draw: 7, pick: [7, 15] },
  { id: "timemania", name: "Timemania", max: 80, min: 1, draw: 7, pick: [10, 10] },
  { id: "maismilionaria", name: "+Milionária", max: 50, min: 1, draw: 6, pick: [6, 12] },
] as const;

const SAMPLE = 100;

async function fetchHistory(id: string): Promise<HistoryDraw[]> {
  const r = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/fetch-lottery-results?lottery=${id}&mode=history&count=${SAMPLE}`,
    { headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}` } },
  );
  if (!r.ok) throw new Error("history");
  const data = await r.json();
  return (data?.results ?? []) as HistoryDraw[];
}

export function BetHistoryAnalyzer() {
  const [lotteryId, setLotteryId] = useState<string>("megasena");
  const [raw, setRaw] = useState("");
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<BetAnalysisStats | null>(null);
  const [explanation, setExplanation] = useState("");
  const lottery = LOTTERIES.find((l) => l.id === lotteryId)!;

  const run = async () => {
    const nums = [...new Set((raw.match(/\d+/g) ?? []).map(Number))];
    const [minPick, maxPick] = lottery.pick;
    if (nums.length < minPick || nums.length > maxPick) {
      toast.error(
        minPick === maxPick
          ? `Informe exatamente ${minPick} dezenas diferentes.`
          : `Informe de ${minPick} a ${maxPick} dezenas diferentes.`,
      );
      return;
    }
    const bad = nums.filter((n) => n < lottery.min || n > lottery.max);
    if (bad.length) {
      toast.error(`Dezenas fora do intervalo (${lottery.min} a ${lottery.max}): ${bad.join(", ")}`);
      return;
    }
    setLoading(true);
    setStats(null);
    setExplanation("");
    try {
      const history = await fetchHistory(lottery.id);
      if (!history.length) throw new Error("empty");
      const s = analyzeBet(nums, history, lottery.draw, lottery.max - lottery.min + 1);
      setStats(s);
      const { data, error } = await supabase.functions.invoke("analyze-bet", {
        body: { lottery: lottery.id, stats: s },
      });
      if (error || !data?.explanation) throw new Error(data?.error || "ai");
      setExplanation(data.explanation);
    } catch (e) {
      toast.error("Não foi possível concluir a análise. Tente novamente.");
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const dist = stats
    ? Object.entries(stats.matchDistribution).sort((a, b) => Number(b[0]) - Number(a[0]))
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <BarChart3 className="h-5 w-5 text-primary" aria-hidden />
          Analise seu jogo com IA
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Compare suas dezenas com os últimos {SAMPLE} sorteios e receba uma explicação das frequências e coincidências.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="analyzer-lottery">Loteria</Label>
          <Select value={lotteryId} onValueChange={(v) => { setLotteryId(v); setStats(null); setExplanation(""); }}>
            <SelectTrigger id="analyzer-lottery"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LOTTERIES.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="analyzer-numbers">Suas dezenas ({lottery.min} a {lottery.max})</Label>
          <Input
            id="analyzer-numbers"
            inputMode="numeric"
            placeholder="Ex.: 05 12 23 34 45 56"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
        </div>
        <Button className="w-full gap-2" onClick={run} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {loading ? "Analisando..." : "Analisar combinação"}
        </Button>

        {stats && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm" aria-live="polite">
            <p className="text-muted-foreground">
              Concursos {stats.firstConcurso} a {stats.lastConcurso} ({stats.sampleSize} sorteios). Média esperada por dezena: {stats.expectedPercent}%.
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {stats.numbers.map((n) => (
                <div key={n.number} className="rounded-md border bg-background p-2 text-center">
                  <div className="text-base font-bold">{String(n.number).padStart(2, "0")}</div>
                  <div className="text-xs text-muted-foreground">{n.hits}x · {n.percent}%</div>
                  <div className="text-xs text-muted-foreground">
                    {n.delay === null ? "não saiu" : n.delay === 0 ? "saiu no último" : `atraso ${n.delay}`}
                  </div>
                </div>
              ))}
            </div>
            <div>
              <p className="font-semibold">Coincidências por sorteio</p>
              <ul className="text-muted-foreground">
                {dist.map(([k, v]) => <li key={k}>{k} acerto(s): {v} sorteio(s)</li>)}
              </ul>
              {stats.bestMatch && stats.bestMatch.matches.length > 0 && (
                <p className="mt-1">
                  Melhor: concurso {stats.bestMatch.concurso} com {stats.bestMatch.matches.length} acerto(s) ({stats.bestMatch.matches.join(", ")}).
                </p>
              )}
            </div>
            {explanation ? (
              <div className="whitespace-pre-line border-t pt-3 leading-relaxed">
                {explanation.replace(/\*\*/g, "")}
              </div>
            ) : loading ? (
              <p className="flex items-center gap-2 border-t pt-3 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Gerando explicação...
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Cada sorteio é independente: o histórico não aumenta suas chances.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
