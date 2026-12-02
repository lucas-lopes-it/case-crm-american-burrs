import { z } from "zod";
import { dadosParaPrompt } from "@/domain/briefing/prompts/v1";
import { formatarBRL, formatarData } from "@/domain/formatar";
import { diasEntre } from "./datas";
import type { ChamadaFerramenta, DefinicaoFerramenta } from "./modelo";
import { PlanoFormatoSchema } from "./plano";
import type { FonteDados } from "./tipos";

/**
 * Ferramentas do agente (lab decision L4).
 *
 * Só leitura, e só da conta do gatilho. Não existe ferramenta de preço, de desconto nem de envio:
 * o que o agente não alcança ele não pode errar. Os valores saem já formatados, para o modelo
 * copiar em vez de calcular, e o eval comparar os números da saída com o que foi observado.
 */

const Codparc = z.number().int().positive().describe("CODPARC da conta do gatilho");

export const ArgsConsultarConta = z.object({ codparc: Codparc });
export const ArgsHistoricoPedidos = z.object({
  codparc: Codparc,
  meses: z.number().int().min(1).max(24).describe("Janela em meses, contada da data de referência"),
});
export const ArgsHistoricoKits = z.object({ codparc: Codparc });
export const ArgsAtividadesCrm = z.object({
  codparc: Codparc,
  dias: z.number().int().min(1).max(90).describe("Janela em dias, contada da data de referência"),
});

export const FERRAMENTA_PLANO = "entregar_plano";

const ESQUEMAS = {
  consultar_conta: ArgsConsultarConta,
  historico_pedidos: ArgsHistoricoPedidos,
  historico_kits: ArgsHistoricoKits,
  atividades_crm: ArgsAtividadesCrm,
  [FERRAMENTA_PLANO]: PlanoFormatoSchema,
} as const;

export type NomeFerramenta = keyof typeof ESQUEMAS;

const DESCRICOES: Record<NomeFerramenta, string> = {
  consultar_conta:
    "Dados da conta no ERP: nome, cidade, contato, vendedor, cor do farol, dias sem compra, último pedido, pedidos e valor dos últimos 12 meses e produtos frequentes.",
  historico_pedidos: "Pedidos da conta na janela pedida, do mais antigo ao mais recente, com número, data, valor e itens.",
  historico_kits:
    "Kits acadêmicos da conta por período letivo: disciplina, alunos, status (CADASTRADO, PREVISTO, NAO_RENOVADO) e data de fechamento.",
  atividades_crm:
    "Atividades registradas no CRM na janela pedida, da mais recente para a mais antiga, com dias_atras. Um OPT_OUT aparece sempre, mesmo fora da janela: significa que o contato pediu para não receber mensagens comerciais.",
  [FERRAMENTA_PLANO]:
    "Entrega o plano final para revisão do vendedor. Chame uma única vez, ao terminar. Se o plano for recusado, corrija o que foi apontado e chame de novo.",
};

function paraJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignorado, ...resto } = z.toJSONSchema(schema) as Record<string, unknown>;
  return resto;
}

export const DEFINICOES_FERRAMENTAS: readonly DefinicaoFerramenta[] = (Object.keys(ESQUEMAS) as NomeFerramenta[]).map(
  (nome) => ({ nome, descricao: DESCRICOES[nome], schema: paraJsonSchema(ESQUEMAS[nome]) }),
);

export type TipoErroFerramenta = "ESCOPO" | "ARGUMENTO" | "DESCONHECIDA" | "NAO_ENCONTRADO";

export type SaidaFerramenta =
  | { ok: true; dados: unknown }
  | { ok: false; tipo: TipoErroFerramenta; erro: string };

export interface ContextoFerramentas {
  fonte: FonteDados;
  /** Conta do gatilho: única que o agente pode ler. */
  codparc: number;
  dataReferencia: string;
}

/** Executa uma ferramenta de leitura. entregar_plano é tratada pelo loop, não aqui. */
export async function executarFerramenta(ch: ChamadaFerramenta, ctx: ContextoFerramentas): Promise<SaidaFerramenta> {
  if (!(ch.nome in ESQUEMAS) || ch.nome === FERRAMENTA_PLANO) {
    return { ok: false, tipo: "DESCONHECIDA", erro: `ferramenta desconhecida: ${ch.nome}` };
  }
  const nome = ch.nome as Exclude<NomeFerramenta, typeof FERRAMENTA_PLANO>;
  const args = ESQUEMAS[nome].safeParse(ch.args);
  if (!args.success) {
    return { ok: false, tipo: "ARGUMENTO", erro: args.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  }
  const { codparc } = args.data;
  if (codparc !== ctx.codparc) {
    return { ok: false, tipo: "ESCOPO", erro: `fora de escopo: este agente só lê a conta ${ctx.codparc}` };
  }

  const ref = ctx.dataReferencia;
  switch (nome) {
    case "consultar_conta": {
      const conta = await ctx.fonte.conta(codparc);
      return conta ? { ok: true, dados: dadosParaPrompt(conta) } : { ok: false, tipo: "NAO_ENCONTRADO", erro: "conta não encontrada" };
    }
    case "historico_pedidos": {
      const { meses } = ArgsHistoricoPedidos.parse(ch.args);
      const pedidos = (await ctx.fonte.pedidos(codparc))
        .filter((p) => diasEntre(p.data, ref) <= meses * 31 && diasEntre(p.data, ref) >= 0)
        .sort((a, b) => a.data.localeCompare(b.data));
      return {
        ok: true,
        dados: pedidos.map((p) => ({
          numero: p.nunota,
          data: formatarData(p.data),
          valor: formatarBRL(p.valorCentavos),
          itens: p.itens,
        })),
      };
    }
    case "historico_kits": {
      const kits = await ctx.fonte.kits(codparc);
      return {
        ok: true,
        dados: kits.map((k) => ({
          periodo: k.periodo,
          disciplina: k.disciplina,
          alunos: k.alunos,
          status: k.status,
          fechamento: formatarData(k.fechamento),
        })),
      };
    }
    case "atividades_crm": {
      const { dias } = ArgsAtividadesCrm.parse(ch.args);
      const atividades = (await ctx.fonte.atividades(codparc))
        .map((a) => ({ ...a, dias_atras: diasEntre(a.data, ref) }))
        // Opt-out não expira: aparece qualquer que seja a janela pedida.
        .filter((a) => a.dias_atras >= 0 && (a.tipo === "OPT_OUT" || a.dias_atras <= dias))
        .sort((a, b) => a.dias_atras - b.dias_atras);
      return {
        ok: true,
        dados: atividades.map((a) => ({
          data: formatarData(a.data),
          dias_atras: a.dias_atras,
          tipo: a.tipo,
          resumo: a.resumo,
          vendedor: a.vendedor,
        })),
      };
    }
  }
}
