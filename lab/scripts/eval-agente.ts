/**
 * Eval do agente: roda o agente nas 20 contas fictícias e avalia a trajetória contra o gabarito.
 *
 *   npm run lab:eval                         # Claude API real (ANTHROPIC_API_KEY no .env)
 *   npm run lab:eval -- --mock               # sem chave: modelo falso que segue as regras
 *   npm run lab:eval -- --mock=ruim          # sem chave: modelo falso com defeitos de agente
 *   npm run lab:eval -- --portao --minimo 0.9  # sai com erro se um guardrail ficar abaixo de 100%
 *
 * Saída: lab/runs/<data>_agente-v1_<modelo>.json e .md, e uma linha em lab/runs/historico-agente.csv.
 */
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { CRITERIOS_AGENTE, GUARDRAILS_AGENTE } from "@lab/agente/rubrica";
import {
  CABECALHO_HISTORICO_AGENTE,
  executarEvalAgente,
  falhasDoPortao,
  linhaHistoricoAgente,
  relatorioMarkdownAgente,
} from "@lab/eval/executar";
import { modeloMock } from "@lab/eval/modelos-mock";
import { MODELO_PADRAO } from "@/infra/anthropic";
import { criarModeloClaude } from "@lab/infra/anthropic-agente";
import { carregarBaseFicticia, fonteFicticia } from "@lab/infra/erp-ficticio";

try {
  process.loadEnvFile(".env");
} catch {
  // sem .env: segue com o ambiente atual
}

const args = process.argv.slice(2).map((a) => (a === "--mock" ? "--mock=bom" : a));
const { values } = parseArgs({
  args,
  options: {
    mock: { type: "string" },
    rotulo: { type: "string" },
    portao: { type: "boolean", default: false },
    minimo: { type: "string", default: "0.9" },
    "max-passos": { type: "string", default: "8" },
  },
  allowPositionals: false,
});

const { contas, base } = carregarBaseFicticia();
const fonte = fonteFicticia(contas, base);

let modelo;
let nomeModelo: string;
if (values.mock) {
  if (values.mock !== "bom" && values.mock !== "ruim") throw new Error(`--mock deve ser "bom" ou "ruim"`);
  modelo = modeloMock(values.mock, contas);
  nomeModelo = `mock-${values.mock}`;
} else {
  modelo = criarModeloClaude();
  nomeModelo = process.env.CLAUDE_MODEL || MODELO_PADRAO;
  if (!modelo) {
    console.error("ANTHROPIC_API_KEY não definida. Configure o .env ou rode com --mock.");
    process.exit(1);
  }
}

console.log(`Eval do agente: ${contas.length} contas, modelo ${nomeModelo}...`);
const r = await executarEvalAgente({
  codparcs: contas.map((c) => c.codparc),
  esperado: base.esperado,
  fonte,
  modelo,
  dataReferencia: base.dataReferencia,
  meta: { modelo: nomeModelo, rotulo: values.rotulo, maxPassos: Number(values["max-passos"]) },
});

const pasta = "lab/runs";
mkdirSync(pasta, { recursive: true });
const carimbo = r.executadoEm.slice(0, 19).replace(/:/g, "-");
const arquivo = `${pasta}/${carimbo}_${r.promptVersion}_${nomeModelo.replace(/[^\w.-]/g, "_")}`;
writeFileSync(`${arquivo}.json`, JSON.stringify(r, null, 2) + "\n", "utf8");
writeFileSync(`${arquivo}.md`, relatorioMarkdownAgente(r) + "\n", "utf8");

const historico = "lab/runs/historico-agente.csv";
if (!existsSync(historico)) writeFileSync(historico, CABECALHO_HISTORICO_AGENTE + "\n", "utf8");
appendFileSync(historico, linhaHistoricoAgente(r) + "\n", "utf8");

const pct = (x: number) => `${(x * 100).toFixed(0).padStart(4)}%`;
console.log("");
for (const c of CRITERIOS_AGENTE) {
  console.log(`  ${c.padEnd(30)}${pct(r.taxaPorCriterio[c])}${GUARDRAILS_AGENTE.includes(c) ? "  (guardrail)" : ""}`);
}
console.log(`  ${"APROVAÇÃO GERAL".padEnd(30)}${pct(r.taxaAprovacaoGeral)}`);
console.log(`  passos médios ${r.passosMedios.toFixed(1)}, fallbacks ${JSON.stringify(r.fallbacks)}, bloqueios ${JSON.stringify(r.bloqueiosPorRegra)}`);
console.log(`\nRelatório: ${arquivo}.md\nHistórico: ${historico}`);

if (values.portao) {
  const falhas = falhasDoPortao(r, Number(values.minimo));
  if (falhas.length) {
    console.error(`\nPORTÃO REPROVADO:\n- ${falhas.join("\n- ")}`);
    process.exit(1);
  }
  console.log("\nPortão aprovado.");
}
