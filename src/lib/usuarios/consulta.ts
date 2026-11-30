// Leitura de usuários da gestão de usuários: o escopo de quem o editor
// enxerga e a consulta paginada da lista (design.md, "Consulta").
//
// A tela (página 1, renderizada no servidor) e a rota `POST
// /api/usuarios/consulta` chamam a mesma `consultarUsuarios`, e as mutações
// partem do mesmo `whereUsuariosVisiveis`: "quem vê" e "quem pode mexer" não
// têm como divergir.
import { Prisma } from "../../generated/prisma/client";
import type { TipoUsuario } from "../../generated/prisma/enums";
import { prisma } from "../db/prisma";
import { erroHttp } from "../api/erro-http";
import {
  podeEditarUsuario,
  resolverEscopoOfertante,
  type UsuarioComEscopo,
} from "../auth/permissoes";
import { validarCNPJ } from "../validation/cnpj";
import { normalizarDocumento } from "../validation/documento";
import { TAMANHO_PAGINA, totalPaginas } from "./paginacao";

export type UsuarioListado = {
  documento: string;
  nome: string | null;
  email: string | null;
  tipo: TipoUsuario;
};

export type LinhaGestao = UsuarioListado & { editavel: boolean };

export type PaginaUsuarios = {
  usuarios: LinhaGestao[];
  total: number;
  pagina: number;
  totalPaginas: number;
};

export type FiltroUsuarios = {
  pagina: number;
  tipo?: TipoUsuario;
  busca?: string;
};

// Só as 4 colunas da lista: nada de `senhaHash`, contadores de bloqueio ou
// dados organizacionais saindo para a tela.
export const COLUNAS_LISTADAS = { documento: true, nome: true, email: true, tipo: true } as const;

/**
 * O único lugar que define "quem o editor enxerga" (GU-04/05/06).
 *
 * Não reaproveita `escopoDeLeitura`: lá o VT tem escopo nacional e o VO o do
 * próprio Ofertante, e aqui nenhum dos dois tem lista. O Aluno também entra
 * por outro caminho: pela matrícula em curso do GO, não por `cdOfertante`.
 *
 * `null` = sem acesso (VT, VO, AL). `{}` = todos (AM). O GT vê todos menos
 * os de tipo AM (revisão 3 do spec).
 */
export function whereUsuariosVisiveis(
  editor: UsuarioComEscopo,
): Prisma.UsuarioWhereInput | null {
  switch (editor.tipo) {
    case "AM":
      return {};
    case "GT":
      return { tipo: { not: "AM" } };
    case "GO": {
      // Para um GO, `resolverEscopoOfertante` é sempre o próprio CNPJ
      // (AD-043), nunca null: o tipo `string | null` vale para os 6 perfis.
      const cnpj = resolverEscopoOfertante(editor) as string;
      return {
        OR: [
          { tipo: "VO", cdOfertante: cnpj },
          { tipo: "AL", avaliacoes: { some: { curso: { cdOfertante: cnpj } } } },
        ],
      };
    }
    case "VT":
    case "VO":
    case "AL":
      return null;
  }
}

// Um documento digitado como o gestor o escreveria: dígitos com pontuação de
// CPF/CNPJ (`529.982.247-25`, `11.222.333/0001-81`) e espaços, sem letra.
const PARECE_DOCUMENTO = /^[\d.\-/\s]+$/;

// O CNPJ alfanumérico tem letras, então não cabe em `PARECE_DOCUMENTO`. Só
// conta como documento quando é um CNPJ inteiro e válido: aceitar qualquer
// mistura de letra e dígito traria de volta o problema do "GU-T 4".
function pareceCnpjAlfanumerico(busca: string): boolean {
  return /[A-Za-z]/.test(busca) && /^[0-9A-Za-z.\-/\s]+$/.test(busca) && validarCNPJ(busca);
}

/**
 * Nome contém o texto; e, só quando o texto parece um documento, também o
 * documento contém os dígitos digitados (GU-11). Um texto com qualquer letra
 * é só nome - salvo um CNPJ alfanumérico inteiro e válido: sem essa regra,
 * "GU-T 4" traria todo usuário cujo documento tem um 4.
 *
 * O `contains` não diferencia maiúsculas pela collation default do MySQL 8.4
 * (`utf8mb4_0900_ai_ci`), provado no teste de integração.
 */
function whereDaBusca(busca: string | undefined): Prisma.UsuarioWhereInput {
  if (!busca) {
    return {};
  }

  const digitos =
    PARECE_DOCUMENTO.test(busca) || pareceCnpjAlfanumerico(busca)
      ? normalizarDocumento(busca)
      : "";

  return {
    OR: [
      { nome: { contains: busca } },
      ...(digitos ? [{ documento: { contains: digitos } }] : []),
    ],
  };
}

