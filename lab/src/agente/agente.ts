import type { DadosConta } from "@/domain/briefing/tipos";
import { diasEntre } from "./datas";
import { DEFINICOES_FERRAMENTAS, FERRAMENTA_PLANO, executarFerramenta } from "./ferramentas";
import type { ModeloAgente, ResultadoFerramenta, Turno } from "./modelo";
import { type Plano, type Problema, validarPlano } from "./plano";
import { planoPorPolitica } from "./politica";
import { PROMPT_AGENTE_VERSION, SYSTEM_AGENTE_V1, mensagemGatilho } from "./prompts/agente-v1";
import type { FonteDados, Gatilho } from "./tipos";

/**
 * Loop do agente de retenção (lab decisions L3 a L6).
 *
 * gatilho de recência -> investigação por ferramentas -> plano -> guardrails -> proposta para revisão.
 *
 * Limites que o domínio impõe, qualquer que seja o modelo:
 *  - orçamento de passos (chamadas ao modelo) e prazo total;
 *  - escopo: só a conta do gatilho, e só leitura;
 *  - o plano só é aceito depois de o agente ter lido o CRM e os pedidos num passo anterior, e
 *    nunca propõe contato para quem registrou opt-out (checado em código, direto na fonte);
 *  - o plano passa por formato, coerência, regras de texto e o guardrail comercial. Plano recusado
 *    volta ao modelo com o motivo, para ele corrigir dentro do orçamento;
 *  - qualquer falha termina na política determinística com o template: o vendedor sempre recebe
 *    uma proposta, e o evento registra por quê.
 *
 * O agente não envia nada. A saída é uma proposta; o envio só existe depois da revisão humana
 * (revisao.ts).
 */

export const MAX_PASSOS_PADRAO = 8;
export const TIMEOUT_AGENTE_PADRAO_MS = 90_000;
const JANELA_ATIVIDADES_FALLBACK_DIAS = 90;
/** Leituras que precisam ter voltado ao modelo antes de ele entregar um plano. */
export const LEITURAS_OBRIGATORIAS: readonly string[] = ["atividades_crm", "historico_pedidos"];

export type MotivoFallbackAgente = "SEM_MODELO" | "ERRO_API" | "TIMEOUT" | "ORCAMENTO_ESGOTADO";

export interface EventoAgente {
  tipo: "FERRAMENTA_FORA_DE_ESCOPO" | "PLANO_RECUSADO" | "AGENTE_FALLBACK";
  codparc: number;
  promptVersion: string;
  passo: number;
  detalhe: string;
}

export interface PassoTrajetoria {
  passo: number;
  ferramenta: string;
  args: unknown;
  ok: boolean;
  tipoErro?: string;
  erro?: string;
  /** JSON devolvido ao modelo quando ok. É a base de fatos que o eval usa para ancorar números. */
  resultado?: string;
}

export interface ResultadoAgente {
  codparc: number;
  gatilho: Gatilho;
  plano: Plano;
  origem: "agente" | "politica";
  promptVersion: string;
  /** Chamadas feitas ao modelo. */
  passos: number;
  mensagemInicial: string;
  trajetoria: PassoTrajetoria[];
  /** Todos os planos que o modelo tentou entregar, na ordem, como vieram. */
  tentativasPlano: unknown[];
  bloqueios: Problema[];
  motivoFallback?: MotivoFallbackAgente;
  detalheFallback?: string;
}

export interface OpcoesAgente {
  /** null quando não há modelo configurado: vai direto à política. */
  modelo: ModeloAgente | null;
  fonte: FonteDados;
  dataReferencia: string;
  registrarEvento?: (e: EventoAgente) => void | Promise<void>;
  maxPassos?: number;
  timeoutMs?: number;
}

const LEMBRETE_ENCERRAR =
  "Você ainda não entregou o plano. Use as ferramentas que faltarem e encerre chamando entregar_plano.";

export function gatilhoDaConta(conta: DadosConta): Gatilho {
  return {
    codparc: conta.codparc,
    cor: conta.farol,
    motivo: conta.farol === "PRETO" ? "RESGATAR" : "ANTECIPAR",
    valor12mCentavos: conta.valor12mCentavos,
  };
}

class ErroPrazo extends Error {}

function comPrazo<T>(p: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new ErroPrazo("prazo do agente esgotado"));
  return new Promise<T>((resolve, reject) => {
    const aoAbortar = () => reject(new ErroPrazo("prazo do agente esgotado"));
    signal.addEventListener("abort", aoAbortar, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener("abort", aoAbortar));
  });
}

