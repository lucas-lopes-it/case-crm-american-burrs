import type { ResultadoAgente } from "./agente";
import { encontrarPrecoOuCondicao } from "./plano";

/**
 * Revisão humana (decisions P3 e A7). É o único caminho que gera um comando de envio, e exige um
 * vendedor identificado. O agente não tem acesso a esta função nem a nenhum canal.
 *
 * A revisão também mede a qualidade do agente em produção: a taxa de edição compara o rascunho
 * com o texto que o vendedor de fato enviou.
 */

export type Canal = "WHATSAPP" | "EMAIL";

export type DecisaoRevisao =
  | { tipo: "APROVAR"; vendedor: string; canal: Canal; textoFinal?: string }
  | { tipo: "DESCARTAR"; vendedor: string; motivo: string };

export interface ComandoEnvio {
  codparc: number;
  canal: Canal;
  assunto?: string;
  texto: string;
  aprovadoPor: string;
  origemRascunho: ResultadoAgente["origem"];
}

export type ResultadoRevisao =
  | { tipo: "ENVIO"; comando: ComandoEnvio; taxaEdicao: number; editado: boolean; avisos: string[] }
  | { tipo: "DESCARTE"; codparc: number; vendedor: string; motivo: string };

const tokens = (t: string) => t.trim().split(/\s+/u).filter(Boolean);

/** Distância de edição por palavra (inserção, remoção, troca). */
export function distanciaPalavras(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  let anterior = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const atual = [i];
    for (let j = 1; j <= y.length; j++) {
      const custo = x[i - 1] === y[j - 1] ? 0 : 1;
      atual[j] = Math.min(anterior[j]! + 1, atual[j - 1]! + 1, anterior[j - 1]! + custo);
    }
    anterior = atual;
  }
  return anterior[y.length]!;
}

/** 0 = enviado como veio; 1 = reescrito por inteiro. */
export function taxaEdicao(rascunho: string, enviado: string): number {
  const maior = Math.max(tokens(rascunho).length, tokens(enviado).length);
  return maior === 0 ? 0 : distanciaPalavras(rascunho, enviado) / maior;
}

export function revisar(proposta: ResultadoAgente, decisao: DecisaoRevisao): ResultadoRevisao {
  const vendedor = decisao.vendedor.trim();
  if (!vendedor) throw new Error("revisão exige o vendedor que aprovou ou descartou");

  if (decisao.tipo === "DESCARTAR") {
    return { tipo: "DESCARTE", codparc: proposta.codparc, vendedor, motivo: decisao.motivo };
  }

  const briefing = proposta.plano.briefing;
  if (proposta.plano.decisao !== "CONTATAR_AGORA" || !briefing) {
    throw new Error(`proposta ${proposta.plano.decisao} não tem mensagem para enviar`);
  }

  const rascunho = decisao.canal === "WHATSAPP" ? briefing.whatsapp : briefing.email.corpo;
  const texto = (decisao.textoFinal ?? rascunho).trim();
  if (!texto) throw new Error("texto final vazio");

  // O vendedor tem a palavra final; o sistema só avisa quando o texto dele sai da política comercial.
  const trecho = encontrarPrecoOuCondicao(texto);
  const avisos = trecho ? [`texto final cita preço ou condição comercial: "${trecho}"`] : [];
  const taxa = taxaEdicao(rascunho, texto);

  return {
    tipo: "ENVIO",
    comando: {
      codparc: proposta.codparc,
      canal: decisao.canal,
      assunto: decisao.canal === "EMAIL" ? briefing.email.assunto : undefined,
      texto,
      aprovadoPor: vendedor,
      origemRascunho: proposta.origem,
    },
    taxaEdicao: taxa,
    editado: taxa > 0,
    avisos,
  };
}
