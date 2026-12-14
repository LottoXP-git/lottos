import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.23.8";
import { streamResponse, GatewayError } from "npm:@lovable.dev/ai-gateway@0.2.1";
import type {} from "../_shared/ai-gateway/models.d.ts";

const LOTTERY_NAMES: Record<string, string> = {
  megasena: "Mega-Sena", lotofacil: "Lotofácil", quina: "Quina", lotomania: "Lotomania",
  duplasena: "Dupla Sena", diadesorte: "Dia de Sorte", timemania: "Timemania", maismilionaria: "+Milionária",
};

const Num = z.number().int().min(0).max(100);
const Body = z.object({
  lottery: z.enum(Object.keys(LOTTERY_NAMES) as [string, ...string[]]),
  stats: z.object({
    sampleSize: z.number().int().min(1).max(500),
    firstConcurso: z.number().int().min(0),
    lastConcurso: z.number().int().min(0),
    expectedPercent: z.number().min(0).max(100),
    numbers: z.array(z.object({
      number: Num, hits: z.number().int().min(0).max(500),
      percent: z.number().min(0).max(100), delay: z.number().int().min(0).max(500).nullable(),
    })).min(1).max(20),
    matchDistribution: z.record(z.string().regex(/^\d{1,2}$/), z.number().int().min(0).max(500)),
    bestMatch: z.object({ concurso: z.number().int(), date: z.string().max(20).optional(), matches: z.array(Num).max(20) }).nullable(),
  }),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let parsed;
  try {
    parsed = Body.safeParse(await req.json());
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }
  if (!parsed.success) return json({ error: "Dados inválidos", details: parsed.error.flatten() }, 400);
  const { lottery, stats } = parsed.data;

  const prompt = `Loteria: ${LOTTERY_NAMES[lottery]}
Dados calculados (JSON): ${JSON.stringify(stats)}

Explique, em português do Brasil, para um apostador comum:
1. Quais dezenas da combinação saíram mais e menos que a média esperada (${stats.expectedPercent}% dos sorteios) e quais estão "atrasadas" (delay = concursos desde a última aparição).
2. As coincidências com o histórico: distribuição de acertos por sorteio e o melhor resultado (concurso e dezenas).
3. Um lembrete curto de que sorteios são independentes e o histórico não aumenta a chance de ganhar.
Use apenas os números fornecidos, sem inventar dados. Seja objetivo: no máximo 4 parágrafos curtos ou tópicos, em Markdown simples.`;

  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: "Você é um analista estatístico de loterias da Caixa. Responda sempre em português do Brasil, de forma clara e responsável.",
      input: prompt,
      reasoning: { effort: "low" },
    });
    let text = "";
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") text += ev.delta;
    }
    return json({ explanation: text.trim() });
  } catch (err) {
    if (err instanceof GatewayError) {
      console.error("analyze-bet gateway error", err.code, err.httpStatus, err.ids);
      if (err.httpStatus === 429) return json({ error: "Muitas análises agora. Tente novamente em instantes." }, 429);
      if (err.httpStatus === 402) return json({ error: "Análise indisponível no momento." }, 402);
    } else {
      console.error("analyze-bet error", err);
    }
    return json({ error: "Não foi possível gerar a análise." }, 500);
  }
});