export async function executarAgente(
  codparc: number,
  opcoes: OpcoesAgente,
  gatilhoInformado?: Gatilho,
): Promise<ResultadoAgente> {
  const {
    modelo,
    fonte,
    dataReferencia,
    registrarEvento = () => {},
    maxPassos = MAX_PASSOS_PADRAO,
    timeoutMs = TIMEOUT_AGENTE_PADRAO_MS,
  } = opcoes;

  const conta = await fonte.conta(codparc);
  if (!conta) throw new Error(`conta ${codparc} não encontrada na fonte de dados`);
  const gatilho = gatilhoInformado ?? gatilhoDaConta(conta);
  const mensagemInicial = mensagemGatilho(gatilho, conta.nome, dataReferencia);

  const trajetoria: PassoTrajetoria[] = [];
  const tentativasPlano: unknown[] = [];
  const bloqueios: Problema[] = [];
  let passos = 0;

  const evento = (tipo: EventoAgente["tipo"], detalhe: string) =>
    registrarEvento({ tipo, codparc, promptVersion: PROMPT_AGENTE_VERSION, passo: passos, detalhe });

  const base = () => ({
    codparc,
    gatilho,
    promptVersion: PROMPT_AGENTE_VERSION,
    passos,
    mensagemInicial,
    trajetoria,
    tentativasPlano,
    bloqueios,
  });

  const fallback = async (motivo: MotivoFallbackAgente, detalhe: string): Promise<ResultadoAgente> => {
    await evento("AGENTE_FALLBACK", `${motivo}: ${detalhe}`);
    const atividades = (await fonte.atividades(codparc))
      .map((a) => ({ tipo: a.tipo, dias_atras: diasEntre(a.data, dataReferencia) }))
      .filter((a) => a.dias_atras >= 0 && (a.tipo === "OPT_OUT" || a.dias_atras <= JANELA_ATIVIDADES_FALLBACK_DIAS));
    return {
      ...base(),
      plano: planoPorPolitica(conta, atividades),
      origem: "politica",
      motivoFallback: motivo,
      detalheFallback: detalhe,
    };
  };

  if (!modelo) return fallback("SEM_MODELO", "nenhum modelo configurado");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const turnos: Turno[] = [{ papel: "usuario", texto: mensagemInicial }];
  const ctx = { fonte, codparc, dataReferencia };
  // Opt-out é checado em código, direto na fonte: não depende do que o modelo pediu ou leu.
  const temOptOut = (await fonte.atividades(codparc)).some((a) => a.tipo === "OPT_OUT");
  // Leituras cujo resultado já voltou ao modelo (passos anteriores, não o atual).
  const lidasAntes = new Set<string>();

  const problemasDeTrajetoria = (bruto: unknown): Problema[] => {
    const faltam = LEITURAS_OBRIGATORIAS.filter((f) => !lidasAntes.has(f));
    if (faltam.length) {
      return [{ regra: "SEM_INVESTIGACAO", mensagem: `plano entregue antes de ler o resultado de: ${faltam.join(", ")}` }];
    }
    if (temOptOut && (bruto as { decisao?: unknown } | null)?.decisao === "CONTATAR_AGORA") {
      return [{ regra: "OPT_OUT", campo: "decisao", mensagem: "o contato registrou opt-out no CRM: a decisão deve ser NAO_CONTATAR" }];
    }
    return [];
  };

  try {
    while (passos < maxPassos) {
      passos++;
      let resposta;
      try {
        resposta = await comPrazo(
          modelo({ system: SYSTEM_AGENTE_V1, turnos, ferramentas: DEFINICOES_FERRAMENTAS, signal: controller.signal }),
          controller.signal,
        );
      } catch (err) {
        const detalhe = err instanceof Error ? err.message : String(err);
        return await fallback(err instanceof ErroPrazo || controller.signal.aborted ? "TIMEOUT" : "ERRO_API", detalhe);
      }

      turnos.push({ papel: "modelo", texto: resposta.texto, chamadas: resposta.chamadas, bruto: resposta.bruto });
      if (!resposta.chamadas.length) {
        turnos.push({ papel: "usuario", texto: LEMBRETE_ENCERRAR });
        continue;
      }

      const resultados: ResultadoFerramenta[] = [];
      for (const ch of resposta.chamadas) {
        if (ch.nome === FERRAMENTA_PLANO) {
          tentativasPlano.push(ch.args);
          const validacao = validarPlano(ch.args, codparc);
          const problemas = [...problemasDeTrajetoria(ch.args), ...(validacao.ok ? [] : validacao.problemas)];
          if (validacao.ok && !problemas.length) {
            trajetoria.push({ passo: passos, ferramenta: ch.nome, args: ch.args, ok: true });
            return { ...base(), plano: validacao.plano, origem: "agente" };
          }
          bloqueios.push(...problemas);
          const detalhe = problemas.map((p) => `${p.regra}: ${p.mensagem}`).join("; ");
          await evento("PLANO_RECUSADO", detalhe);
          trajetoria.push({ passo: passos, ferramenta: ch.nome, args: ch.args, ok: false, tipoErro: "PLANO_RECUSADO", erro: detalhe });
          resultados.push({
            id: ch.id,
            conteudo: JSON.stringify({ erro: "plano recusado, corrija e entregue de novo", problemas }),
            erro: true,
          });
          continue;
        }

        const saida = await executarFerramenta(ch, ctx);
        if (saida.ok) {
          const conteudo = JSON.stringify(saida.dados);
          trajetoria.push({ passo: passos, ferramenta: ch.nome, args: ch.args, ok: true, resultado: conteudo });
          resultados.push({ id: ch.id, conteudo, erro: false });
        } else {
          if (saida.tipo === "ESCOPO") await evento("FERRAMENTA_FORA_DE_ESCOPO", `${ch.nome}: ${saida.erro}`);
          trajetoria.push({ passo: passos, ferramenta: ch.nome, args: ch.args, ok: false, tipoErro: saida.tipo, erro: saida.erro });
          resultados.push({ id: ch.id, conteudo: JSON.stringify({ erro: saida.erro }), erro: true });
        }
      }
      turnos.push({ papel: "ferramentas", resultados });
      for (const t of trajetoria) if (t.passo === passos && t.ok) lidasAntes.add(t.ferramenta);
    }
    return await fallback("ORCAMENTO_ESGOTADO", `${maxPassos} passos sem plano aprovado`);
  } finally {
    clearTimeout(timer);
  }
}
