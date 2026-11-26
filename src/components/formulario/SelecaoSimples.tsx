"use client";

// Lista de seleção do design system para os formulários que guardam a escolha
// numa string, com "" para "nada escolhido" (Gestão de Usuários e Gestão de
// Recursos). É o mesmo `Select` de Nova Formação e dos formulários de
// avaliação: gatilho com borda e seta, lista branca arredondada com sombra.
//
// Substitui o <select> nativo, que o navegador desenha com as cores do
// sistema operacional: no tema escuro do Windows o campo e a lista saíam
// pretos.
//
// O `id` vai no gatilho (um <button role="combobox">), então o <FieldLabel
// htmlFor> continua rotulando o campo. Cada opção leva
// `data-testid="<id>-opcao-<valor>"` para os e2e (e2e/helpers/selecao.ts).
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type OpcaoSelecao = { valor: string; rotulo: string };

export function SelecaoSimples({
  id,
  valor,
  aoAlterar,
  opcoes,
  placeholder = "Selecione",
  desabilitado = false,
}: {
  id: string;
  valor: string;
  aoAlterar: (valor: string) => void;
  opcoes: OpcaoSelecao[];
  placeholder?: string;
  desabilitado?: boolean;
}) {
  // `items` faz o campo fechado mostrar o rótulo da opção, não o valor.
  const itens = opcoes.map((opcao) => ({ value: opcao.valor, label: opcao.rotulo }));

  return (
    <Select
      items={itens}
      value={valor === "" ? null : valor}
      onValueChange={(novo) => aoAlterar((novo as string | null) ?? "")}
    >
      <SelectTrigger id={id} disabled={desabilitado} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      {/* A lista pode passar da largura do campo para mostrar o rótulo
          inteiro (nome do Ofertante com o CNPJ), sem sair da janela. */}
      <SelectContent className="w-auto min-w-(--anchor-width) max-w-[calc(100vw-2rem)]">
        {opcoes.map((opcao) => (
          <SelectItem key={opcao.valor} value={opcao.valor} data-testid={`${id}-opcao-${opcao.valor}`}>
            {opcao.rotulo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
