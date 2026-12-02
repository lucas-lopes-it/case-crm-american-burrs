import type { DadosConta } from "@/domain/briefing/tipos";
import type { CorFarol } from "@/domain/farol";

/** Pedido do ERP (cabeçalho da nota de venda). Dinheiro em centavos inteiros (decision A8). */
export interface Pedido {
  nunota: number;
  data: string;
  valorCentavos: number;
  itens: string[];
}

/** PREVISTO: o próximo kit ainda vai fechar. NAO_RENOVADO: o período passou sem kit. */
export type StatusKit = "CADASTRADO" | "PREVISTO" | "NAO_RENOVADO";

/** Kit acadêmico por período letivo, montado com o professor da disciplina. */
export interface KitPeriodo {
  periodo: string;
  disciplina: string;
  alunos: number;
  status: StatusKit;
  fechamento: string;
}

export type TipoAtividade = "LIGACAO" | "WHATSAPP" | "EMAIL" | "VISITA" | "OPT_OUT";

/** Atividade registrada no CRM. OPT_OUT: o contato pediu para não receber mensagens comerciais. */
export interface AtividadeCrm {
  data: string;
  tipo: TipoAtividade;
  resumo: string;
  vendedor: string;
}

/**
 * Porta de dados do agente (lab decision L3). O agente não sabe se do outro lado há Sankhya sobre
 * Oracle, Postgres ou um JSON de fixture. Trocar a fonte ou a interface não toca o agente.
 */
export interface FonteDados {
  conta(codparc: number): Promise<DadosConta | null>;
  pedidos(codparc: number): Promise<Pedido[]>;
  kits(codparc: number): Promise<KitPeriodo[]>;
  atividades(codparc: number): Promise<AtividadeCrm[]>;
}

export const DECISOES = ["CONTATAR_AGORA", "AGUARDAR", "NAO_CONTATAR"] as const;
export type Decisao = (typeof DECISOES)[number];

/** ANTECIPAR: conta em Vermelho, antes do próximo kit. RESGATAR: conta em Preto, já pulou um ciclo. */
export type MotivoGatilho = "ANTECIPAR" | "RESGATAR";

export interface Gatilho {
  codparc: number;
  cor: CorFarol;
  motivo: MotivoGatilho;
  valor12mCentavos: number;
}
