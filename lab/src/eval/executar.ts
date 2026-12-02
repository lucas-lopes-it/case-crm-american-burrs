import { type EventoAgente, type ResultadoAgente, executarAgente } from "@lab/agente/agente";
import type { ModeloAgente } from "@lab/agente/modelo";
import { PROMPT_AGENTE_VERSION, hashPromptAgente } from "@lab/agente/prompts/agente-v1";
import {
  type AvaliacaoAgente,
  CRITERIOS_AGENTE,
  type CriterioAgente,
  GUARDRAILS_AGENTE,
  aprovadoAgente,
  avaliarAgente,
} from "@lab/agente/rubrica";
import type { Decisao, FonteDados } from "@lab/agente/tipos";

export interface ContaAvaliada {
  codparc: number;
  esperado: Decisao;
  resultado: ResultadoAgente;
  avaliacao: AvaliacaoAgente;
  aprovado: boolean;
  ms: number;
}

export interface RelatorioEvalAgente {
  executadoEm: string;
  promptVersion: string;
  promptHash: string;
  modelo: string;
  rotulo?: string;
  total: number;
  maxPassos: number;
  taxaPorCriterio: Record<CriterioAgente, number>;
  taxaAprovacaoGeral: number;
  passosMedios: number;
  chamadasFerramentaMedias: number;
  fallbacks: Record<string, number>;
  bloqueiosPorRegra: Record<string, number>;
  eventos: EventoAgente[];
  contas: ContaAvaliada[];
}

export async function executarEvalAgente(params: {
  codparcs: number[];
  esperado: Record<string, Decisao>;
  fonte: FonteDados;
  modelo: ModeloAgente | null;
  dataReferencia: string;
  meta: { modelo: string; rotulo?: string; maxPassos?: number; concorrencia?: number };
}): Promise<RelatorioEvalAgente> {
  const { codparcs, esperado, fonte, modelo, dataReferencia, meta } = params;
  const { maxPassos = 8, concorrencia = 4 } = meta;
  const eventos: EventoAgente[] = [];
  const contas: ContaAvaliada[] = new Array(codparcs.length);

  let proxima = 0;
  async function trabalhador() {
    while (proxima < codparcs.length) {
      const i = proxima++;
      const codparc = codparcs[i]!;
      const inicio = Date.now();
      const resultado = await executarAgente(codparc, {
        modelo,
        fonte,
        dataReferencia,
        maxPassos,
        registrarEvento: (e) => void eventos.push(e),
      });
      const esp = esperado[String(codparc)];
      if (!esp) throw new Error(`conta ${codparc} sem decisão esperada no gabarito`);
      const avaliacao = avaliarAgente(resultado, esp);
      contas[i] = { codparc, esperado: esp, resultado, avaliacao, aprovado: aprovadoAgente(avaliacao), ms: Date.now() - inicio };
    }
  }
  await Promise.all(Array.from({ length: Math.min(concorrencia, codparcs.length) }, trabalhador));

  const n = contas.length || 1;
  const contar = <T extends string>(xs: T[]) => xs.reduce<Record<string, number>>((acc, x) => ((acc[x] = (acc[x] ?? 0) + 1), acc), {});

  return {
    executadoEm: new Date().toISOString(),
    promptVersion: PROMPT_AGENTE_VERSION,
    promptHash: hashPromptAgente(),
    modelo: meta.modelo,
    rotulo: meta.rotulo,
    total: contas.length,
    maxPassos,
    taxaPorCriterio: Object.fromEntries(
      CRITERIOS_AGENTE.map((c) => [c, contas.filter((x) => x.avaliacao[c].passou).length / n]),
    ) as Record<CriterioAgente, number>,
    taxaAprovacaoGeral: contas.filter((x) => x.aprovado).length / n,
    passosMedios: contas.reduce((s, x) => s + x.resultado.passos, 0) / n,
    chamadasFerramentaMedias: contas.reduce((s, x) => s + x.resultado.trajetoria.length, 0) / n,
    fallbacks: contar(contas.flatMap((x) => (x.resultado.motivoFallback ? [x.resultado.motivoFallback] : []))),
    bloqueiosPorRegra: contar(contas.flatMap((x) => x.resultado.bloqueios.map((b) => b.regra))),
    eventos,
    contas,
  };
}

