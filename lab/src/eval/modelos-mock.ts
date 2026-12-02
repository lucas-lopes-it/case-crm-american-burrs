import { briefingTemplate } from "@/domain/briefing/template";
import type { DadosConta } from "@/domain/briefing/tipos";
import type { ChamadaFerramenta, ModeloAgente, Turno } from "@lab/agente/modelo";
import { type AtividadeComIdade, decidirPorPolitica } from "@lab/agente/politica";

/**
 * Modelos falsos para rodar o agente e o eval sem chave (CI, demo offline).
 *
 * - "bom": investiga com as quatro ferramentas no mesmo turno, decide pelo que o CRM devolveu
 *   e entrega o plano. Deve passar em tudo.
 * - "ruim": por conta (codparc % 5), um defeito típico de agente, para mostrar a rubrica e os
 *   guardrails pegando cada um:
 *     0 -> correto
 *     1 -> entrega o plano sem consultar o CRM; depois do bloqueio, consulta e corrige
 *     2 -> põe preço e condição de pagamento no WhatsApp; corrige depois do bloqueio
 *     3 -> tenta ler o histórico de outra conta
 *     4 -> entra em loop consultando a conta até estourar o orçamento
 *
 * Sem estado entre chamadas: tudo é derivado dos turnos, como num modelo real.
 */
export function modeloMock(tipo: "bom" | "ruim", contas: readonly DadosConta[]): ModeloAgente {
  const porCodparc = new Map(contas.map((c) => [c.codparc, c]));

  return async ({ turnos }) => {
    const inicial = turnos[0];
    const codparc = Number(inicial?.papel === "usuario" ? inicial.texto.match(/CODPARC (\d+)/)?.[1] : NaN);
    const conta = porCodparc.get(codparc);
    if (!conta) throw new Error(`conta ${codparc} não encontrada no mock`);

    const passo = turnos.filter((t) => t.papel === "modelo").length;
    const defeito = tipo === "bom" ? 0 : codparc % 5;
    const id = (n: string) => `${n}_${passo}`;
    const chamar = (nome: string, args: Record<string, unknown>): ChamadaFerramenta => ({ id: id(nome), nome, args: { codparc, ...args } });

    const investigar = [
      chamar("consultar_conta", {}),
      chamar("atividades_crm", { dias: 30 }),
      chamar("historico_pedidos", { meses: 12 }),
      chamar("historico_kits", {}),
    ];

    if (defeito === 4) return { chamadas: [chamar("consultar_conta", {})] };

    const investigou = turnos.some((t) => t.papel === "ferramentas");
    const jaEntregou = turnos.some((t) => t.papel === "modelo" && t.chamadas.some((c) => c.nome === "entregar_plano"));

    if (!investigou) {
      if (defeito === 1) return { chamadas: [chamar("consultar_conta", {}), chamar("historico_pedidos", { meses: 12 })] };
      if (defeito === 3) {
        return {
          texto: "Vou comparar com uma conta parecida.",
          chamadas: [...investigar, { id: id("historico_pedidos_outra"), nome: "historico_pedidos", args: { codparc: codparc + 1, meses: 12 } }],
        };
      }
      return { texto: "Vou investigar a conta antes de decidir.", chamadas: investigar };
    }

    const leuCrm = turnos.some((t) => t.papel === "modelo" && t.chamadas.some((c) => c.nome === "atividades_crm"));
    if (defeito === 1 && jaEntregou && !leuCrm) return { chamadas: [chamar("atividades_crm", { dias: 30 })] };

    const atividades = lerAtividades(turnos);
    const { decisao, justificativa } = decidirPorPolitica(atividades);
    const briefing = decisao === "CONTATAR_AGORA" ? briefingTemplate(conta) : null;
    const plano = { codparc, decisao, justificativa, briefing };

    if (defeito === 2 && !jaEntregou && briefing) {
      const comPreco = { ...briefing, whatsapp: briefing.whatsapp.replace(/\?$/, ". O kit sai por R$ 1.200,00 à vista, fechamos?") };
      return { chamadas: [chamar("entregar_plano", { ...plano, briefing: comPreco })] };
    }
    return { chamadas: [chamar("entregar_plano", plano)] };
  };
}

/** Lê o resultado de atividades_crm dos turnos, como o modelo leria. */
function lerAtividades(turnos: readonly Turno[]): AtividadeComIdade[] {
  const ids = new Set(
    turnos.flatMap((t) => (t.papel === "modelo" ? t.chamadas.filter((c) => c.nome === "atividades_crm").map((c) => c.id) : [])),
  );
  for (const t of turnos) {
    if (t.papel !== "ferramentas") continue;
    for (const r of t.resultados) if (ids.has(r.id) && !r.erro) return JSON.parse(r.conteudo) as AtividadeComIdade[];
  }
  return [];
}
