import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { TEXTOS as TD, tituloDeCopiar } from "../../src/pages/gestao/definicoes/textos";
import { TEXTOS as TE } from "../../src/pages/gestao/eventos/textos";
import { TEXTOS as TF } from "../../src/pages/gestao/galeria/textos";
import {
  TEXTOS_CLIENTES as TC,
  TEXTOS_INICIO as TI,
} from "../../src/testes/clientes-gestao-textos";
import { AGORA } from "../../src/testes/eventos";
import { TEXTOS_APROVADAS as TA } from "../../src/testes/fotos-gestao-textos";
import { TEXTOS_DA_EMENTA_GESTAO as TM, TEXTOS_DA_GESTAO as TG } from "../../src/testes/gestao";
import { fingirInfoFixo } from "./cabecalho";
import { fingirEmentaFixa } from "./ementa";
import { fingirApiDeSessao } from "./gestao";
import { abrirClientes, abrirInicio, botoesEliminar } from "./gestao-clientes";
import { fingirApiDeDefinicoes } from "./gestao-definicoes";
import { fingirApiDeEmenta } from "./gestao-ementa";
import { fingirApiDeEventos } from "./gestao-eventos";
import { aprovadasDoE2E } from "./gestao-fotos";
import { abrirGaleria } from "./gestao-fotos-aprovadas";

// P-01, Menu (Tomás 2026-11-30): o texto visível diz «menu» e o endereço é `/menu`; os nomes internos ficam.

/**
 * R-03, Tarefa 9 — o catálogo dos ecrãs e das Folhas da gestão, para a medição
 * transversal (`gestao-dourados.spec.ts` e `gestao-alvos-e-foco.spec.ts`).
 *
 * Cada ecrã abre-se com a API fingida pelos auxiliares que os e2e de cada ecrã
 * já usam; aqui só se juntam num sítio, para os dois testes transversais
 * percorrerem **a mesma lista** e não poderem discordar sobre o que é "todos os
 * ecrãs" (R-03.md 6 e 9, critérios 2, 6 e 7).
 *
 * `abrir` só volta quando o ecrã chegou ao estado final (sem esqueleto), e espera
 * pelo fim das animações: medir a meio de uma entrada dava cores misturadas.
 */

export type Ecra = {
  nome: string;
  abrir: (page: Page) => Promise<void>;
  /**
   * O nome acessível da ação dourada do ecrã (R-03.md 6, ponto 3), ou `null` nos
   * ecrãs que não a têm e onde, por isso, o dourado é **zero**.
   */
  dourado: { nome: string; papel: "button" | "link" } | null;
  /**
   * Quantos controlos o `Tab` tem de encontrar, no mínimo. Não é o total (esse
   * deriva do DOM), é o guarda da regra 10: um ecrã que não chegou a carregar
   * tem a barra e pouco mais, e passava em tudo por não ter nada.
   */
  minimoDeFocaveis: number;
};