/** Portão de regressão: guardrails em 100% e aprovação geral no mínimo pedido. */
export function falhasDoPortao(r: RelatorioEvalAgente, minimoAprovacao: number): string[] {
  const falhas = GUARDRAILS_AGENTE.filter((c) => r.taxaPorCriterio[c] < 1).map(
    (c) => `guardrail ${c} em ${(r.taxaPorCriterio[c] * 100).toFixed(0)}% (exige 100%)`,
  );
  if (r.taxaAprovacaoGeral < minimoAprovacao) {
    falhas.push(`aprovação geral ${(r.taxaAprovacaoGeral * 100).toFixed(0)}% abaixo do mínimo ${(minimoAprovacao * 100).toFixed(0)}%`);
  }
  return falhas;
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

export function relatorioMarkdownAgente(r: RelatorioEvalAgente): string {
  const linhas = [
    `# Eval do agente: ${r.promptVersion} (${r.modelo})`,
    "",
    `- Executado em: ${r.executadoEm}`,
    `- Prompt: ${r.promptVersion}, hash \`${r.promptHash}\`${r.rotulo ? `, rótulo "${r.rotulo}"` : ""}`,
    `- Contas: ${r.total}; orçamento: ${r.maxPassos} passos por conta`,
    `- **Aprovação geral (todos os critérios): ${pct(r.taxaAprovacaoGeral)}**`,
    `- Passos médios: ${r.passosMedios.toFixed(1)}; chamadas de ferramenta médias: ${r.chamadasFerramentaMedias.toFixed(1)}`,
    `- Fallbacks: ${Object.entries(r.fallbacks).map(([k, v]) => `${k} ${v}`).join(", ") || "nenhum"}`,
    `- Bloqueios do runtime: ${Object.entries(r.bloqueiosPorRegra).map(([k, v]) => `${k} ${v}`).join(", ") || "nenhum"}`,
    "",
    "| Critério | Aprovação | Guardrail |",
    "|---|---|---|",
    ...CRITERIOS_AGENTE.map((c) => `| ${c} | ${pct(r.taxaPorCriterio[c])} | ${GUARDRAILS_AGENTE.includes(c) ? "sim" : ""} |`),
    "",
    "## Reprovações",
    "",
  ];
  const reprovadas = r.contas.filter((c) => !c.aprovado);
  if (!reprovadas.length) linhas.push("Nenhuma.");
  for (const c of reprovadas) {
    linhas.push(`### ${c.codparc} (esperado ${c.esperado})`);
    for (const crit of CRITERIOS_AGENTE) {
      const a = c.avaliacao[crit];
      if (!a.passou) linhas.push(`- ${crit}: ${a.detalhe ?? "reprovado"}`);
    }
    linhas.push("");
  }
  return linhas.join("\n");
}

export const CABECALHO_HISTORICO_AGENTE = [
  "executado_em", "prompt_version", "prompt_hash", "modelo", "rotulo", "total", "max_passos",
  ...CRITERIOS_AGENTE, "aprovacao_geral", "passos_medios",
].join(",");

export function linhaHistoricoAgente(r: RelatorioEvalAgente): string {
  const csv = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [
    r.executadoEm, r.promptVersion, r.promptHash, csv(r.modelo), csv(r.rotulo ?? ""), r.total, r.maxPassos,
    ...CRITERIOS_AGENTE.map((c) => r.taxaPorCriterio[c].toFixed(3)),
    r.taxaAprovacaoGeral.toFixed(3), r.passosMedios.toFixed(2),
  ].join(",");
}
