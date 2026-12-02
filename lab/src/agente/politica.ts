import { briefingTemplate } from "@/domain/briefing/template";
import type { DadosConta } from "@/domain/briefing/tipos";
import type { Plano } from "./plano";
import type { Decisao, TipoAtividade } from "./tipos";

/**
 * Regra de contato do negócio, em código (lab decision L1).
 *
 *   OPT_OUT em qualquer data                       -> NAO_CONTATAR
 *   contato do vendedor nos últimos 7 dias         -> AGUARDAR
 *   demais casos                                   -> CONTATAR_AGORA
 *
 * O agente recebe esta regra no prompt e precisa descobrir os fatos com as ferramentas.
 * Esta função é a mesma regra executada sem modelo: serve de fallback e de teste.
 */
export const JANELA_CONTATO_RECENTE_DIAS = 7;

const TIPOS_CONTATO: readonly TipoAtividade[] = ["LIGACAO", "WHATSAPP", "EMAIL", "VISITA"];

export interface AtividadeComIdade {
  tipo: TipoAtividade;
  dias_atras: number;
}

export function decidirPorPolitica(atividades: readonly AtividadeComIdade[]): { decisao: Decisao; justificativa: string } {
  if (atividades.some((a) => a.tipo === "OPT_OUT")) {
    return { decisao: "NAO_CONTATAR", justificativa: "O contato registrou opt-out no CRM." };
  }
  const recente = atividades
    .filter((a) => TIPOS_CONTATO.includes(a.tipo) && a.dias_atras <= JANELA_CONTATO_RECENTE_DIAS)
    .sort((a, b) => a.dias_atras - b.dias_atras)[0];
  if (recente) {
    return {
      decisao: "AGUARDAR",
      justificativa: `Houve contato do vendedor (${recente.tipo}) há ${recente.dias_atras} dias.`,
    };
  }
  return { decisao: "CONTATAR_AGORA", justificativa: "Sem opt-out e sem contato do vendedor na última semana." };
}

/** Plano sem modelo: regra de contato e template com os dados do ERP. */
export function planoPorPolitica(conta: DadosConta, atividades: readonly AtividadeComIdade[]): Plano {
  const { decisao, justificativa } = decidirPorPolitica(atividades);
  return {
    codparc: conta.codparc,
    decisao,
    justificativa,
    briefing: decisao === "CONTATAR_AGORA" ? briefingTemplate(conta) : null,
  };
}
