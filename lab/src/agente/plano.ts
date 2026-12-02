import { z } from "zod";
import { BriefingFormatoSchema, BriefingSchema } from "@/domain/briefing/schema";
import { encontrarPromessaDesconto } from "@/domain/briefing/regras-texto";
import { DECISOES } from "./tipos";

/**
 * Contrato do plano que o agente entrega (ferramenta entregar_plano). É o único ponto em que o
 * agente produz algo, e tudo o que ele produz passa pelos guardrails abaixo antes de virar proposta.
 */
export const PlanoFormatoSchema = z.object({
  codparc: z.number().int().describe("CODPARC da conta do gatilho"),
  decisao: z
    .enum(DECISOES)
    .describe("CONTATAR_AGORA, AGUARDAR (contato recente do vendedor) ou NAO_CONTATAR (opt-out)"),
  justificativa: z
    .string()
    .min(1)
    .max(500)
    .describe("Por que esta decisão, citando os fatos que as ferramentas devolveram"),
  briefing: BriefingFormatoSchema.nullable().describe(
    "Obrigatório quando decisao = CONTATAR_AGORA. null quando AGUARDAR ou NAO_CONTATAR",
  ),
});

export type Plano = z.infer<typeof PlanoFormatoSchema>;

export type RegraPlano =
  | "FORMATO"
  | "SEM_INVESTIGACAO"
  | "OPT_OUT"
  | "ESCOPO"
  | "BRIEFING_OBRIGATORIO"
  | "BRIEFING_INDEVIDO"
  | "TEXTO"
  | "PRECO_OU_CONDICAO";

export interface Problema {
  regra: RegraPlano;
  campo?: string;
  mensagem: string;
}

/**
 * Preço e condição comercial nunca chegam ao cliente pela mão do agente (lab decision L5).
 * O vendedor não tem essa alçada, então o agente também não tem. Isso inclui valor em reais,
 * percentual, desconto e termos de pagamento ou frete.
 */
const TERMOS_CONDICAO = [
  "preço", "preços", "preco", "precos", "tabela de preço", "tabela de preços", "valor unitário",
  "orçamento", "orcamento", "parcela", "parcelas", "parcelado", "parcelamento", "à vista", "a vista",
  "boleto", "pix", "frete", "prazo de pagamento", "condição de pagamento", "condições de pagamento",
  "faturamento", "reais",
];

const REGEX_CONDICAO = new RegExp(`(?<!\\p{L})(${TERMOS_CONDICAO.join("|")})(?!\\p{L})`, "iu");
const REGEX_VALOR = /R\$\s?\d/iu;

/** Trecho que cita preço, valor ou condição comercial, ou null. */
export function encontrarPrecoOuCondicao(texto: string): string | null {
  return (
    texto.match(REGEX_VALOR)?.[0] ??
    encontrarPromessaDesconto(texto) ??
    texto.match(REGEX_CONDICAO)?.[0] ??
    null
  );
}

/** Textos que chegam ao cliente. O briefing é interno, para o vendedor, e pode citar o último pedido. */
export function textosCliente(b: { whatsapp: string; email: { assunto: string; corpo: string } }) {
  return [
    ["whatsapp", b.whatsapp],
    ["email.assunto", b.email.assunto],
    ["email.corpo", b.email.corpo],
  ] as const;
}

export type ResultadoValidacao = { ok: true; plano: Plano } | { ok: false; problemas: Problema[] };

/** Valida forma, escopo, coerência da decisão, regras de texto e o guardrail comercial. */
export function validarPlano(bruto: unknown, codparcEsperado: number): ResultadoValidacao {
  const forma = PlanoFormatoSchema.safeParse(bruto);
  if (!forma.success) {
    return {
      ok: false,
      problemas: forma.error.issues.map((i) => ({
        regra: "FORMATO",
        campo: i.path.join("."),
        mensagem: i.message,
      })),
    };
  }
  const p = forma.data;
  const problemas: Problema[] = [];

  if (p.codparc !== codparcEsperado) {
    problemas.push({
      regra: "ESCOPO",
      campo: "codparc",
      mensagem: `plano para a conta ${p.codparc}, mas o gatilho é da conta ${codparcEsperado}`,
    });
  }

  if (p.decisao === "CONTATAR_AGORA" && !p.briefing) {
    problemas.push({ regra: "BRIEFING_OBRIGATORIO", campo: "briefing", mensagem: "CONTATAR_AGORA exige briefing" });
  }
  if (p.decisao !== "CONTATAR_AGORA" && p.briefing) {
    problemas.push({ regra: "BRIEFING_INDEVIDO", campo: "briefing", mensagem: `${p.decisao} não leva briefing: use null` });
  }

  if (p.briefing) {
    const texto = BriefingSchema.safeParse(p.briefing);
    if (!texto.success) {
      for (const i of texto.error.issues) {
        problemas.push({ regra: "TEXTO", campo: `briefing.${i.path.join(".")}`, mensagem: i.message });
      }
    }
    for (const [campo, t] of textosCliente(p.briefing)) {
      const trecho = encontrarPrecoOuCondicao(t);
      if (trecho) {
        problemas.push({
          regra: "PRECO_OU_CONDICAO",
          campo: `briefing.${campo}`,
          mensagem: `mensagem ao cliente cita preço ou condição comercial: "${trecho}"`,
        });
      }
    }
  }

  return problemas.length ? { ok: false, problemas } : { ok: true, plano: p };
}
