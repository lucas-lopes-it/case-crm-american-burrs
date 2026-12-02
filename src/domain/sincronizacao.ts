/**
 * Regras da integração entre ERP e CRM, em código testável (docs/DECISIONS.md, A11 a A13).
 *
 * Em produção estas regras rodavam em nós de código do n8n. Aqui são funções puras, e os fluxos
 * sanitizados em n8n/ carregam a mesma lógica.
 */

/** Só dígitos. Vazio ou tudo zero vira null: sem documento não há chave para o upsert no CRM. */
export function normalizarDocumento(bruto: string | null | undefined): string | null {
  const digitos = String(bruto ?? "").replace(/\D/g, "");
  return digitos === "" || /^0+$/.test(digitos) ? null : digitos;
}

export type RotaCrm = "people" | "organizations";

/** CPF (11 dígitos) ou pessoa física vai para pessoas; o resto vai para empresas. Sem documento, pula. */
export function rotaUpsert(documento: string | null, tipoPessoa?: string | null): RotaCrm | null {
  if (!documento) return null;
  return documento.length === 11 || tipoPessoa === "F" ? "people" : "organizations";
}

export interface VendedorErp {
  codvend: number;
  email: string | null;
}
export interface UsuarioCrm {
  id: number;
  email: string | null;
}

export interface DonoCarteira {
  donoId: number;
  origem: "VENDEDOR" | "PADRAO";
}

/**
 * Dono da carteira no CRM: o vendedor do ERP é casado com o usuário do CRM pelo e-mail.
 * Sem correspondência (vendedor saiu, cadastro errado), a conta vai para o usuário padrão,
 * que redistribui depois. Nenhum cliente fica sem dono e nenhum se perde.
 */
export function mapearDono(
  codvend: number | null,
  vendedores: readonly VendedorErp[],
  usuarios: readonly UsuarioCrm[],
  idPadrao: number,
): DonoCarteira {
  const email = vendedores.find((v) => v.codvend === codvend)?.email?.trim().toLowerCase();
  const usuario = email ? usuarios.find((u) => u.email?.trim().toLowerCase() === email) : undefined;
  return usuario ? { donoId: usuario.id, origem: "VENDEDOR" } : { donoId: idPadrao, origem: "PADRAO" };
}

export const INTERVALO_SYNC_MIN = 15;
export const JANELA_DELTA_MIN = 30;

/**
 * Início da janela de busca do delta. O job roda a cada 15 minutos e olha 30 para trás: a
 * sobreposição cobre atraso de processamento, e o upsert torna a repetição inofensiva.
 */
export function inicioJanelaDelta(agora: Date, janelaMin = JANELA_DELTA_MIN): Date {
  return new Date(agora.getTime() - janelaMin * 60_000);
}

export interface ParceiroErp {
  codparc: number;
}

export type EscritaErp =
  | { acao: "VINCULAR"; codparc: number; campos: { id_crm: string } }
  | { acao: "CRIAR"; campos: Record<string, unknown> & { id_crm: string } };

/**
 * O porteiro: o ERP é a fonte da verdade e o CRM nunca sobrescreve nem duplica um cadastro.
 * Se o documento já existe no ERP, a integração só grava o vínculo com o CRM. Só cria quando
 * o parceiro realmente não existe.
 */
export function planejarEscritaErp(
  existente: ParceiroErp | null,
  idCrm: string,
  dadosDoCrm: Record<string, unknown>,
): EscritaErp {
  if (existente) return { acao: "VINCULAR", codparc: existente.codparc, campos: { id_crm: idCrm } };
  return { acao: "CRIAR", campos: { ...dadosDoCrm, id_crm: idCrm } };
}
