// Gerador de planilha Excel (.xlsx) para a exportação das tabelas da gestão
// de usuários e da gestão de recursos.
//
// Escrito aqui, sem biblioteca, porque o que se exporta é uma aba só, com
// cabeçalho e linhas: o .xlsx mínimo que o Excel abre são seis arquivos XML
// dentro de um zip. Um zip sem compressão ("stored") só pede o CRC32 de cada
// arquivo, então nada aqui depende de Node: a mesma função roda no servidor
// (rota de exportação de usuários) e no navegador (lista de recursos, que já
// está inteira na tela).
//
// As células guardam o tipo certo - texto, número com formato de moeda, data
// como data -, para quem abre a planilha conseguir somar e ordenar.

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export type FormatoColuna = "texto" | "moeda" | "data";

export interface ColunaPlanilha {
  titulo: string;
  /** Largura em caracteres. */
  largura?: number;
  /** "texto" por padrão. "data" espera o valor como "AAAA-MM-DD". */
  formato?: FormatoColuna;
}

/** `null` ou `""` = célula vazia. */
export type CelulaPlanilha = string | number | null;

export interface Planilha {
  /** Nome da aba. */
  aba: string;
  colunas: ColunaPlanilha[];
  linhas: CelulaPlanilha[][];
}

// Índices de `cellXfs` em `styles.xml`.
const ESTILO = { padrao: 0, cabecalho: 1, moeda: 2, data: 3 } as const;

const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";
const CABECALHO_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Gera os bytes do .xlsx. */
export function gerarXlsx(planilha: Planilha): Uint8Array<ArrayBuffer> {
  const aba = nomeDeAba(planilha.aba);
  const ultimaColuna = letraDaColuna(Math.max(planilha.colunas.length, 1) - 1);
  const ultimaLinha = planilha.linhas.length + 1;
  const intervalo = `A1:${ultimaColuna}${ultimaLinha}`;

  const texto = new TextEncoder();
  return zipar([
    ["[Content_Types].xml", texto.encode(tiposDeConteudo())],
    ["_rels/.rels", texto.encode(relacoesDoPacote())],
    ["xl/workbook.xml", texto.encode(pastaDeTrabalho(aba, intervalo))],
    ["xl/_rels/workbook.xml.rels", texto.encode(relacoesDaPasta())],
    ["xl/styles.xml", texto.encode(estilos())],
    ["xl/worksheets/sheet1.xml", texto.encode(folha(planilha, intervalo))],
  ]);
}

// ---------------------------------------------------------------------------
// Partes XML

function tiposDeConteudo(): string {
  const tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return (
    CABECALHO_XML +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    `<Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${tipo}.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>` +
    "</Types>"
  );
}

function relacoesDoPacote(): string {
  return (
    CABECALHO_XML +
    `<Relationships xmlns="${NS_PKG_REL}">` +
    `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>` +
    "</Relationships>"
  );
}

function pastaDeTrabalho(aba: string, intervalo: string): string {
  // O nome definido do filtro é o que o próprio Excel grava junto do
  // `autoFilter`; sem ele, algumas versões pedem para "reparar" o arquivo.
  const referencia = `'${aba.replace(/'/g, "''")}'!${absoluto(intervalo)}`;
  return (
    CABECALHO_XML +
    `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    `<sheets><sheet name="${escapar(aba)}" sheetId="1" r:id="rId1"/></sheets>` +
    "<definedNames>" +
    `<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${escapar(referencia)}</definedName>` +
    "</definedNames>" +
    "</workbook>"
  );
}

function relacoesDaPasta(): string {
  return (
    CABECALHO_XML +
    `<Relationships xmlns="${NS_PKG_REL}">` +
    `<Relationship Id="rId1" Type="${NS_REL}/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="${NS_REL}/styles" Target="styles.xml"/>` +
    "</Relationships>"
  );
}

