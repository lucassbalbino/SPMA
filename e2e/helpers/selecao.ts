// Campos de seleção do design system (src/components/formulario/SelecaoSimples)
// pela UI real. O gatilho é um <button role="combobox"> com o `id` do campo; a
// lista abre ao clicar e cada opção é um `role="option"` com
// `data-testid="<id>-opcao-<valor>"`.
import { expect, type Locator, type Page } from "@playwright/test";

/** O gatilho do campo de seleção `id`. */
export function campoSelecao(escopo: Page | Locator, id: string): Locator {
  return escopo.locator(`#${id}[role="combobox"]`);
}

/** Abre o campo `id` e escolhe a opção de valor `valor`. */
export async function escolherOpcao(page: Page, id: string, valor: string) {
  await campoSelecao(page, id).click();
  await page.getByTestId(`${id}-opcao-${valor}`).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

/** Abre o campo `id` e escolhe a opção cujo texto é `rotulo`. */
export async function escolherOpcaoPorRotulo(page: Page, id: string, rotulo: string) {
  await campoSelecao(page, id).click();
  await page.getByRole("option", { name: rotulo, exact: true }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

/** Os textos das opções do campo `id`, na ordem; fecha a lista depois. */
export async function opcoesDoCampo(page: Page, id: string): Promise<string[]> {
  await campoSelecao(page, id).click();
  const opcoes = page.getByRole("option");
  await expect(opcoes.first()).toBeVisible();
  const textos = (await opcoes.allTextContents()).map((texto) => texto.trim());
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  return textos;
}
