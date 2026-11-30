// O .xlsx da exportação: um zip válido com as partes que o Excel exige, e as
// células com o tipo certo. O zip é lido aqui mesmo (método "stored", sem
// compressão), e o CRC é conferido contra o `zlib.crc32` do Node.
import { crc32 as crc32DoNode } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32, gerarXlsx, letraDaColuna, serialDeData } from "./xlsx";

/** Nome → conteúdo de cada arquivo do zip, pelo diretório central. */
function lerZip(bytes: Uint8Array): Map<string, string> {
  const visao = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fim = bytes.length - 22;
  expect(visao.getUint32(fim, true)).toBe(0x06054b50);

  const entradas = visao.getUint16(fim + 10, true);
  let central = visao.getUint32(fim + 16, true);
  const arquivos = new Map<string, string>();
  const texto = new TextDecoder();

  for (let i = 0; i < entradas; i++) {
    expect(visao.getUint32(central, true)).toBe(0x02014b50);
    const crc = visao.getUint32(central + 16, true);
    const tamanho = visao.getUint32(central + 24, true);
    const tamanhoNome = visao.getUint16(central + 28, true);
    const local = visao.getUint32(central + 42, true);
    const nome = texto.decode(bytes.subarray(central + 46, central + 46 + tamanhoNome));

    expect(visao.getUint32(local, true)).toBe(0x04034b50);
    const inicio = local + 30 + visao.getUint16(local + 26, true);
    const dados = bytes.subarray(inicio, inicio + tamanho);
    expect(crc32DoNode(dados)).toBe(crc);

    arquivos.set(nome, texto.decode(dados));
    central += 46 + tamanhoNome;
  }

  return arquivos;
}

describe("gerarXlsx", () => {
  const arquivos = lerZip(
    gerarXlsx({
      aba: "Recursos",
      colunas: [
        { titulo: "Nome" },
        { titulo: "Valor", formato: "moeda" },
        { titulo: "Data", formato: "data" },
      ],
      linhas: [
        ["Ação & <Turismo> \"2026\"", 1500.5, "2026-03-01"],
        [null, null, null],
        ["Sem data", 0, "texto qualquer"],
      ],
    }),
  );

  it("tem as partes que o Excel exige", () => {
    expect([...arquivos.keys()].sort()).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml",
      ].sort(),
    );
  });

  const folha = arquivos.get("xl/worksheets/sheet1.xml") ?? "";

  it("escreve o cabeçalho em negrito na linha 1, com filtro e congelado", () => {
    expect(folha).toContain('<c r="A1" t="inlineStr" s="1"><is><t xml:space="preserve">Nome</t></is></c>');
    expect(folha).toContain('<autoFilter ref="A1:C4"/>');
    expect(folha).toContain('state="frozen"');
    expect(arquivos.get("xl/workbook.xml")).toContain("'Recursos'!$A$1:$C$4");
  });

  it("escapa o texto", () => {
    expect(folha).toContain("Ação &amp; &lt;Turismo&gt; &quot;2026&quot;");
  });

  it("grava moeda como número e data como data", () => {
    expect(folha).toContain('<c r="B2" s="2"><v>1500.5</v></c>');
    expect(folha).toContain(`<c r="C2" s="3"><v>${serialDeData("2026-03-01")}</v></c>`);
    expect(folha).toContain('<c r="B4" s="2"><v>0</v></c>');
  });

  it("deixa vazia a célula nula e não inventa data a partir de texto", () => {
    expect(folha).toContain('<row r="3"></row>');
    expect(folha).toContain('<c r="C4" t="inlineStr"><is><t xml:space="preserve">texto qualquer</t></is></c>');
  });
});

describe("utilitários", () => {
  it("letraDaColuna", () => {
    expect([0, 25, 26, 27, 701, 702].map(letraDaColuna)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
  });

  it("serialDeData segue o calendário do Excel, sem fuso", () => {
    expect(serialDeData("1900-03-01")).toBe(61);
    expect(serialDeData("2026-11-26")).toBe(46352);
    expect(serialDeData("26/11/2026")).toBeNull();
  });

  it("crc32 bate com o do Node", () => {
    const dados = new TextEncoder().encode("Sistema de Planejamento");
    expect(crc32(dados)).toBe(crc32DoNode(dados));
  });

  it("remove do nome da aba o que o Excel recusa", () => {
    const arquivos = lerZip(gerarXlsx({ aba: "a/b:c", colunas: [{ titulo: "X" }], linhas: [] }));
    expect(arquivos.get("xl/workbook.xml")).toContain('name="a b c"');
  });
});
