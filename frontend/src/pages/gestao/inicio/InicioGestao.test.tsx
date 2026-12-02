/**
 * F4-05b, `docs/ecras/F4-05b.md` secção 4 e critérios 1 a 4 — o Início: as três secções pela
 * ordem certa, o botão dourado **só** com fotos à espera (0, 1 e 5), as ligações («Ver os
 * eventos», «Ver os clientes»; os eventos **não** são ligações), as frases de 0, 1 e n, e os
 * estados distintos (a carregar, pronto, erro) — com a regra 10: `pronto` só vem de um `200`
 * válido; um erro, um corpo ilegível ou um cancelamento **nunca** são zeros.
 *
 * **Deixa passar:** o primeiro bloco acima da dobra, os 44 px, o anel de foco e o axe (e2e).
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { classesDeBotao } from "../../../components/ui/Botao";
import { classesDeCartao } from "../../../components/ui/Cartao";
import { eventosDoResumo, resumoDeTeste, resumoVazio } from "../../../testes/clientes-dados";
import {
  MENSAGEM_DO_BACKEND,
  T,
  abrirInicio,
  assentar,
  avancar,
  botaoTentarOutraVez,
  comSinal,
  esconderAAba,
  erroDe,
  erroIlegivel,
  erroSemResposta,
  esqueletos,
  h1,
  h2s,
  haBotaoTentarOutraVez,
  haEsqueleto,
  ligacaoDasFotos,
  ligacaoDosClientes,
  ligacaoDosEventos,
  linhaDeEstado,
  pendente,
  prepararApi,
  resumoFalso,
  seccao,
  seccoes,
  tocar,
  voltarAAba,
  within,
  type RespostaResumo,
} from "../../../testes/inicio-gestao";
import { eventoDeTeste } from "../../../testes/gestao";
import { TituloDoDestino } from "../TituloDoDestino";

vi.mock("../../../lib/api/gestao-resumo", () => ({ obterResumo: vi.fn() }));

beforeEach(() => {
  prepararApi(resumoDeTeste());
});

describe("a ordem e a estrutura (4.1, critério 1)", () => {
  it("<h1 tabindex=-1> «Início» e, depois, três <section aria-labelledby>: Fotos à espera, Próximos eventos, Novos registos — nesta ordem", async () => {
    await abrirInicio();

    expect(h1()).toHaveTextContent(T.titulo);
    expect(h1()).toHaveAttribute("tabindex", "-1");
    const regioes = seccoes();
    expect(regioes).toHaveLength(3);
    expect(regioes.map((r) => r.getAttribute("aria-labelledby")).every((v) => v !== null)).toBe(
      true,
    );
    expect(h2s().map((h) => h.textContent)).toEqual([
      T.fotosTitulo,
      T.eventosTitulo,
      T.registosTitulo,
    ]);
    expect(regioes.map((r) => r.querySelector("h2")?.textContent)).toEqual([
      T.fotosTitulo,
      T.eventosTitulo,
      T.registosTitulo,
    ]);
    const principal = h1();
    expect(
      principal.compareDocumentPosition(regioes[0] as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("o «Início» genérico da F4-01 (o vazio «Ainda não há nada aqui.») já não existe", async () => {
    await abrirInicio();
    expect(screen.queryByText("Ainda não há nada aqui.")).toBeNull();
    expect(screen.queryByText("Esta página não tem conteúdo nesta versão.")).toBeNull();
  });

  it("pede o resumo UMA vez ao montar, com `{ sinal }`, e nada de polling com o tempo", async () => {
    await abrirInicio();
    expect(resumoFalso).toHaveBeenCalledTimes(1);
    expect(resumoFalso).toHaveBeenCalledWith(comSinal);

    await avancar(10 * 60_000);

    expect(resumoFalso).toHaveBeenCalledTimes(1);
  });

  // R-03, 3.4: o Início é cartões (destaque + dois papéis), não texto sobre o bordô.
  it("o cartão das fotos é o destaque e os outros dois são papel; nenhum é painel nem leva sombra", async () => {
    await abrirInicio();
    const [a, b, c] = seccoes() as [HTMLElement, HTMLElement, HTMLElement];
    expect(a.className).toContain(classesDeCartao("destaque"));
    expect(a.className).toMatch(/flex flex-col items-start gap-3 px-4 py-6/);
    for (const r of [b, c]) {
      expect(r.className).toContain(classesDeCartao("papel"));
      expect(r.className).toMatch(/flex flex-col items-start gap-3 p-4/);
    }
    for (const r of seccoes()) {
      expect(r.className).not.toMatch(/superficie-painel|shadow|border-t|mt-6/);
    }
  });

  // R-03, 3.4: saem os `mt-6 border-t pt-6`; o espaço entre cartões é `gap-4`.
  it("os cartões separam-se por `gap-4` e não por fios", async () => {
    await abrirInicio();
    const contentor = (seccoes()[0] as HTMLElement).parentElement as HTMLElement;
    expect(contentor.className).toMatch(/flex flex-col gap-4/);
  });

  // R-03, 3.4: o `<h2>` passa de `font-titulo` a `font-seccao`.
  it("os três <h2> são `font-seccao text-seccao text-texto`", async () => {
    await abrirInicio();
    for (const h of h2s()) {
      expect(h.className).toMatch(/font-seccao text-seccao text-texto/);
      expect(h.className).not.toMatch(/font-titulo/);
    }
  });

  // R-03, D5: o `<h1>` é o `TituloDoDestino`, não uma cópia.
  it("o <h1> vem do `TituloDoDestino`", async () => {
    const { unmount } = render(<TituloDoDestino>x</TituloDoDestino>);
    const titulo = screen.getByRole("heading", { level: 1 });
    const classes = titulo.className;
    unmount();
    await abrirInicio();
    expect(h1().className).toBe(classes);
  });

  // R-03, 3.4: a lista divide-se por `divide-fio-interno`.
  it("a lista dos eventos divide-se por `divide-fio-interno`", async () => {
    await abrirInicio();
    const lista = within(seccao(T.eventosTitulo)).getByRole("list");
    expect(lista.className).toMatch(/w-full divide-y divide-fio-interno/);
  });
});

// R-03, Tarefa 12 (decisão 2 do Tomás, 2026-11-30): a data de hoje no cabeçalho, como na
// maqueta («Quinta, 26 de novembro»), lida em Lisboa. O relógio está preso no AGORA dos testes
// (segunda-feira, 2/11/2026, 10:00 em Lisboa). A meia-noite está em `data-de-hoje.test.ts`.
describe("a data de hoje no cabeçalho (R-03, Tarefa 12, decisão 2)", () => {
  it("«Segunda, 2 de novembro» a seguir ao <h1> e fora dele (o <h1> continua «Início»)", async () => {
    await abrirInicio();
    const data = screen.getByText("Segunda, 2 de novembro", { exact: true });
    expect(h1()).toHaveTextContent(/^Início$/);
    expect(h1()).not.toContainElement(data);
    expect(h1().compareDocumentPosition(data) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      data.compareDocumentPosition(seccoes()[0] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(data.className).toMatch(/text-nota text-texto-suave/);
    // Na mesma linha do <h1>: o cabeçalho é uma fila com o título à esquerda e a data à direita.
    // (o <h1> está num invólucro com o espaço, R-03b: o invólucro é que é irmão da data)
    expect(h1().parentElement?.parentElement).toBe(data.parentElement);
    expect(data.parentElement?.className).toMatch(/flex/);
    expect(data.parentElement?.className).toMatch(/justify-between/);
  });

  it("é a data de Lisboa, e não a de UTC: às 23:30 UTC de 14 de julho já é quarta, 15", async () => {
    prepararApi(resumoDeTeste());
    vi.setSystemTime(new Date("2026-07-14T23:30:00Z"));
    await abrirInicio();
    expect(screen.getByText("Quarta, 15 de julho", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText(/14 de julho/)).toBeNull();
  });

  // O `AppGestao` põe o foco no <h1> ao chegar; o cabeçalho com a data não o pode trocar por um
  // nó novo quando o resumo chega, senão o foco caía para o <body>.
  it("o <h1> é o mesmo nó a carregar e pronto: o foco que lá estava fica", async () => {
    const resposta = pendente<RespostaResumo>();
    resumoFalso.mockReturnValueOnce(resposta.promessa);
    await abrirInicio();
    const antes = h1();
    antes.focus();
    expect(antes).toHaveFocus();

    resposta.resolver(resumoDeTeste());
    await assentar();
    expect(h1()).toBe(antes);
    expect(antes).toHaveFocus();
  });

  it("a carregar não há data (nada de números); quando o resumo chega, aparece", async () => {
    const resposta = pendente<RespostaResumo>();
    resumoFalso.mockReturnValueOnce(resposta.promessa);
    await abrirInicio();
    expect(screen.queryByText("Segunda, 2 de novembro")).toBeNull();

    resposta.resolver(resumoDeTeste());
    await assentar();
    expect(screen.getByText("Segunda, 2 de novembro", { exact: true })).toBeInTheDocument();
  });
});

describe("fotos à espera (4.2, critério 2)", () => {
  it.each([
    [0, T.fotos0, false],
    [1, T.fotos1, true],
    [5, T.fotosN(5), true],
    [3, T.fotosN(3), true],
    [1234, T.fotosN(1234), true],
  ])("%i: a frase certa e o botão só com fotos", async (n, frase, temBotao) => {
    prepararApi(resumoDeTeste({ fotos_pendentes: n }));
    await abrirInicio();

    expect(seccao(T.fotosTitulo)).toHaveTextContent(frase);
    expect(ligacaoDasFotos() !== null).toBe(temBotao);
  });

  // R-03, D1/3.4: o dourado conta-se por `data-variante`; o destaque fica sem botão.
  it("com 0 fotos NÃO há dourado nenhum em toda a página, mas o cartão de destaque fica", async () => {
    prepararApi(resumoDeTeste({ fotos_pendentes: 0 }));
    await abrirInicio();
    expect(document.querySelector('[data-variante="dourado"]')).toBeNull();
    expect(seccao(T.fotosTitulo).className).toContain(classesDeCartao("destaque"));
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("sem «!», sem vermelho: é uma tarefa, não um alarme", async () => {
    await abrirInicio();
    const s = seccao(T.fotosTitulo);
    expect(s.textContent).not.toContain("!");
    expect(s.querySelector(".text-erro")).toBeNull();
  });

  // R-03, 3.4 e foco 5: a ligação veste `classesDeBotao("dourado")` e declara a variante.
  it("«Ir para a fila de fotos» é uma ligação (<a href=/gestao/galeria>) com o aspeto do Botao dourado (`classesDeBotao`) e `data-variante`; o ÚNICO dourado", async () => {
    await abrirInicio();
    const l = ligacaoDasFotos() as HTMLElement;
    expect(l.tagName).toBe("A");
    expect(l).toHaveAttribute("href", "/gestao/galeria");
    expect(l).toHaveAttribute("data-variante", "dourado");
    expect(l.className).toBe(classesDeBotao("dourado"));
    expect(document.querySelectorAll('[data-variante="dourado"]')).toHaveLength(1);
  });

  it("tocar leva a /gestao/galeria pelo `navegar` (muda o endereço, sem recarregar)", async () => {
    await abrirInicio();
    const l = ligacaoDasFotos() as HTMLElement;
    const evento = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });

    l.dispatchEvent(evento);

    expect(evento.defaultPrevented, "o clique simples é nosso").toBe(true);
    expect(window.location.pathname).toBe("/gestao/galeria");
  });

  it("Ctrl+clique (abrir noutro separador) NÃO é interceptado", async () => {
    await abrirInicio();
    const l = ligacaoDasFotos() as HTMLElement;
    const evento = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
      ctrlKey: true,
    });

    l.dispatchEvent(evento);

    expect(evento.defaultPrevented).toBe(false);
    expect(window.location.pathname).toBe("/gestao");
  });

  it("o botão vem a seguir à frase, na mesma secção", async () => {
    await abrirInicio();
    const s = seccao(T.fotosTitulo);
    const frase = screen.getByText(T.fotosN(3));
    expect(s).toContainElement(ligacaoDasFotos() as HTMLElement);
    expect(
      frase.compareDocumentPosition(ligacaoDasFotos() as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("próximos eventos (4.3, critério 3)", () => {
  it("até 3 linhas: título e a data absoluta de Lisboa (Quinta-feira, 5 de novembro, às 22:00), SEM ligações dentro", async () => {
    await abrirInicio();
    const s = seccao(T.eventosTitulo);
    const linhas = within(s).getAllByRole("listitem");

    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toHaveTextContent("Fado ao vivo");
    expect(linhas[0]).toHaveTextContent("Quinta-feira, 5 de novembro, às 22:00");
    expect(linhas[1]).toHaveTextContent("Karaoke de teste");
    expect(linhas[1]).toHaveTextContent("Sexta-feira, 6 de novembro, às 00:30");
    expect(linhas[2]).toHaveTextContent("Sessão de jazz");
    for (const li of linhas) {
      expect(li.querySelector("a, button"), "as linhas de evento não são ligações").toBeNull();
    }
  });

  it("o ano só se não for o corrente (2027 leva o ano; 2026 não)", async () => {
    prepararApi(
      resumoDeTeste({
        proximos_eventos: [
          eventoDeTeste({ id: 1, titulo: "Ano Novo", inicio: "2027-01-01T22:00:00Z" }),
          eventoDeTeste({ id: 2, titulo: "Este ano", inicio: "2026-12-04T22:00:00Z" }),
        ],
      }),
    );
    await abrirInicio();
    expect(screen.getByText("Sexta-feira, 1 de janeiro de 2027, às 22:00")).toBeInTheDocument();
    expect(screen.getByText("Sexta-feira, 4 de dezembro, às 22:00")).toBeInTheDocument();
  });

  it("UMA só ligação «Ver os eventos» → /gestao/eventos (nunca uma por linha), dentro da secção", async () => {
    await abrirInicio();
    const s = seccao(T.eventosTitulo);
    expect(within(s).getAllByRole("link")).toHaveLength(1);
    expect(ligacaoDosEventos()).toHaveAttribute("href", "/gestao/eventos");
    expect(s).toContainElement(ligacaoDosEventos());
  });

  it("a ligação não é um botão dourado: texto sublinhado, `min-h-toque`, `inline-flex`", async () => {
    await abrirInicio();
    const l = ligacaoDosEventos();
    expect(l.className).toMatch(/underline/);
    expect(l.className).toMatch(/min-h-toque/);
    expect(l.className).toMatch(/inline-flex/);
    expect(l.className).not.toMatch(/bg-acao/);
  });

  it("sem eventos: «Não há eventos publicados daqui para a frente.» e a ligação «Ver os eventos» (é o caminho para criar um)", async () => {
    prepararApi(resumoVazio());
    await abrirInicio();
    const s = seccao(T.eventosTitulo);
    expect(s).toHaveTextContent(T.eventosVazio);
    expect(within(s).queryAllByRole("listitem")).toHaveLength(0);
    expect(ligacaoDosEventos()).toHaveAttribute("href", "/gestao/eventos");
  });

  it("um evento: uma linha e a ligação", async () => {
    prepararApi(resumoDeTeste({ proximos_eventos: eventosDoResumo(1) }));
    await abrirInicio();
    expect(within(seccao(T.eventosTitulo)).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText(T.verOsEventos)).toBeInTheDocument();
  });

  it("o título do evento é texto do dono mas só texto (HTML não vira elemento) e quebra (`break-words`, `line-clamp-2`)", async () => {
    prepararApi(
      resumoDeTeste({
        proximos_eventos: [
          eventoDeTeste({
            id: 1,
            titulo: "<b>Fado</b> " + "x".repeat(200),
            inicio: "2026-11-05T22:00:00Z",
          }),
        ],
      }),
    );
    await abrirInicio();
    const li = within(seccao(T.eventosTitulo)).getByRole("listitem");
    expect(li.querySelector("b")).toBeNull();
    const titulo = within(li).getByText(/<b>Fado<\/b>/);
    expect(titulo.className).toMatch(/break-words/);
    expect(titulo.className).toMatch(/line-clamp-2/);
  });

  it("um evento com `inicio` ilegível é um corpo ilegível: o erro de carregar (a API recusa-o; o ecrã não o desenha como «nunca»)", async () => {
    resumoFalso.mockRejectedValue(erroIlegivel());
    await abrirInicio();
    expect(screen.getByText(T.erroTitulo)).toBeInTheDocument();
    expect(seccoes()).toHaveLength(0);
  });
});

describe("novos registos (4.3; R-03, Tarefa 12, decisão 2)", () => {
  // R-03, Tarefa 12 (decisão 2 do Tomás, 2026-11-30): o número grande, como na maqueta, e por
  // baixo a janela «nos últimos 7 dias». O número é o `novos_registos` do resumo, tal e qual.
  it.each([0, 1, 2, 37])("%i: o número grande e «nos últimos 7 dias»", async (n) => {
    prepararApi(resumoDeTeste({ novos_registos: n }));
    await abrirInicio();
    const regiao = seccao(T.registosTitulo);
    const numero = within(regiao).getByText(String(n), { exact: true });
    expect(numero.className).toMatch(/font-titulo text-destaque text-texto/);
    expect(numero.className).not.toMatch(/font-(normal|medio|forte)/);
    expect(regiao).toHaveTextContent(`${String(n)} ${T.registosJanela}`);
    // O número e a janela leem-se juntos: «5 nos últimos 7 dias».
    expect(numero.parentElement).toHaveTextContent(
      new RegExp(`^${String(n)} ${T.registosJanela}$`),
    );
  });

  it("o número vem depois do <h2> (o título da região lê-se primeiro)", async () => {
    prepararApi(resumoDeTeste({ novos_registos: 5 }));
    await abrirInicio();
    const regiao = seccao(T.registosTitulo);
    const h2 = within(regiao).getByRole("heading", { level: 2 });
    const numero = within(regiao).getByText("5", { exact: true });
    expect(h2.compareDocumentPosition(numero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("o zero é um número de facto: não diz «ainda», nem «formulário», nem «tenta outra vez»", async () => {
    prepararApi(resumoVazio());
    await abrirInicio();
    const texto = seccao(T.registosTitulo).textContent ?? "";
    expect(texto).toContain(`0 ${T.registosJanela}`);
    expect(texto).not.toMatch(/ainda|formul[áa]rio|tenta|existe|erro/i);
  });

  it("«Ver os clientes» → /gestao/mais/clientes, SEMPRE (também com 0), uma só ligação, texto e não botão dourado", async () => {
    for (const n of [0, 1, 9]) {
      prepararApi(resumoDeTeste({ novos_registos: n }));
      await abrirInicio();
      expect(ligacaoDosClientes()).toHaveAttribute("href", "/gestao/mais/clientes");
      expect(seccao(T.registosTitulo)).toContainElement(ligacaoDosClientes());
      expect(ligacaoDosClientes().className).not.toMatch(/bg-acao/);
      expect(ligacaoDosClientes().className).toMatch(/min-h-toque/);
      const { cleanup } = await import("@testing-library/react");
      cleanup();
    }
  });

  it("os links de texto levam aos sítios certos pelo `navegar` (eventos e clientes)", async () => {
    await abrirInicio();
    const aEventos = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    ligacaoDosEventos().dispatchEvent(aEventos);
    expect(aEventos.defaultPrevented).toBe(true);
    expect(window.location.pathname).toBe("/gestao/eventos");

    const aClientes = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    ligacaoDosClientes().dispatchEvent(aClientes);
    expect(aClientes.defaultPrevented).toBe(true);
    expect(window.location.pathname).toBe("/gestao/mais/clientes");
  });
});

describe("a carregar (4.4, critério 4)", () => {
  it("o <h1> e três blocos de esqueleto SEM texto, aria-busy, sem botões nem ligações; nada de números", async () => {
    resumoFalso.mockReturnValue(pendente<never>().promessa);
    await abrirInicio();

    expect(h1()).toHaveTextContent(T.titulo);
    expect(esqueletos().length).toBeGreaterThanOrEqual(1);
    for (const no of esqueletos()) {
      expect(no.textContent?.trim(), "o esqueleto não tem texto").toBe("");
      expect(no.querySelector("a, button")).toBeNull();
    }
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/\d/);
    expect(screen.queryByText(T.fotos0)).toBeNull();
    expect(screen.queryByText(T.registosJanela)).toBeNull();
    expect(screen.queryByText(T.erroTitulo)).toBeNull();
  });

  // R-03, D3.4: o esqueleto é `bg-esqueleto` em cartões (um destaque e dois papéis).
  it("barras `w-1/2` (uma por <h2>) e `w-3/4` (uma por corpo), em `bg-esqueleto`, num destaque e dois papéis", async () => {
    resumoFalso.mockReturnValue(pendente<never>().promessa);
    await abrirInicio();
    const html = esqueletos()
      .map((n) => n.outerHTML)
      .join("");
    expect((html.match(/w-1\/2/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect((html.match(/w-3\/4/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(html).toMatch(/bg-esqueleto/);
    expect(html).not.toMatch(/bg-fio-interno/);
    expect((html.match(/superficie-destaque/g) ?? []).length).toBe(1);
    expect((html.match(/superficie-papel/g) ?? []).length).toBe(2);
    expect(html).toMatch(/min-h-toque/);
  });

  it("quando o resumo chega, o esqueleto sai e aparecem as três secções", async () => {
    const resposta = pendente<RespostaResumo>();
    resumoFalso.mockReturnValueOnce(resposta.promessa);
    await abrirInicio();
    expect(haEsqueleto()).toBe(true);

    resposta.resolver(resumoDeTeste());
    await assentar();

    expect(haEsqueleto()).toBe(false);
    expect(seccoes()).toHaveLength(3);
  });
});

describe("erro (4.4, critério 4): NUNCA zeros", () => {
  it.each([
    ["sem resposta (rede, DNS, prazo)", erroSemResposta, T.erroSemResposta],
    ["500", () => erroDe(500), T.erroServidor],
    ["502", () => erroDe(502), T.erroServidor],
    ["403", () => erroDe(403), T.erroServidor],
    [
      "um corpo ilegível (`fotos_pendentes` negativo ou fracionário, lista que não é lista…)",
      erroIlegivel,
      T.erroServidor,
    ],
  ])(
    "%s: o título, a linha certa e «Tentar outra vez»; sem as três secções, sem ligações, sem zeros",
    async (_nome, fazer, linha) => {
      resumoFalso.mockRejectedValue(fazer());
      await abrirInicio();

      expect(screen.getByText(T.erroTitulo)).toBeInTheDocument();
      expect(screen.getByText(linha)).toBeInTheDocument();
      expect(screen.getByText(T.erroTitulo).className).toMatch(/text-erro/);
      expect(botaoTentarOutraVez()).toBeInTheDocument();
      expect(seccoes()).toHaveLength(0);
      expect(h2s()).toHaveLength(0);
      expect(screen.queryAllByRole("link")).toHaveLength(0);
      for (const frase of [T.fotos0, T.registosJanela, T.eventosVazio]) {
        expect(
          screen.queryByText(frase),
          `«${frase}» é «não há nada»: não pode existir num erro`,
        ).toBeNull();
      }
      expect(document.body.textContent).not.toMatch(/\bHá \d|Houve \d/);
      // R-03, Tarefa 12: nem a data de hoje nem o número grande; no erro não há algarismos.
      expect(document.body.textContent).not.toMatch(/\d/);
      expect(document.body.textContent).not.toContain(MENSAGEM_DO_BACKEND);
      expect(h1()).toHaveTextContent(T.titulo);
    },
  );

  it("as duas linhas são diferentes (sem resposta ≠ o servidor respondeu)", async () => {
    expect(T.erroSemResposta).not.toBe(T.erroServidor);
    resumoFalso.mockRejectedValue(erroSemResposta());
    await abrirInicio();
    expect(screen.queryByText(T.erroServidor)).toBeNull();
  });

  it("«Tentar outra vez» repete o GET («A tentar…» com aria-busy) e, com sucesso, mostra o resumo", async () => {
    resumoFalso.mockRejectedValueOnce(erroSemResposta());
    await abrirInicio();
    const resposta = pendente<RespostaResumo>();
    resumoFalso.mockReturnValueOnce(resposta.promessa);

    await tocar(botaoTentarOutraVez());

    expect(resumoFalso).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: T.aTentar })).toHaveAttribute("aria-busy", "true");
    resposta.resolver(resumoDeTeste());
    await assentar();
    expect(seccoes()).toHaveLength(3);
    expect(screen.queryByText(T.erroTitulo)).toBeNull();
  });

  it("se «Tentar outra vez» falha outra vez, continua a ser o erro", async () => {
    resumoFalso.mockRejectedValue(erroDe(500));
    await abrirInicio();
    await tocar(botaoTentarOutraVez());
    expect(screen.getByText(T.erroTitulo)).toBeInTheDocument();
    expect(seccoes()).toHaveLength(0);
  });
});

describe("401 (4.4)", () => {
  it("aoPerderSessao UMA vez, sem erro e sem zeros; nada de «Tentar outra vez»", async () => {
    resumoFalso.mockRejectedValue(erroDe(401));
    const sessao = await abrirInicio();

    expect(sessao.aoPerderSessao).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(T.erroTitulo)).toBeNull();
    expect(seccoes()).toHaveLength(0);
    expect(haBotaoTentarOutraVez()).toBe(false);
    expect(resumoFalso).toHaveBeenCalledTimes(1);
  });
});

describe("cada visita é uma leitura nova (secção 2)", () => {
  it("desmontar e montar outra vez pede outra vez; enquanto não chega NÃO se vêem os números da visita anterior", async () => {
    await abrirInicio();
    expect(screen.getByText(T.fotosN(3))).toBeInTheDocument();
    const { cleanup } = await import("@testing-library/react");
    cleanup();

    resumoFalso.mockReturnValueOnce(pendente<never>().promessa);
    await abrirInicio();

    expect(resumoFalso).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(T.fotosN(3))).toBeNull();
    expect(haEsqueleto()).toBe(true);
  });

  it("o resumo não vai para o armazenamento do browser", async () => {
    const guardar = vi.spyOn(Storage.prototype, "setItem");
    await abrirInicio();
    expect(guardar).not.toHaveBeenCalled();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    guardar.mockRestore();
  });
});

describe("releitura silenciosa ao voltar à aba (4.4)", () => {
  it("pede outra vez SEM esqueleto e substitui os números", async () => {
    await abrirInicio();
    const resposta = pendente<RespostaResumo>();
    resumoFalso.mockReturnValueOnce(resposta.promessa);

    await voltarAAba();

    expect(resumoFalso).toHaveBeenCalledTimes(2);
    expect(haEsqueleto()).toBe(false);
    expect(screen.getByText(T.fotosN(3))).toBeInTheDocument();
    resposta.resolver(resumoDeTeste({ fotos_pendentes: 7 }));
    await assentar();
    expect(screen.getByText(T.fotosN(7))).toBeInTheDocument();
  });

  it("uma aba que fica oculta não pede nada", async () => {
    await abrirInicio();
    await esconderAAba();
    expect(resumoFalso).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["sem resposta", erroSemResposta],
    ["500", () => erroDe(500)],
    ["corpo ilegível", erroIlegivel],
  ])(
    "se falha (%s) e já havia resumo, MANTÉM-SE e a linha diz «Pode estar desatualizado.» com «Tentar outra vez»",
    async (_n, fazer) => {
      await abrirInicio();
      resumoFalso.mockRejectedValueOnce(fazer());

      await voltarAAba();

      expect(seccoes()).toHaveLength(3);
      expect(screen.getByText(T.fotosN(3))).toBeInTheDocument();
      expect(linhaDeEstado(T.desatualizado)).not.toBeNull();
      expect(screen.queryByText(T.erroTitulo)).toBeNull();
      expect(botaoTentarOutraVez()).toBeInTheDocument();
    },
  );

  it("«Tentar outra vez» da linha repete só o GET e, com sucesso, tira a linha", async () => {
    await abrirInicio();
    resumoFalso.mockRejectedValueOnce(erroSemResposta());
    await voltarAAba();
    resumoFalso.mockClear();

    await tocar(botaoTentarOutraVez());

    expect(resumoFalso).toHaveBeenCalledTimes(1);
    expect(linhaDeEstado(T.desatualizado)).toBeNull();
    expect(seccoes()).toHaveLength(3);
  });

  it("um 401 na releitura leva ao login", async () => {
    const sessao = await abrirInicio();
    resumoFalso.mockRejectedValueOnce(erroDe(401));
    await voltarAAba();
    expect(sessao.aoPerderSessao).toHaveBeenCalledTimes(1);
  });

  it("uma releitura que traz zeros (200 válido) mostra zeros: é a verdade do servidor", async () => {
    await abrirInicio();
    resumoFalso.mockResolvedValueOnce(resumoVazio());
    await voltarAAba();
    expect(screen.getByText(T.fotos0)).toBeInTheDocument();
    expect(ligacaoDasFotos()).toBeNull();
  });
});

describe("cancelamento (desmontar) não é erro", () => {
  it("desmontar a meio aborta o pedido e nada se desenha por isso", async () => {
    let sinal: AbortSignal | undefined;
    resumoFalso.mockImplementationOnce((opcoes) => {
      sinal = opcoes?.sinal;
      return new Promise((_c, falhar) => {
        sinal?.addEventListener("abort", () => {
          falhar(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    const sessao = await abrirInicio();
    const { cleanup } = await import("@testing-library/react");

    cleanup();
    await assentar();

    expect(sinal?.aborted).toBe(true);
    expect(sessao.aoPerderSessao).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain(T.erroTitulo);
  });

  it("no StrictMode o pedido cancelado do primeiro efeito não vira erro: no fim, o resumo", async () => {
    resumoFalso.mockReset();
    resumoFalso
      .mockImplementationOnce(
        (opcoes) =>
          new Promise((_c, falhar) => {
            opcoes?.sinal?.addEventListener("abort", () => {
              falhar(new DOMException("Aborted", "AbortError"));
            });
          }),
      )
      .mockImplementation(() => Promise.resolve(resumoDeTeste()));

    await abrirInicio(undefined, { estrito: true });

    expect(screen.queryByText(T.erroTitulo)).toBeNull();
    expect(seccoes()).toHaveLength(3);
  });
});
