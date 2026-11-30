// A planilha da exportação da gestão de recursos: as mesmas colunas, na
// mesma ordem, da lista na tela (`ListaVerbas`). Valor e saldo saem como
// número em formato de moeda e a data como data, para somar e ordenar no
// Excel.
import type { Planilha } from "@/lib/exportacao/xlsx";
import { formatarDocumento } from "@/lib/validation/mascara-documento";
import type { VerbaDaTela } from "./ListaVerbas";

export function planilhaDeVerbas(verbas: VerbaDaTela[]): Planilha {
  return {
    aba: "Recursos",
    colunas: [
      { titulo: "Gestor Ofertante", largura: 36 },
      { titulo: "CNPJ", largura: 22 },
      { titulo: "Recurso", largura: 36 },
      { titulo: "Valor", largura: 18, formato: "moeda" },
      { titulo: "Saldo disponível", largura: 18, formato: "moeda" },
      { titulo: "Data de liberação", largura: 18, formato: "data" },
    ],
    linhas: verbas.map((verba) => [
      verba.nomeOfertante ?? formatarDocumento(verba.cdOfertante),
      formatarDocumento(verba.cdOfertante),
      verba.dsVerba,
      verba.vlVerba,
      verba.saldoDisponivel,
      verba.dtVerba,
    ]),
  };
}
