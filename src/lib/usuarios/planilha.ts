// A planilha da exportação da gestão de usuários: as mesmas colunas, na
// mesma ordem e com a mesma formatação da lista na tela (`LinhaUsuario`).
import type { Planilha } from "../exportacao/xlsx";
import { NOME_TIPO_USUARIO } from "../ui/tipos-usuario";
import { formatarDocumento } from "../validation/mascara-documento";
import type { UsuarioListado } from "./consulta";

export function planilhaDeUsuarios(usuarios: UsuarioListado[]): Planilha {
  return {
    aba: "Usuários",
    colunas: [
      { titulo: "Nome", largura: 40 },
      { titulo: "CPF/CNPJ", largura: 22 },
      { titulo: "Perfil", largura: 24 },
      { titulo: "E-mail", largura: 36 },
    ],
    linhas: usuarios.map((usuario) => [
      usuario.nome,
      formatarDocumento(usuario.documento),
      NOME_TIPO_USUARIO[usuario.tipo],
      usuario.email,
    ]),
  };
}
