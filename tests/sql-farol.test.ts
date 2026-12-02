import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import type { DadosConta } from "@/domain/briefing/tipos";
import { classificarFarol } from "@/domain/farol";

/**
 * Paridade entre a regra do farol em SQL (sql/02_farol_rfm.sql) e em TypeScript (decision A5).
 * Roda em um Postgres embutido, sem serviço externo.
 */
const contas: DadosConta[] = JSON.parse(readFileSync("evals/fixtures/contas.json", "utf8"));
const erp: { contas: Record<string, { pedidos: { nunota: number; data: string; valorCentavos: number }[] }> } = JSON.parse(
  readFileSync("evals/fixtures/erp.json", "utf8"),
);

// dias = referência - última compra + 1, então as fixtures (61 dias para 06/08) valem em 05/10.
const REF = "2026-10-05";
const db = new PGlite();

interface Linha {
  codparc: number;
  dias_ultima_compra: number;
  farol: string;
  vlr_ultima_compra: string | number;
  fat_12m: string | number;
  fat_12m_anterior: string | number;
  qtd_pedidos_12m: number;
  ciclo_compra_dias: number | null;
  acumulado_ano: string | number;
}
const farol = async (ref = REF) => (await db.query<Linha>("select * from erp.farol_rfm($1::date) order by codparc", [ref])).rows;

beforeAll(async () => {
  await db.exec(readFileSync("sql/01_schema.sql", "utf8"));
  await db.exec(readFileSync("sql/02_farol_rfm.sql", "utf8"));
  for (const c of contas) {
    await db.query("insert into erp.parceiro (codparc, nomeparc, cidade, uf) values ($1, $2, $3, $4)", [c.codparc, c.nome, c.cidade, c.uf]);
    for (const p of erp.contas[String(c.codparc)]?.pedidos ?? []) {
      await db.query("insert into erp.nota_faturada (nunota, codparc, dtneg, vlrnota_centavos) values ($1, $2, $3::date, $4)", [
        p.nunota + c.codparc * 100_000,
        c.codparc,
        p.data,
        p.valorCentavos,
      ]);
    }
  }
});

describe("farol em SQL", () => {
  it("dias e cor batem com as 20 contas e com a regra em TypeScript", async () => {
    const linhas = await farol();
    expect(linhas).toHaveLength(contas.length);
    for (const c of contas) {
      const l = linhas.find((x) => x.codparc === c.codparc)!;
      expect(l.dias_ultima_compra).toBe(c.diasSemCompra);
      expect(l.farol).toBe(c.farol);
      expect(l.farol).toBe(classificarFarol(l.dias_ultima_compra));
      expect(Number(l.vlr_ultima_compra)).toBe(c.ultimoPedido!.valorCentavos);
    }
  });

  it("paridade nas bordas: compra hoje é dia 1, sem compra é 0 e roxo", async () => {
    const bordas = [1, 30, 31, 60, 61, 90, 91, 120, 121, 400];
    await db.query("insert into erp.parceiro (codparc, nomeparc) values (9000, 'Sem compra')");
    for (const [i, dias] of bordas.entries()) {
      const codparc = 9001 + i;
      await db.query("insert into erp.parceiro (codparc, nomeparc) values ($1, $2)", [codparc, `Borda ${dias}`]);
      await db.query(
        "insert into erp.nota_faturada (nunota, codparc, dtneg, vlrnota_centavos) values ($1, $2, $3::date - ($4::int - 1), 1000)",
        [900_000 + i, codparc, REF, dias],
      );
    }
    const linhas = await farol();
    const semCompra = linhas.find((l) => l.codparc === 9000)!;
    expect(semCompra).toMatchObject({ dias_ultima_compra: 0, farol: "ROXO", ciclo_compra_dias: null });
    for (const [i, dias] of bordas.entries()) {
      const l = linhas.find((x) => x.codparc === 9001 + i)!;
      expect(l.dias_ultima_compra).toBe(dias);
      expect(l.farol).toBe(classificarFarol(dias));
    }
  });

  it("frequência, valor, ciclo e ano contra ano", async () => {
    await db.query("insert into erp.parceiro (codparc, nomeparc) values (9500, 'RFM')");
    const notas: [number, string, number][] = [
      [950_001, "2025-03-10", 1000], // 12 meses anteriores e ano anterior
      [950_002, "2026-01-10", 2000],
      [950_003, "2026-04-10", 3000],
      [950_004, "2026-07-09", 4000],
      [950_005, "2026-07-09", 500], // segunda nota no mesmo dia: entra no valor da última compra
    ];
    for (const [nunota, data, valor] of notas) {
      await db.query("insert into erp.nota_faturada (nunota, codparc, dtneg, vlrnota_centavos) values ($1, 9500, $2::date, $3)", [nunota, data, valor]);
    }
    const l = (await farol()).find((x) => x.codparc === 9500)!;
    expect(Number(l.vlr_ultima_compra)).toBe(4500);
    expect(Number(l.fat_12m)).toBe(9500);
    expect(Number(l.fat_12m_anterior)).toBe(1000);
    expect(l.qtd_pedidos_12m).toBe(4);
    expect(Number(l.acumulado_ano)).toBe(9500);
    // datas distintas: 10/03/25, 10/01/26, 10/04/26, 09/07/26 -> intervalos 306, 90, 90 -> média 162
    expect(l.ciclo_compra_dias).toBe(162);
    expect(l.dias_ultima_compra).toBe(89);
    expect(l.farol).toBe("VERMELHO");
  });

  it("parceiro inativo fica fora do farol", async () => {
    await db.query("insert into erp.parceiro (codparc, nomeparc, ativo) values (9600, 'Inativo', false)");
    expect((await farol()).some((l) => l.codparc === 9600)).toBe(false);
  });
});
