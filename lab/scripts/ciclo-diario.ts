/**
 * Ciclo diário do agente, de ponta a ponta, com dados fictícios:
 * snapshot do farol -> gatilhos -> agente por conta -> caixa de revisão do vendedor.
 *
 *   npm run lab:cycle -- --mock     # sem chave
 *   npm run lab:cycle               # Claude API real
 */
import { parseArgs } from "node:util";
import { executarCicloDiario } from "@lab/agente/ciclo";
import { formatarBRL } from "@/domain/formatar";
import { modeloMock } from "@lab/eval/modelos-mock";
import { criarModeloClaude } from "@lab/infra/anthropic-agente";
import { carregarBaseFicticia, farolAnterior, fonteFicticia } from "@lab/infra/erp-ficticio";

try {
  process.loadEnvFile(".env");
} catch {
  // sem .env
}

const args = process.argv.slice(2).map((a) => (a === "--mock" ? "--mock=bom" : a));
const { values } = parseArgs({ args, options: { mock: { type: "string" } }, allowPositionals: false });

const { contas, base } = carregarBaseFicticia();
const modelo = values.mock ? modeloMock(values.mock === "ruim" ? "ruim" : "bom", contas) : criarModeloClaude();
if (!modelo) console.warn("Sem ANTHROPIC_API_KEY: o agente cai na política determinística em todas as contas.\n");

const { gatilhos, propostas } = await executarCicloDiario(farolAnterior(base), contas, {
  modelo,
  fonte: fonteFicticia(contas, base),
  dataReferencia: base.dataReferencia,
});

console.log(`Ciclo de ${base.dataReferencia}: ${contas.length} contas no farol, ${gatilhos.length} viradas de cor.\n`);
console.log("Caixa de revisão, na ordem da fila (receita dos últimos 12 meses):\n");
propostas.forEach((p, i) => {
  const g = p.gatilho;
  const origem = p.origem === "agente" ? `agente, ${p.passos} passos` : `política (${p.motivoFallback})`;
  console.log(`${String(i + 1).padStart(2)}. ${g.codparc} ${g.cor.padEnd(8)} ${g.motivo.padEnd(9)} ${formatarBRL(g.valor12mCentavos).padStart(16)}  ${p.plano.decisao.padEnd(14)} [${origem}]`);
  console.log(`    ${p.plano.justificativa}`);
  if (p.plano.briefing) console.log(`    WhatsApp: ${p.plano.briefing.whatsapp}`);
});
console.log("\nNada foi enviado. Cada mensagem espera a aprovação do vendedor (lab/src/agente/revisao.ts).");
