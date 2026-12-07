import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import type { Result } from "axe-core";

/**
 * As violações sérias ou críticas que o axe encontra na página.
 *
 * Lança se o axe não avaliou nada (`passes` vazio): um axe que não olhou para
 * coisa nenhuma não prova nada, e `[]` seria um falso verde (regra 10).
 */
export async function violacoesSerias(page: Page, ecra: string): Promise<Result[]> {
  void ecra;
  const resultado = await new AxeBuilder({ page }).analyze();
  if (resultado.passes.length === 0) {
    throw new Error(
      `[${ecra}] o axe não avaliou nada (zero regras cumpridas): isto não é «sem violações», ` +
        "é «não consegui analisar».",
    );
  }
  return resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
}

/** `[ecra] id (impacto): help — alvos`, a mensagem que o teste mostra ao falhar. */
export function descreverViolacao(ecra: string, v: Result): string {
  const alvos = v.nodes.map((no) => no.target.join(" ")).join(", ");
  return `[${ecra}] ${v.id} (${v.impact ?? "sem impacto"}): ${v.help} — ${alvos}`;
}