function estilos(): string {
  // Os códigos de formato usam sempre "." decimal e "," de milhar; o Excel
  // mostra com os separadores do idioma de quem abre.
  return (
    CABECALHO_XML +
    `<styleSheet xmlns="${NS_MAIN}">` +
    '<numFmts count="2">' +
    '<numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/>' +
    '<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/>' +
    "</numFmts>" +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
    "</fonts>" +
    // As duas primeiras fills são reservadas pela especificação.
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="4">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    "</cellXfs>" +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    "</styleSheet>"
  );
}

function folha(planilha: Planilha, intervalo: string): string {
  const colunas = planilha.colunas
    .map((coluna, indice) => {
      const largura = coluna.largura ?? Math.max(10, coluna.titulo.length + 2);
      return `<col min="${indice + 1}" max="${indice + 1}" width="${largura}" customWidth="1"/>`;
    })
    .join("");

  const cabecalho = linhaXml(
    1,
    planilha.colunas.map((coluna, indice) => celulaTexto(`${letraDaColuna(indice)}1`, coluna.titulo, ESTILO.cabecalho)),
  );

  const linhas = planilha.linhas.map((linha, indiceLinha) => {
    const numero = indiceLinha + 2;
    return linhaXml(
      numero,
      planilha.colunas.map((coluna, indiceColuna) =>
        celula(`${letraDaColuna(indiceColuna)}${numero}`, linha[indiceColuna] ?? null, coluna.formato ?? "texto"),
      ),
    );
  });

  return (
    CABECALHO_XML +
    `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    `<dimension ref="${intervalo}"/>` +
    // Cabeçalho congelado: continua à vista ao rolar a lista.
    '<sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    "</sheetView></sheetViews>" +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    (colunas ? `<cols>${colunas}</cols>` : "") +
    `<sheetData>${cabecalho}${linhas.join("")}</sheetData>` +
    `<autoFilter ref="${intervalo}"/>` +
    "</worksheet>"
  );
}

function linhaXml(numero: number, celulas: string[]): string {
  return `<row r="${numero}">${celulas.join("")}</row>`;
}

function celula(referencia: string, valor: CelulaPlanilha, formato: FormatoColuna): string {
  if (valor === null || valor === "") {
    return "";
  }

  if (formato === "moeda" && typeof valor === "number" && Number.isFinite(valor)) {
    return `<c r="${referencia}" s="${ESTILO.moeda}"><v>${valor}</v></c>`;
  }

  if (formato === "data" && typeof valor === "string") {
    const serial = serialDeData(valor);
    if (serial !== null) {
      return `<c r="${referencia}" s="${ESTILO.data}"><v>${serial}</v></c>`;
    }
  }

  if (typeof valor === "number" && Number.isFinite(valor)) {
    return `<c r="${referencia}"><v>${valor}</v></c>`;
  }

  return celulaTexto(referencia, String(valor), ESTILO.padrao);
}

function celulaTexto(referencia: string, texto: string, estilo: number): string {
  const s = estilo === ESTILO.padrao ? "" : ` s="${estilo}"`;
  return `<c r="${referencia}" t="inlineStr"${s}><is><t xml:space="preserve">${escapar(texto)}</t></is></c>`;
}

// ---------------------------------------------------------------------------
// Utilitários

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function letraDaColuna(indice: number): string {
  let letras = "";
  let resto = indice + 1;
  while (resto > 0) {
    const posicao = (resto - 1) % 26;
    letras = String.fromCharCode(65 + posicao) + letras;
    resto = Math.floor((resto - 1) / 26);
  }
  return letras;
}

/**
 * "AAAA-MM-DD" → número de série de data do Excel (dias desde 30/12/1899),
 * contado em UTC para o fuso de quem gera não mudar o dia. `null` se o texto
 * não for uma data.
 */
export function serialDeData(data: string): number | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!partes) return null;
  const [, ano, mes, dia] = partes.map(Number);
  const instante = Date.UTC(ano, mes - 1, dia);
  if (Number.isNaN(instante)) return null;
  return Math.round((instante - Date.UTC(1899, 11, 30)) / 86_400_000);
}

/**
 * Nome de aba aceito pelo Excel: até 31 caracteres e sem `[]:*?/\`.
 */
function nomeDeAba(nome: string): string {
  const limpo = nome.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31);
  return limpo || "Planilha";
}

/** "A1:D10" → "$A$1:$D$10". */
function absoluto(intervalo: string): string {
  return intervalo.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
}

// Caracteres de controle não cabem em XML 1.0 (fora tab, LF e CR): um nome
// colado com um deles corromperia o arquivo inteiro.
const CONTROLE_INVALIDO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

function escapar(texto: string): string {
  return texto
    .replace(CONTROLE_INVALIDO, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------------------------------------------------------------------------
// Zip sem compressão (método 0, "stored")

const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

export function crc32(dados: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of dados) {
    crc = TABELA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// 01/01/1980 00:00 no formato de data do DOS: data fixa, para o mesmo
// conteúdo gerar sempre os mesmos bytes.
const DATA_DOS = (0 << 9) | (1 << 5) | 1;
const HORA_DOS = 0;
// Bit 11: nomes em UTF-8.
const FLAGS = 0x0800;

function zipar(arquivos: [string, Uint8Array][]): Uint8Array<ArrayBuffer> {
  const texto = new TextEncoder();
  const locais: Uint8Array[] = [];
  const centrais: Uint8Array[] = [];
  let deslocamento = 0;

  for (const [nome, dados] of arquivos) {
    const nomeBytes = texto.encode(nome);
    const crc = crc32(dados);

    const local = new Uint8Array(30 + nomeBytes.length);
    const vl = new DataView(local.buffer);
    vl.setUint32(0, 0x04034b50, true);
    vl.setUint16(4, 20, true);
    vl.setUint16(6, FLAGS, true);
    vl.setUint16(8, 0, true);
    vl.setUint16(10, HORA_DOS, true);
    vl.setUint16(12, DATA_DOS, true);
    vl.setUint32(14, crc, true);
    vl.setUint32(18, dados.length, true);
    vl.setUint32(22, dados.length, true);
    vl.setUint16(26, nomeBytes.length, true);
    vl.setUint16(28, 0, true);
    local.set(nomeBytes, 30);

    const central = new Uint8Array(46 + nomeBytes.length);
    const vc = new DataView(central.buffer);
    vc.setUint32(0, 0x02014b50, true);
    vc.setUint16(4, 20, true);
    vc.setUint16(6, 20, true);
    vc.setUint16(8, FLAGS, true);
    vc.setUint16(10, 0, true);
    vc.setUint16(12, HORA_DOS, true);
    vc.setUint16(14, DATA_DOS, true);
    vc.setUint32(16, crc, true);
    vc.setUint32(20, dados.length, true);
    vc.setUint32(24, dados.length, true);
    vc.setUint16(28, nomeBytes.length, true);
    // extra, comentário, disco, atributos internos e externos: zero.
    vc.setUint32(42, deslocamento, true);
    central.set(nomeBytes, 46);

    locais.push(local, dados);
    centrais.push(central);
    deslocamento += local.length + dados.length;
  }

  const tamanhoCentral = centrais.reduce((soma, parte) => soma + parte.length, 0);
  const fim = new Uint8Array(22);
  const vf = new DataView(fim.buffer);
  vf.setUint32(0, 0x06054b50, true);
  vf.setUint16(8, arquivos.length, true);
  vf.setUint16(10, arquivos.length, true);
  vf.setUint32(12, tamanhoCentral, true);
  vf.setUint32(16, deslocamento, true);

  const partes = [...locais, ...centrais, fim];
  const total = partes.reduce((soma, parte) => soma + parte.length, 0);
  const saida = new Uint8Array(total);
  let posicao = 0;
  for (const parte of partes) {
    saida.set(parte, posicao);
    posicao += parte.length;
  }
  return saida;
}
