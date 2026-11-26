// e2e de /verbas, a tela de verbas (gestao-de-verbas, AD-046), pela UI real.
//
// Documentos exclusivos deste arquivo: CNPJs com prefixo "55" e CPFs
// 701010xxxxx, que nenhum outro spec usa (playwright.config.ts: arquivos
// rodam em paralelo e cada um traz os próprios dados).
import { expect, test, type Page } from "@playwright/test";
import {
  criarPreCurso,
  criarVerba,
  deletePreCursosPorOfertante,
  deleteUsuarios,
  deleteVerbasPorOfertante,
  getVerba,
  getVerbasPorOfertante,
  upsertUsuario,
} from "./helpers/db";
import { geradorDeCnpj } from "./helpers/cnpj";
import { escolherOpcao } from "./helpers/selecao";
import { formatarDocumento } from "../src/lib/validation/mascara-documento";

const SENHA = "SenhaValida123";

const gerarCnpjValido = geradorDeCnpj("55");

// GO_A tem 1 verba com curso alocado; GO_B tem 1 verba; GO_C não tem nenhuma;
// GO_D tem 1 verba de 1000 com 400 alocados, usada só pela edição.
const CNPJ_GO_A = gerarCnpjValido(1);
const CNPJ_GO_B = gerarCnpjValido(2);
const CNPJ_GO_C = gerarCnpjValido(3);
const CNPJ_GO_D = gerarCnpjValido(4);
// GO_E não tem nome: a lista mostra o CNPJ no lugar dele (GV-11).
const CNPJ_GO_E = gerarCnpjValido(5);
const CPF_VO_DE_C = "70101001010";
const CPF_VT = "70101002092";
const CPF_AM = "70101003064";
const CPF_GT = "70101004036";

const CNPJS = [CNPJ_GO_A, CNPJ_GO_B, CNPJ_GO_C, CNPJ_GO_D, CNPJ_GO_E];
const DOCUMENTOS = [CPF_VO_DE_C, CPF_VT, CPF_AM, CPF_GT, ...CNPJS];

let cdVerbaA: number;
let cdVerbaB: number;
let cdVerbaD: number;
let cdVerbaE: number;

async function logar(page: Page, documento: string) {
  const res = await page.request.post("/api/auth/login", { data: { documento, senha: SENHA } });
  expect(res.ok()).toBe(true);
}

test.beforeAll(() => {
  deletePreCursosPorOfertante(CNPJS);
  deleteVerbasPorOfertante(CNPJS);
  deleteUsuarios(DOCUMENTOS);

  upsertUsuario({ cpf: CNPJ_GO_A, tipo: "GO", senha: SENHA, primeiraVez: false, nome: "GO Verbas Página A" });
  upsertUsuario({ cpf: CNPJ_GO_B, tipo: "GO", senha: SENHA, primeiraVez: false, nome: "GO Verbas Página B" });
  upsertUsuario({ cpf: CNPJ_GO_C, tipo: "GO", senha: SENHA, primeiraVez: false, nome: "GO Verbas Página C" });
  upsertUsuario({ cpf: CNPJ_GO_D, tipo: "GO", senha: SENHA, primeiraVez: false, nome: "GO Verbas Página D" });
  upsertUsuario({ cpf: CNPJ_GO_E, tipo: "GO", senha: SENHA, primeiraVez: false, nome: null });
  upsertUsuario({
    cpf: CPF_VO_DE_C,
    tipo: "VO",
    senha: SENHA,
    primeiraVez: false,
    cdOfertante: CNPJ_GO_C,
  });
  upsertUsuario({ cpf: CPF_VT, tipo: "VT", senha: SENHA, primeiraVez: false });
  upsertUsuario({ cpf: CPF_AM, tipo: "AM", senha: SENHA, primeiraVez: false });
  upsertUsuario({ cpf: CPF_GT, tipo: "GT", senha: SENHA, primeiraVez: false });

  cdVerbaA = criarVerba({
    cdOfertante: CNPJ_GO_A,
    dsVerba: "Capacitação A",
    vlVerba: 5000,
    dtVerba: "2026-03-10",
  }).cdVerba;
  criarPreCurso({ cdOfertante: CNPJ_GO_A, cdVerba: cdVerbaA, vlCursoAlocado: 1200, criadoPor: CNPJ_GO_A });
  cdVerbaB = criarVerba({ cdOfertante: CNPJ_GO_B, vlVerba: 700 }).cdVerba;
  cdVerbaD = criarVerba({ cdOfertante: CNPJ_GO_D, vlVerba: 1000, dtVerba: "2026-03-10" }).cdVerba;
  criarPreCurso({ cdOfertante: CNPJ_GO_D, cdVerba: cdVerbaD, vlCursoAlocado: 400, criadoPor: CNPJ_GO_D });
  cdVerbaE = criarVerba({
    cdOfertante: CNPJ_GO_E,
    dsVerba: "Verba E original",
    vlVerba: 300,
    dtVerba: "2026-02-01",
  }).cdVerba;
});

