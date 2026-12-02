import { readFileSync } from "node:fs";
import type { DadosConta } from "@/domain/briefing/tipos";
import type { CorFarol } from "@/domain/farol";
import type { AtividadeCrm, Decisao, FonteDados, KitPeriodo, Pedido } from "@lab/agente/tipos";

/**
 * Adaptador da porta FonteDados sobre as fixtures fictícias (evals/fixtures). Na fase 2 o mesmo
 * contrato é implementado sobre o Postgres que simula o Sankhya; o agente não muda.
 */
export interface BaseFicticia {
  dataReferencia: string;
  contas: Record<string, { pedidos: Pedido[]; kits: KitPeriodo[]; atividades: AtividadeCrm[] }>;
  /** Decisão esperada por conta, definida na criação da fixture pela regra de contato. Gabarito do eval. */
  esperado: Record<string, Decisao>;
  /** Cor do farol no snapshot do dia anterior, para o ciclo diário detectar as viradas. */
  farolAnterior: Record<string, CorFarol>;
}

export function carregarBaseFicticia(dir = "evals/fixtures"): { contas: DadosConta[]; base: BaseFicticia } {
  const contas: DadosConta[] = JSON.parse(readFileSync(`${dir}/contas.json`, "utf8"));
  const base: BaseFicticia = JSON.parse(readFileSync(`${dir}/erp.json`, "utf8"));
  return { contas, base };
}

export function fonteFicticia(contas: readonly DadosConta[], base: BaseFicticia): FonteDados {
  const porCodparc = new Map(contas.map((c) => [c.codparc, c]));
  const extra = (codparc: number) => base.contas[String(codparc)];
  return {
    conta: async (codparc) => porCodparc.get(codparc) ?? null,
    pedidos: async (codparc) => extra(codparc)?.pedidos ?? [],
    kits: async (codparc) => extra(codparc)?.kits ?? [],
    atividades: async (codparc) => extra(codparc)?.atividades ?? [],
  };
}

export function farolAnterior(base: BaseFicticia): Map<number, CorFarol> {
  return new Map(Object.entries(base.farolAnterior).map(([k, v]) => [Number(k), v]));
}
