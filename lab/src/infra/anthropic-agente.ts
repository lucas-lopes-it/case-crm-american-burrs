import Anthropic from "@anthropic-ai/sdk";
import { ErroLLM } from "@/domain/briefing/gerar";
import type { ModeloAgente, Turno } from "@lab/agente/modelo";
import { MODELO_PADRAO } from "@/infra/anthropic";

/**
 * Adaptador da Claude API para o agente (tool use).
 *
 * - Só traduz turnos: o loop, o orçamento, o escopo e os guardrails ficam no domínio (lab decision L3).
 * - O conteúdo do assistente volta exatamente como veio (bruto), como a API exige em loops com
 *   ferramentas.
 * - Erros transitórios: o SDK tenta de novo (maxRetries 2), porque aqui cada passo é barato de
 *   repetir e o domínio já conta passos e prazo. Recusa do modelo não é retentável.
 */
export function criarModeloClaude(env: NodeJS.ProcessEnv = process.env): ModeloAgente | null {
  if (!env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2 });
  const model = env.CLAUDE_MODEL || MODELO_PADRAO;

  const paraMensagens = (turnos: readonly Turno[]): Anthropic.MessageParam[] =>
    turnos.map((t): Anthropic.MessageParam => {
      if (t.papel === "usuario") return { role: "user", content: t.texto };
      if (t.papel === "ferramentas") {
        return {
          role: "user",
          content: t.resultados.map((r) => ({
            type: "tool_result" as const,
            tool_use_id: r.id,
            content: r.conteudo,
            is_error: r.erro,
          })),
        };
      }
      if (t.bruto) return { role: "assistant", content: t.bruto as Anthropic.ContentBlockParam[] };
      return {
        role: "assistant",
        content: [
          ...(t.texto ? [{ type: "text" as const, text: t.texto }] : []),
          ...t.chamadas.map((c) => ({ type: "tool_use" as const, id: c.id, name: c.nome, input: c.args })),
        ],
      };
    });

  return async ({ system, turnos, ferramentas, signal }) => {
    try {
      const resposta = await client.messages.create(
        {
          model,
          max_tokens: 16_000,
          system,
          tools: ferramentas.map((f) => ({
            name: f.nome,
            description: f.descricao,
            input_schema: f.schema as Anthropic.Tool.InputSchema,
          })),
          messages: paraMensagens(turnos),
          output_config: { effort: "medium" },
        },
        { signal },
      );
      if (resposta.stop_reason === "refusal") throw new ErroLLM("recusa do modelo", false);

      const texto = resposta.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n");
      const chamadas = resposta.content
        .filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")
        .map((b) => ({ id: b.id, nome: b.name, args: b.input }));
      return { texto: texto || undefined, chamadas, bruto: resposta.content };
    } catch (err) {
      if (err instanceof ErroLLM) throw err;
      if (err instanceof Anthropic.APIError && typeof err.status === "number") {
        throw new ErroLLM(`API ${err.status}: ${err.message}`, err.status === 429 || err.status >= 500);
      }
      throw err;
    }
  };
}
