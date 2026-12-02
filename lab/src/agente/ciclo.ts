import type { DadosConta } from "@/domain/briefing/tipos";
import type { CorFarol } from "@/domain/farol";
import { type OpcoesAgente, type ResultadoAgente, executarAgente } from "./agente";
import { detectarGatilhos } from "./fila";
import type { Gatilho } from "./tipos";

export interface ResultadoCiclo {
  gatilhos: Gatilho[];
  /** Uma proposta por gatilho, na ordem da fila. Vai para a caixa de revisão do vendedor. */
  propostas: ResultadoAgente[];
}

/**
 * Ciclo diário: snapshot do farol -> gatilhos -> agente por conta -> propostas para revisão.
 * Na arquitetura alvo, o n8n só agenda esta chamada (decision A1); a regra mora aqui.
 */
export async function executarCicloDiario(
  anterior: ReadonlyMap<number, CorFarol>,
  atuais: readonly DadosConta[],
  opcoes: OpcoesAgente,
): Promise<ResultadoCiclo> {
  const gatilhos = detectarGatilhos(anterior, atuais);
  const propostas: ResultadoAgente[] = [];
  for (const g of gatilhos) propostas.push(await executarAgente(g.codparc, opcoes, g));
  return { gatilhos, propostas };
}