/** Escopo do editor + chip de tipo + busca: o mesmo filtro da lista na tela. */
function whereDaLista(
  editor: UsuarioComEscopo,
  filtro: Omit<FiltroUsuarios, "pagina">,
  chamador: string,
): Prisma.UsuarioWhereInput {
  const escopo = whereUsuariosVisiveis(editor);

  if (escopo === null) {
    throw new Error(`${chamador} chamado para um perfil sem lista (${editor.tipo})`);
  }

  return {
    AND: [escopo, filtro.tipo ? { tipo: filtro.tipo } : {}, whereDaBusca(filtro.busca)],
  };
}

/**
 * Uma página da lista (GU-10/11/13/16/18). Só para editores com escopo:
 * quem chama já recusou VT/VO/AL (`whereUsuariosVisiveis === null`).
 *
 * Ordem `nome, documento`: o documento é único, então o desempate deixa as
 * páginas estáveis entre uma consulta e outra (GU-13). Uma página além da
 * última devolve `usuarios: []` com os totais reais (GU-18).
 */
export async function consultarUsuarios(
  editor: UsuarioComEscopo,
  filtro: FiltroUsuarios,
): Promise<PaginaUsuarios> {
  const where = whereDaLista(editor, filtro, "consultarUsuarios");

  const [total, linhas] = await prisma.$transaction([
    prisma.usuario.count({ where }),
    prisma.usuario.findMany({
      where,
      select: COLUNAS_LISTADAS,
      orderBy: [{ nome: "asc" }, { documento: "asc" }],
      skip: (filtro.pagina - 1) * TAMANHO_PAGINA,
      take: TAMANHO_PAGINA,
    }),
  ]);

  return {
    usuarios: linhas.map((linha) => ({ ...linha, editavel: podeEditarUsuario(editor, linha) })),
    total,
    pagina: filtro.pagina,
    totalPaginas: totalPaginas(total),
  };
}

/**
 * Todas as linhas da lista com o filtro da tela, sem paginar: o que a
 * exportação para Excel leva. Mesmo `where`, mesma ordem e mesmas 4 colunas
 * de `consultarUsuarios`, então a planilha tem exatamente o que a tela
 * mostra, página a página. Não pagina de propósito, ao contrário da lista
 * (GU-13): o teto é o próprio escopo do editor, já autorizado.
 */
export async function listarUsuariosParaExportar(
  editor: UsuarioComEscopo,
  filtro: Omit<FiltroUsuarios, "pagina">,
): Promise<UsuarioListado[]> {
  return prisma.usuario.findMany({
    where: whereDaLista(editor, filtro, "listarUsuariosParaExportar"),
    select: COLUNAS_LISTADAS,
    orderBy: [{ nome: "asc" }, { documento: "asc" }],
  });
}

/**
 * O alvo de uma mutação, se ele estiver no escopo do editor; `null` tanto
 * para "não existe" quanto para "fora do escopo". Mesmo `where` da lista, então
 * só se edita quem se vê.
 */
export async function buscarUsuarioVisivel(
  editor: UsuarioComEscopo,
  documento: string,
): Promise<UsuarioListado | null> {
  const escopo = whereUsuariosVisiveis(editor);

  if (escopo === null) {
    return null;
  }

  return prisma.usuario.findFirst({
    where: { AND: [{ documento }, escopo] },
    select: COLUNAS_LISTADAS,
  });
}

const SEM_PERMISSAO = "Você não tem permissão para editar este usuário";

/**
 * Guarda de alvo das duas mutações (PATCH e reset), reavaliada a cada
 * request (AD-033). Fecha o GU-21 por inteiro: o escopo vem de
 * `buscarUsuarioVisivel`, a matriz e a auto-edição de `podeEditarUsuario`.
 *
 * Alvo inexistente (GU-28/GU-43): só o AM vê todos os usuários, então só
 * para ele "não achei" quer dizer "não existe" e sai 404. Para o GT ("não
 * achei" também cobre "é um AM") e para o GO ("é de outro Ofertante"),
 * responder 404 só quando não existe revelaria quem está fora do escopo,
 * por isso sai o mesmo 403 (mesmo princípio de REQ-OV-05).
 */
export async function exigirAlvoEditavel(
  editor: UsuarioComEscopo,
  documento: string,
): Promise<UsuarioListado> {
  const alvo = await buscarUsuarioVisivel(editor, documento);

  if (alvo === null) {
    if (editor.tipo === "AM") {
      throw erroHttp(404, "Usuário não encontrado");
    }

    throw erroHttp(403, SEM_PERMISSAO);
  }

  if (!podeEditarUsuario(editor, alvo)) {
    throw erroHttp(403, SEM_PERMISSAO);
  }

  return alvo;
}
