/**
 * Protocolo entre o agente e o modelo, neutro de fornecedor.
 *
 * O loop do agente, o orçamento, o escopo e os guardrails moram no domínio. O adaptador
 * (src/infra/anthropic-agente.ts) só traduz estes turnos para a API. Trocar de modelo ou de
 * fornecedor não muda nenhuma regra de produto.
 */

export interface DefinicaoFerramenta {
  nome: string;
  descricao: string;
  /** JSON Schema do argumento. */
  schema: Record<string, unknown>;
}

export interface ChamadaFerramenta {
  id: string;
  nome: string;
  args: unknown;
}

export interface ResultadoFerramenta {
  id: string;
  /** JSON serializado devolvido ao modelo. */
  conteudo: string;
  erro: boolean;
}

export type Turno =
  | { papel: "usuario"; texto: string }
  | {
      papel: "modelo";
      texto?: string;
      chamadas: ChamadaFerramenta[];
      /** Conteúdo original do fornecedor, devolvido como veio nos turnos seguintes. */
      bruto?: unknown;
    }
  | { papel: "ferramentas"; resultados: ResultadoFerramenta[] };

export interface RespostaModelo {
  texto?: string;
  chamadas: ChamadaFerramenta[];
  bruto?: unknown;
}

export type ModeloAgente = (entrada: {
  system: string;
  turnos: readonly Turno[];
  ferramentas: readonly DefinicaoFerramenta[];
  signal: AbortSignal;
}) => Promise<RespostaModelo>;
