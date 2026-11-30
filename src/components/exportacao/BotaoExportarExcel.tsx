// Botão "Exportar Excel" das listas da gestão de usuários e de recursos.
//
// Quem usa decide de onde vem a planilha (`gerar`): a de usuários vem do
// servidor, que lê todas as páginas do filtro; a de recursos é montada aqui
// mesmo, a partir da lista que já está na tela. Este componente só baixa o
// arquivo e mostra o erro, se houver.
"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";

/** "usuarios" → "usuarios-2026-11-26.xlsx", com a data de quem baixa. */
function nomeComData(prefixo: string): string {
  const hoje = new Date();
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${prefixo}-${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}.xlsx`;
}

export function BotaoExportarExcel({
  prefixoArquivo,
  gerar,
  desabilitado = false,
}: {
  /** Início do nome do arquivo; a data e o `.xlsx` são acrescentados. */
  prefixoArquivo: string;
  gerar: () => Blob | Promise<Blob>;
  desabilitado?: boolean;
}) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function exportar() {
    setErro(null);
    setGerando(true);

    try {
      const arquivo = await gerar();
      const url = URL.createObjectURL(arquivo);
      const link = document.createElement("a");
      link.href = url;
      link.download = nomeComData(prefixoArquivo);
      document.body.appendChild(link);
      link.click();
      link.remove();
      // O navegador já começou o download; o endereço temporário pode sair.
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      setErro("Não foi possível exportar a planilha");
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {/* Ação da lista inteira, não de uma linha: verde-claro da marca com
          borda, para não se confundir com o "Editar" das linhas nem com os
          chips de filtro, que são brancos com borda cinza. */}
      <Button
        type="button"
        variant="secondary"
        className="border-spma-primary-300 font-semibold hover:bg-spma-primary-100"
        disabled={desabilitado || gerando}
        onClick={() => void exportar()}
      >
        <FileSpreadsheet aria-hidden="true" data-icon="inline-start" />
        {gerando ? "Exportando..." : "Exportar Excel"}
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
    </div>
  );
}