test.afterAll(() => {
  deletePreCursosPorOfertante(CNPJS);
  deleteVerbasPorOfertante(CNPJS);
  deleteUsuarios(DOCUMENTOS);
});

test("GV-11/GV-14: GO vê só a própria verba, com GO, CNPJ, valor, saldo e data, sem formulário nem edição", async ({
  page,
}) => {
  await logar(page, CNPJ_GO_A);
  await page.goto("/verbas");

  const linha = page.getByTestId(`verba-${cdVerbaA}`);
  await expect(linha).toContainText("GO Verbas Página A");
  await expect(linha).toContainText(formatarDocumento(CNPJ_GO_A));
  // RU-16 (supera IDV-09): só o nome da verba, sem o número.
  await expect(linha).toContainText("Capacitação A");
  await expect(linha).not.toContainText(`#${cdVerbaA}`);
  await expect(linha).toContainText("Valor R$ 5000.00");
  // GV-16 na tela: 5000 - 1200 alocados a um curso.
  await expect(linha).toContainText("Saldo R$ 3800.00");
  await expect(linha).toContainText("10/03/2026");

  await expect(page.getByTestId(`verba-${cdVerbaB}`)).toHaveCount(0);

  // RU-37 (doc 3): para o ofertante, a lista é dos recursos recebidos.
  await expect(page.getByText("Recursos Recebidos", { exact: true })).toBeVisible();

  await expect(page.locator("form")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Editar" })).toHaveCount(0);
});

test("GV-15/GV-14: VO de um GO sem verbas vê 'Nenhum recurso cadastrado.' e nenhum formulário", async ({
  page,
}) => {
  await logar(page, CPF_VO_DE_C);
  await page.goto("/verbas");

  await expect(page.getByText("Nenhum recurso cadastrado.")).toBeVisible();
  await expect(page.locator('[data-testid^="verba-"]')).toHaveCount(0);
  await expect(page.locator("form")).toHaveCount(0);
});

test("GV-17: VT abre /verbas e vê 'Seu perfil não tem acesso a recursos.', sem nenhuma verba", async ({
  page,
}) => {
  await logar(page, CPF_VT);
  await page.goto("/verbas");

  await expect(page.getByText("Seu perfil não tem acesso a recursos.")).toBeVisible();
  await expect(page.locator('[data-testid^="verba-"]')).toHaveCount(0);
  await expect(page.getByText("Nenhum recurso cadastrado.")).toHaveCount(0);
});

test("GV-11: verba sem data mostra '—', e GO sem nome aparece pelo CNPJ no lugar do nome", async ({
  page,
}) => {
  await logar(page, CPF_AM);
  await page.goto("/verbas");

  // `cdVerbaB` foi criada sem data de liberação.
  await expect(page.getByTestId(`verba-${cdVerbaB}`)).toContainText("—");

  // O primeiro campo da linha é o nome do GO; sem nome, é o CNPJ.
  const linhaSemNome = page.getByTestId(`verba-${cdVerbaE}`);
  await expect(linhaSemNome.locator("span").first()).toHaveText(formatarDocumento(CNPJ_GO_E));
  await expect(linhaSemNome).toContainText("01/02/2026");
});

test("GV-03/IDV-03/GV-04/GV-05: AM envia o formulário incompleto e vê a mensagem de cada falta, sem criar verba", async ({
  page,
}) => {
  await logar(page, CPF_AM);
  await page.goto("/verbas");

  const criar = page.getByRole("button", { name: "Criar recurso" });

  await criar.click();
  await expect(page.getByText("Ofertante é obrigatório")).toBeVisible();

  await escolherOpcao(page, "cdOfertante", CNPJ_GO_C);
  await page.getByLabel("Nome do recurso").fill("   ");
  await criar.click();
  await expect(page.getByText("Nome do recurso é obrigatório")).toBeVisible();

  await page.getByLabel("Nome do recurso").fill("Verba C");
  await criar.click();
  await expect(page.getByText("Valor do recurso é obrigatório")).toBeVisible();

  await page.getByLabel("Valor do recurso").fill("0");
  await criar.click();
  await expect(page.getByText("Valor do recurso deve ser positivo")).toBeVisible();

  expect(getVerbasPorOfertante(CNPJ_GO_C)).toEqual([]);
});

test("GV-01/GV-02/GV-07/IDV-01/IDV-02: AM cria uma segunda verba para um GO que já tem uma, e as duas aparecem na lista sem recarregar", async ({
  page,
}) => {
  await logar(page, CPF_AM);
  await page.goto("/verbas");

  // GV-01 + IDV-01: os campos do formulário.
  await expect(page.getByLabel("Gestor Ofertante")).toBeVisible();
  await expect(page.getByLabel("Nome do recurso")).toBeVisible();
  await expect(page.getByLabel("Valor do recurso")).toBeVisible();
  await expect(page.getByLabel("Data de liberação")).toBeVisible();

  await escolherOpcao(page, "cdOfertante", CNPJ_GO_B);
  await page.getByLabel("Nome do recurso").fill("Repasse Maio");
  await page.getByLabel("Valor do recurso").fill("1500.75");
  await page.getByLabel("Data de liberação").fill("2026-05-01");

  const [resposta] = await Promise.all([
    page.waitForResponse((res) => res.url().endsWith("/api/verbas") && res.request().method() === "POST"),
    page.getByRole("button", { name: "Criar recurso" }).click(),
  ]);
  expect(resposta.status()).toBe(201);

  // GV-07: a verba anterior de B continua, e a nova é a segunda.
  const verbasDeB = getVerbasPorOfertante(CNPJ_GO_B);
  expect(verbasDeB.map((verba) => verba.cdVerba)[0]).toBe(cdVerbaB);
  expect(verbasDeB).toHaveLength(2);
  const nova = verbasDeB[1];
  expect(nova.cdOfertante).toBe(CNPJ_GO_B);
  expect(nova.dsVerba).toBe("Repasse Maio");
  expect(Number(nova.vlVerba)).toBe(1500.75);
  expect(nova.dtVerba).toMatch(/^2026-05-01/);

  // GV-02: as duas linhas na lista, sem recarregar a página.
  await expect(page.getByTestId(`verba-${cdVerbaB}`)).toContainText("Valor R$ 700.00");
  const linhaNova = page.getByTestId(`verba-${nova.cdVerba}`);
  await expect(linhaNova).toContainText("GO Verbas Página B");
  await expect(linhaNova).toContainText("Repasse Maio");
  await expect(linhaNova).not.toContainText(`#${nova.cdVerba}`);
  await expect(linhaNova).toContainText("Valor R$ 1500.75");
  await expect(linhaNova).toContainText("01/05/2026");
});

test("GV-09: o botão 'Criar recurso' fica desabilitado enquanto o envio está em andamento", async ({
  page,
}) => {
  await logar(page, CPF_GT);
  await page.goto("/verbas");

  // Segura o POST para observar o estado intermediário do botão.
  let liberar: () => void = () => {};
  const segurado = new Promise<void>((resolve) => (liberar = resolve));
  await page.route("**/api/verbas", async (rota) => {
    if (rota.request().method() === "POST") await segurado;
    await rota.continue();
  });

  await escolherOpcao(page, "cdOfertante", CNPJ_GO_B);
  await page.getByLabel("Nome do recurso").fill("Verba GV-09");
  await page.getByLabel("Valor do recurso").fill("10");

  const criar = page.getByRole("button", { name: "Criar recurso" });
  await criar.click();
  await expect(criar).toBeDisabled();

  liberar();
  await expect(criar).toBeEnabled();
});

test("GV-18/GV-19/GV-20/GV-22: GT edita valor e data na linha - abaixo do alocado é recusado, igual ao alocado zera o saldo", async ({
  page,
}) => {
  await logar(page, CPF_GT);
  await page.goto("/verbas");

  const linha = page.getByTestId(`verba-${cdVerbaD}`);
  await linha.getByRole("button", { name: "Editar" }).click();

  // GV-22: a edição não oferece trocar o GO.
  await expect(linha.getByLabel("Valor do recurso")).toBeVisible();
  await expect(linha.getByLabel("Data de liberação")).toBeVisible();
  await expect(linha.getByRole("combobox")).toHaveCount(0);
  await expect(linha.getByLabel("Gestor Ofertante", { exact: true })).toHaveCount(0);

  // GV-19: 300 < 400 alocados - recusado, o valor no banco não muda.
  await linha.getByLabel("Valor do recurso").fill("300");
  await linha.getByRole("button", { name: "Salvar" }).click();
  await expect(
    linha.getByText("Novo valor não pode ser menor que o já alocado a formações deste recurso"),
  ).toBeVisible();
  expect(Number(getVerba(cdVerbaD)?.vlVerba)).toBe(1000);

  // GV-18 + GV-20: 400 = alocado é aceito; a linha mostra os valores novos.
  await linha.getByLabel("Valor do recurso").fill("400");
  await linha.getByLabel("Data de liberação").fill("2026-07-15");
  await linha.getByRole("button", { name: "Salvar" }).click();

  await expect(linha).toContainText("Valor R$ 400.00");
  await expect(linha).toContainText("Saldo R$ 0.00");
  await expect(linha).toContainText("15/07/2026");
  await expect(linha.getByLabel("Valor do recurso")).toHaveCount(0);

  const editada = getVerba(cdVerbaD);
  expect(Number(editada?.vlVerba)).toBe(400);
  expect(editada?.dtVerba).toMatch(/^2026-07-15/);
});


test("IDV-06/IDV-07/IDV-08: GT edita a identificação na linha - vazia é recusada, a nova aparece com o número", async ({
  page,
}) => {
  await logar(page, CPF_GT);
  await page.goto("/verbas");

  const linha = page.getByTestId(`verba-${cdVerbaE}`);
  await linha.getByRole("button", { name: "Editar" }).click();

  // IDV-06: o campo abre com o valor atual.
  const campo = linha.getByLabel("Nome do recurso");
  await expect(campo).toHaveValue("Verba E original");

  // IDV-08: só espaços é recusado e o banco não muda.
  await campo.fill("   ");
  await linha.getByRole("button", { name: "Salvar" }).click();
  await expect(linha.getByText("Nome do recurso é obrigatório")).toBeVisible();
  expect(getVerba(cdVerbaE)?.dsVerba).toBe("Verba E original");

  // IDV-07: grava e a lista mostra o novo nome sem recarregar.
  await campo.fill("Repasse Março");
  await linha.getByRole("button", { name: "Salvar" }).click();
  await expect(linha).toContainText("Repasse Março");
  await expect(linha).not.toContainText(`#${cdVerbaE}`);
  await expect(linha.getByLabel("Nome do recurso")).toHaveCount(0);
  expect(getVerba(cdVerbaE)?.dsVerba).toBe("Repasse Março");
});

// RU-37: AM e GT gerenciam recursos, não os recebem - o título é "Recursos".
test("RU-37: para o AM, a lista se chama 'Recursos' e o formulário, 'Novo recurso'", async ({
  page,
}) => {
  await logar(page, CPF_AM);
  await page.goto("/verbas");

  await expect(page.getByText("Recursos", { exact: true })).toBeVisible();
  await expect(page.getByText("Novo recurso", { exact: true })).toBeVisible();
  await expect(page.getByText("Recursos Recebidos", { exact: true })).toHaveCount(0);
});
