import { describe, expect, it } from "vitest";
import {
  inicioJanelaDelta,
  mapearDono,
  normalizarDocumento,
  planejarEscritaErp,
  rotaUpsert,
} from "@/domain/sincronizacao";

describe("documento e rota do upsert", () => {
  it("normaliza pontuação e trata vazio ou zeros como ausente", () => {
    expect(normalizarDocumento("12.345.678/0001-90")).toBe("12345678000190");
    expect(normalizarDocumento("000.000.000-00")).toBeNull();
    expect(normalizarDocumento("")).toBeNull();
    expect(normalizarDocumento(null)).toBeNull();
  });

  it("CPF vai para pessoas, CNPJ para empresas, sem documento é pulado", () => {
    expect(rotaUpsert("12345678901")).toBe("people");
    expect(rotaUpsert("12345678000190")).toBe("organizations");
    expect(rotaUpsert("12345678000190", "F")).toBe("people");
    expect(rotaUpsert(null)).toBeNull();
  });
});

describe("dono da carteira", () => {
  const vendedores = [
    { codvend: 10, email: "Carlos@empresa.test " },
    { codvend: 20, email: null },
    { codvend: 30, email: "saiu@empresa.test" },
  ];
  const usuarios = [
    { id: 501, email: "carlos@empresa.test" },
    { id: 999, email: "admin@empresa.test" },
  ];

  it("casa vendedor do ERP com usuário do CRM pelo e-mail, sem diferenciar maiúsculas", () => {
    expect(mapearDono(10, vendedores, usuarios, 999)).toEqual({ donoId: 501, origem: "VENDEDOR" });
  });

  it("sem e-mail, sem usuário correspondente ou sem vendedor: cai no usuário padrão", () => {
    for (const codvend of [20, 30, 77, null]) {
      expect(mapearDono(codvend, vendedores, usuarios, 999)).toEqual({ donoId: 999, origem: "PADRAO" });
    }
  });
});

describe("janela do delta", () => {
  it("olha 30 minutos para trás, o dobro do intervalo do job", () => {
    const agora = new Date("2026-02-10T12:00:00Z");
    expect(inicioJanelaDelta(agora).toISOString()).toBe("2026-02-10T11:30:00.000Z");
  });
});

describe("porteiro do ERP", () => {
  const dadosDoCrm = { nomeparc: "Nome digitado no CRM", telefone: "000", endereco: "Rua errada" };

  it("parceiro que já existe só recebe o vínculo: nenhum dado cadastral é escrito", () => {
    const escrita = planejarEscritaErp({ codparc: 500 }, "crm-1", dadosDoCrm);
    expect(escrita).toEqual({ acao: "VINCULAR", codparc: 500, campos: { id_crm: "crm-1" } });
    expect(Object.keys(escrita.campos)).toEqual(["id_crm"]);
  });

  it("parceiro que não existe é criado com os dados do CRM e o vínculo", () => {
    const escrita = planejarEscritaErp(null, "crm-2", dadosDoCrm);
    expect(escrita.acao).toBe("CRIAR");
    expect(escrita.campos).toMatchObject({ nomeparc: "Nome digitado no CRM", id_crm: "crm-2" });
  });
});
