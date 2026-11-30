// Exportação da lista de recursos: a planilha é montada no navegador, a
// partir das mesmas linhas que a tela mostra - a lista de /verbas não é
// paginada, então não há nada a buscar no servidor.
"use client";

import { BotaoExportarExcel } from "@/components/exportacao/BotaoExportarExcel";
import { gerarXlsx, TIPO_XLSX } from "@/lib/exportacao/xlsx";
import type { VerbaDaTela } from "./ListaVerbas";
import { planilhaDeVerbas } from "./planilha";

export function ExportarVerbas({ verbas }: { verbas: VerbaDaTela[] }) {
  return (
    <BotaoExportarExcel
      prefixoArquivo="recursos"
      desabilitado={verbas.length === 0}
      gerar={() => new Blob([gerarXlsx(planilhaDeVerbas(verbas))], { type: TIPO_XLSX })}
    />
  );
}
