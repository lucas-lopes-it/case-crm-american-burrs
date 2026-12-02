import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface No {
  name: string;
  type: string;
  parameters: Record<string, unknown>;
}
interface Workflow {
  name: string;
  nodes: No[];
  connections: Record<string, { main: { node: string }[][] }>;
}

const arquivos = readdirSync("n8n").filter((f) => f.endsWith(".json"));
const carregar = (f: string): Workflow => JSON.parse(readFileSync(`n8n/${f}`, "utf8"));

describe("fluxos n8n sanitizados", () => {
  it("existem os dois fluxos da integração", () => {
    expect(arquivos.sort()).toEqual(["crm-para-erp-criacao-com-porteiro.json", "erp-para-crm-gestao-de-carteira.json"]);
  });

  it.each(arquivos)("%s: toda conexão aponta para um nó que existe e todo nó está ligado", (f) => {
    const w = carregar(f);
    const nomes = new Set(w.nodes.map((n) => n.name));
    expect(nomes.size).toBe(w.nodes.length);
    const destinos = new Set<string>();
    for (const [origem, c] of Object.entries(w.connections)) {
      expect(nomes.has(origem)).toBe(true);
      for (const saida of c.main) for (const d of saida) {
        expect(nomes.has(d.node)).toBe(true);
        destinos.add(d.node);
      }
    }
    const semEntrada = w.nodes.filter((n) => !destinos.has(n.name)).map((n) => n.type);
    expect(semEntrada).toHaveLength(1); // só o gatilho
    expect(semEntrada[0]).toMatch(/scheduleTrigger|webhook/);
  });

  it.each(arquivos)("%s: nenhum segredo literal", (f) => {
    const texto = readFileSync(`n8n/${f}`, "utf8");
    // credenciais só por variável de ambiente
    for (const m of texto.matchAll(/"name": "(appkey|token|username|password|Authorization)",\s*"value": "([^"]*)"/g)) {
      expect(m[2]).toMatch(/\$env\.|bearerToken/);
    }
    expect(texto).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i); // uuid de chave, token ou webhook
    expect(texto).not.toMatch(/@[a-z0-9-]+\.(com|com\.br)\b/i); // e-mail real
    expect(texto).not.toMatch(/webhookId|instanceId/);
  });

  it("o porteiro só vincula quando o parceiro já existe", () => {
    const w = carregar("crm-para-erp-criacao-com-porteiro.json");
    const [existe, naoExiste] = w.connections["Ja existe?"]!.main;
    expect(existe!.map((d) => d.node)).toEqual(["Apenas vincular"]);
    expect(naoExiste!.map((d) => d.node)).toEqual(["Criar parceiro"]);
    const vincular = JSON.stringify(w.nodes.find((n) => n.name === "Apenas vincular")!.parameters);
    expect(vincular).toContain("AD_IDCRM");
    for (const campo of ["NOMEPARC", "TELEFONE", "CEP", "RAZAOSOCIAL"]) expect(vincular).not.toContain(campo);
  });

  it("o delta olha 30 minutos para trás e o job roda a cada 15", () => {
    const w = carregar("erp-para-crm-gestao-de-carteira.json");
    expect(JSON.stringify(w.nodes[0]!.parameters)).toContain('"minutesInterval":15');
    expect(JSON.stringify(w.nodes.find((n) => n.name === "Buscar alterados")!.parameters)).toContain("SYSDATE - (30/1440)");
  });
});
