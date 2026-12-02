import type { DadosConta } from "@/domain/briefing/tipos";
import { type CorFarol, entrouEmResgate } from "@/domain/farol";
import type { Gatilho } from "./tipos";

/**
 * Gatilho proativo (lab decision L2). Ninguém pede ao agente para olhar uma conta: a virada de cor no
 * snapshot diário do farol dispara o trabalho. A fila sai ordenada pela receita dos últimos 12
 * meses (o M do RFM), para o vendedor começar pela conta que mais pesa.
 */
export function detectarGatilhos(anterior: ReadonlyMap<number, CorFarol>, atuais: readonly DadosConta[]): Gatilho[] {
  return atuais
    .filter((c) => entrouEmResgate(anterior.get(c.codparc) ?? null, c.farol))
    .map((c) => ({
      codparc: c.codparc,
      cor: c.farol,
      motivo: c.farol === "PRETO" ? ("RESGATAR" as const) : ("ANTECIPAR" as const),
      valor12mCentavos: c.valor12mCentavos,
    }))
    .sort((a, b) => b.valor12mCentavos - a.valor12mCentavos || a.codparc - b.codparc);
}