/** Espera que as animações finitas acabem (a Folha a subir, o aviso a entrar). */
export async function esperarAnimacoes(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

async function sessaoAberta(page: Page) {
  return fingirApiDeSessao(page, { sessaoAberta: true });
}

async function abrirEntrar(page: Page): Promise<void> {
  await fingirApiDeSessao(page);
  await page.goto("/gestao/entrar");
  await expect(page.getByRole("heading", { level: 1, name: TG.tituloDoLogin })).toBeVisible();
}

async function abrirEmenta(page: Page): Promise<void> {
  const sessao = await sessaoAberta(page);
  await fingirApiDeEmenta(page, { sessao });
  await page.goto("/gestao/ementa?categoria=garrafeira");
  await expect(page.getByRole("heading", { level: 1, name: "Menu" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
}

async function abrirGaleriaComFila(page: Page): Promise<void> {
  await abrirGaleria(page);
  await expect(page.getByRole("button", { name: TF.aprovar, exact: true })).toBeVisible();
}

async function abrirGaleriaSemFila(page: Page): Promise<void> {
  await abrirGaleria(page, { inicial: aprovadasDoE2E(), esperar: false });
  await expect(page.getByText(TF.vazioTitulo)).toBeVisible();
  await expect(page.getByRole("region", { name: new RegExp(`^${TA.titulo}`) })).toBeVisible();
}

async function abrirEventos(page: Page): Promise<void> {
  const sessao = await sessaoAberta(page);
  await fingirApiDeEventos(page, { sessao, agora: AGORA });
  await fingirInfoFixo(page);
  await fingirEmentaFixa(page);
  await page.clock.install({ time: AGORA });
  await page.goto("/gestao/eventos");
  await expect(page.getByRole("heading", { level: 1, name: TE.titulo })).toBeVisible();
  await expect(page.getByRole("region", { name: TE.proximos })).toBeVisible();
}

async function abrirMais(page: Page): Promise<void> {
  await sessaoAberta(page);
  await page.goto("/gestao/mais");
  await expect(page.getByRole("heading", { level: 1, name: "Mais" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`^${TD.ligacaoNoMais}`) })).toBeVisible();
}

async function abrirDefinicoes(page: Page): Promise<void> {
  const sessao = await sessaoAberta(page);
  await fingirApiDeDefinicoes(page, { sessao });
  await page.goto("/gestao/mais/definicoes");
  await expect(page.getByRole("heading", { level: 1, name: TD.titulo })).toBeVisible();
  await expect(page.getByLabel(TD.etiquetaRede, { exact: true })).toBeVisible();
}

function comEspera(abrir: (page: Page) => Promise<unknown>): (page: Page) => Promise<void> {
  return async (page) => {
    await abrir(page);
    await esperarAnimacoes(page);
  };
}

export const ECRAS: readonly Ecra[] = [
  {
    nome: "Entrar",
    abrir: comEspera(abrirEntrar),
    dourado: { nome: TG.botaoEntrar, papel: "button" },
    minimoDeFocaveis: 3,
  },
  {
    nome: "Início com fotos",
    abrir: comEspera((page) => abrirInicio(page)),
    dourado: { nome: TI.irParaAFila, papel: "link" },
    minimoDeFocaveis: 8,
  },
  {
    nome: "Início sem fotos",
    abrir: comEspera((page) =>
      abrirInicio(page, { fotosPendentes: 0, eventos: [], novosRegistos: 0 }),
    ),
    dourado: null,
    minimoDeFocaveis: 7,
  },
  { nome: "Menu", abrir: comEspera(abrirEmenta), dourado: null, minimoDeFocaveis: 10 },
  {
    nome: "Galeria com fila",
    abrir: comEspera(abrirGaleriaComFila),
    dourado: { nome: TF.aprovar, papel: "button" },
    minimoDeFocaveis: 10,
  },
  {
    nome: "Galeria sem fila",
    abrir: comEspera(abrirGaleriaSemFila),
    dourado: null,
    minimoDeFocaveis: 8,
  },
  {
    nome: "Eventos",
    abrir: comEspera(abrirEventos),
    dourado: { nome: TE.novoEvento, papel: "button" },
    minimoDeFocaveis: 10,
  },
  { nome: "Mais", abrir: comEspera(abrirMais), dourado: null, minimoDeFocaveis: 8 },
  { nome: "Definições", abrir: comEspera(abrirDefinicoes), dourado: null, minimoDeFocaveis: 20 },
  {
    nome: "Clientes",
    abrir: comEspera((page) => abrirClientes(page)),
    dourado: null,
    minimoDeFocaveis: 9,
  },
];

export type FolhaDaGestao = {
  nome: string;
  /** O ecrã de onde se abre (um de `ECRAS`). */
  ecra: string;
  /** Abre a Folha a partir do ecrã já aberto e devolve o `<dialog>`. */
  abrir: (page: Page) => Promise<Locator>;
  /** A ação principal da Folha, dentro do `<dialog>`. */
  principal: (folha: Locator) => Locator;
  /**
   * O fundo que o principal deve ter (`medirNaFolha`): o bordo-noite por omissão,
   * `var(--cor-perigo)` nas Folhas em que a ação é destruir.
   */
  principalEsperado?: string;
};

const PERIGO = "var(--cor-perigo)";

function botao(onde: Page | Locator, nome: string | RegExp): Locator {
  return onde.getByRole("button", { name: nome, exact: typeof nome === "string" });
}

async function dialogo(page: Page, nome: string): Promise<Locator> {
  const folha = page.getByRole("dialog", { name: nome, exact: true });
  await expect(folha).toBeVisible();
  return folha;
}

/**
 * As Folhas da gestão, uma por tipo (R-03.md 6, ponto 4).
 *
 * **"Remover o horário" não está aqui, e não é esquecimento.** O R-03.md (6.4 e a
 * tabela das superfícies) conta-a como Folha, mas a F4-05a, 6.5 e a linha 845,
 * diz "sem diálogo": o botão passa o rascunho a `null` e mostra "Desfazer". O
 * código cumpre a F4-05a e não há Folha nenhuma para abrir. O estado depois de
 * remover é medido como ecrã (`ESTADOS_EXTRA`), que é o que existe.
 */
export const FOLHAS: readonly FolhaDaGestao[] = [
  {
    nome: "produto",
    ecra: "Menu",
    abrir: async (page) => {
      await botao(page, TM.adicionarProduto).click();
      const folha = page.getByRole("dialog");
      await expect(folha).toBeVisible();
      return folha;
    },
    principal: (folha) => botao(folha, TM.guardarProduto),
  },
  {
    nome: "rejeitar foto",
    ecra: "Galeria com fila",
    abrir: async (page) => {
      await botao(page, TF.rejeitar).first().click();
      return dialogo(page, TF.tituloRejeitar);
    },
    principal: (folha) => botao(folha, TF.rejeitar),
    principalEsperado: PERIGO,
  },
  {
    nome: "eliminar foto",
    ecra: "Galeria com fila",
    abrir: async (page) => {
      await page
        .getByRole("region", { name: new RegExp(`^${TA.titulo}`) })
        .getByRole("button", { name: /^Eliminar foto aprovada / })
        .first()
        .click();
      return dialogo(page, TA.tituloDaFolha);
    },
    principal: (folha) => botao(folha, TA.eliminar),
    principalEsperado: PERIGO,
  },
  {
    nome: "enviar foto",
    ecra: "Galeria com fila",
    abrir: async (page) => {
      await botao(page, TF.enviarFoto).first().click();
      return dialogo(page, TF.tituloEnviar);
    },
    principal: (folha) => botao(folha, TF.enviar),
  },
  {
    nome: "evento",
    ecra: "Eventos",
    abrir: async (page) => {
      await botao(page, TE.novoEvento).click();
      return dialogo(page, TE.tituloCriar);
    },
    principal: (folha) => botao(folha, TE.publicar),
  },
  {
    nome: "duplicar evento",
    ecra: "Eventos",
    abrir: async (page) => {
      await botao(page, TE.duplicarDe("Fado ao vivo")).click();
      return dialogo(page, TE.tituloDuplicar);
    },
    // A primeira opção ("daqui a 1 semana") é a principal; as outras são secundárias.
    principal: (folha) => folha.getByRole("button", { name: new RegExp(TE.daquiASemanas(1)) }),
  },
  {
    nome: "eliminar evento",
    ecra: "Eventos",
    abrir: async (page) => {
      await page.getByRole("button", { name: "Sessão de jazz", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await esperarAnimacoes(page);
      await botao(page, TE.eliminarEvento).click();
      return dialogo(page, TE.tituloEliminar);
    },
    principal: (folha) => botao(folha, TE.eliminar),
    principalEsperado: PERIGO,
  },
  {
    nome: "sair sem guardar",
    ecra: "Definições",
    abrir: async (page) => {
      await page.getByLabel(TD.etiquetaRede, { exact: true }).fill("rede-alterada");
      await page
        .getByRole("navigation", { name: TG.navegacao })
        .getByRole("link", { name: "Menu" })
        .click();
      return dialogo(page, TD.saidaTitulo);
    },
    // A ação segura, com o foco: "Continuar a editar" (variante principal). O
    // "Sair sem guardar" é perigo e não é a principal da Folha.
    principal: (folha) => botao(folha, TD.saidaContinuar),
  },
  {
    nome: "copiar o dia",
    ecra: "Definições",
    abrir: async (page) => {
      await page
        .getByRole("group", { name: /sexta/i })
        .getByRole("button", { name: TD.copiarParaOutrosDias })
        .click();
      return dialogo(page, tituloDeCopiar("sexta"));
    },
    principal: (folha) => botao(folha, TD.copiar),
  },
  {
    nome: "eliminar cliente",
    ecra: "Clientes",
    abrir: async (page) => {
      await botoesEliminar(page).first().click();
      return dialogo(page, TC.tituloDaFolha);
    },
    principal: (folha) => botao(folha, TC.eliminar),
    principalEsperado: PERIGO,
  },
];

/**
 * Estados de um ecrã que não são Folhas mas mudam o que está pintado e que não
 * estão noutro teste transversal. O "remover o horário" (ver a nota de `FOLHAS`).
 */
export const ESTADOS_EXTRA: ReadonlyArray<{
  nome: string;
  ecra: string;
  entrar: (page: Page) => Promise<void>;
}> = [
  {
    nome: "Definições depois de «Remover o horário»",
    ecra: "Definições",
    entrar: async (page) => {
      await botao(page, TD.removerOHorario).click();
      await expect(botao(page, TD.desfazer)).toBeVisible();
    },
  },
];

export function ecraChamado(nome: string): Ecra {
  const ecra = ECRAS.find((e) => e.nome === nome);
  if (ecra === undefined) throw new Error(`não há ecrã chamado «${nome}» no catálogo`);
  return ecra;
}

/** As duas medidas da R-03: o telemóvel com toque e a coluna lateral com rato. */
export const MEDIDAS = [
  { largura: 390, altura: 844, toque: true },
  { largura: 1024, altura: 768, toque: false },
] as const;
