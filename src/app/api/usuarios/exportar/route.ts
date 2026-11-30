// POST /api/usuarios/exportar - a lista da gestão de usuários em Excel.
//
// Leva todas as linhas do filtro aplicado na tela (chip de tipo e busca),
// não só a página aberta. É `POST` pelo mesmo motivo de
// `/api/usuarios/consulta` (GU-48, AD-029): a busca pode ser um CPF e não
// vai para a URL. Escopo reavaliado a cada request (AD-033), pelo mesmo
// `where` da lista.
import { comTratamentoDeErro } from "@/lib/errors/api-error";
import { exigirMutacao } from "@/lib/api/guardas";
import { corpoValidado } from "@/lib/api/requisicao";
import { erroHttp } from "@/lib/api/erro-http";
import { gerarXlsx, TIPO_XLSX } from "@/lib/exportacao/xlsx";
import { exportacaoUsuariosSchema } from "@/lib/validation/schemas/gestao-usuario.schema";
import { listarUsuariosParaExportar, whereUsuariosVisiveis } from "@/lib/usuarios/consulta";
import { planilhaDeUsuarios } from "@/lib/usuarios/planilha";

async function exportar(request: Request) {
  const sessao = await exigirMutacao(request);
  const filtro = await corpoValidado(request, exportacaoUsuariosSchema);
  const editor = sessao.usuario;

  // VT, VO e AL não têm lista (GU-19), então também não exportam.
  if (whereUsuariosVisiveis(editor) === null) {
    throw erroHttp(403, "Acesso negado");
  }

  const usuarios = await listarUsuariosParaExportar(editor, filtro);

  return new Response(gerarXlsx(planilhaDeUsuarios(usuarios)), {
    headers: {
      "Content-Type": TIPO_XLSX,
      "Content-Disposition": 'attachment; filename="usuarios.xlsx"',
      // Dado pessoal (CPF, e-mail): nenhum cache guarda a resposta.
      "Cache-Control": "no-store",
    },
  });
}

export const POST = comTratamentoDeErro(exportar);
