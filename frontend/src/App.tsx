import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { ErroDaApi } from "./lib/api/cliente";
import { obterInfo } from "./lib/api/publico";
import { ID_DA_LISTA_DA_EMENTA } from "./lib/ementa/ancoras";
import {
  TITULO_DA_PAGINA,
  guardarPosicaoAqui,
  irAoTopo,
  lerEstado,
  navegar,
  posicaoAoSair,
  rotaDe,
  useRota,
} from "./lib/rota";
import type { Pagina } from "./lib/rota";
import { Cabecalho } from "./pages/publico/Cabecalho";
import { FundoEmVideo } from "./pages/publico/FundoEmVideo";
import { ID_DE_VER_A_EMENTA } from "./pages/publico/CartaoDeCima";
import { ID_DO_TITULO_DA_EMENTA } from "./pages/publico/Ementa";
import { ID_DO_CONTEUDO_DA_INICIAL, PaginaInicial } from "./pages/publico/PaginaInicial";
import { PaginaDaEmenta } from "./pages/publico/PaginaDaEmenta";
import { Rodape } from "./pages/publico/Rodape";
import { useFundoEmVideo } from "./pages/publico/useFundoEmVideo";
import type { EstadoDaSeccao } from "./pages/publico/VisitaNos";

/**
 * A página pública: duas páginas, `/` e `/menu` (P-01, ADR 0025).
 *
 * A inicial é o cartão de cima, os eventos, a galeria e o Visita-nos; a ementa
 * tem página própria e está a um toque ("Ver o menu"). Quem abre o código da
 * mesa chega à inicial e toca uma vez; quem chega por `/menu` vê só a ementa.
 * O WiFi, a outra coisa que se procura, está a um toque no cabeçalho.
 *
 * A hierarquia é `h1` → `h2` → `h3`, sem saltos, em cada página: na inicial o
 * `h1` é o nome do bar (cartão de cima, R-02 D4) e os `h2` são as secções; na
 * ementa o `h1` é "Menu" e os `h2` são as categorias.
 *
 * Uma página só monta quando a pessoa lá chega pela primeira vez (a ementa não
 * se pede em `/`), e depois nunca desmonta: a que não está à vista fica no DOM
 * com `hidden`. É o que faz o "Voltar" devolver a pessoa ao mesmo sítio, sem
 * pedir nada outra vez nem mostrar esqueletos.
 */

/** Quanto espera o "Voltar" por um `popstate` antes de navegar à mão. */
const TEMPO_DO_RECURSO_MS = 500;

/**
 * O `/info` pede-se **aqui, uma vez, ao montar** (F3-03, secção 2).
 *
 * Três razões, e nenhuma é de arrumação: o `/info` é `no-store` de propósito,
 * por isso dois componentes a pedir o mesmo são dois pedidos numa ligação de
 * dados móveis; a F3-06 precisa do **mesmo** payload, que traz morada,
 * telefone, Instagram, `maps_url` e horário; e quem pede fica responsável por
 * distinguir "nunca configurado" de "não consegui perguntar".
 *
 * Os três estados são **três**, e o falhado não carrega payload nenhum. A
 * forma proibida está escrita no `Cabecalho.tsx`, ao lado do tipo.
 */
function App(): ReactElement {
  /*
   * O mesmo estado vai para o cabeçalho, para o cartão de cima (R-02) e para
   * a secção «Visita-nos» (F3-06a, 2.3). O `falhou` traz o estado HTTP do
   * erro — `null` quando não houve resposta — para a secção escolher a linha
   * do erro; não é payload, e o cabeçalho e o cartão de cima, que só olham
   * para o `estado`, não precisam de o saber.
   */
  const [info, setInfo] = useState<EstadoDaSeccao>({ estado: "a-carregar" });
  const [tentativa, setTentativa] = useState(0);
  // Quem espera pelo fim da tentativa em curso (o «A tentar…» da secção).
  const aoAcabar = useRef<(() => void) | null>(null);

  /*
   * O pedido é cancelado ao desmontar, e isso não é higiene abstrata: em
   * `React.StrictMode` os efeitos correm duas vezes em desenvolvimento, e
   * sem isto ficavam dois `/info` no ar — numa rota que é `no-store` de
   * propósito e numa ligação de dados móveis. É o mesmo que a `Ementa` faz.
   *
   * O «Tentar outra vez» muda a `tentativa` e **não** volta a `a-carregar`:
   * isso fazia a secção piscar para o esqueleto e o foco perder-se.
   */
  useEffect(() => {
    const cancelamento = new AbortController();
    let montado = true;

    async function perguntar(): Promise<void> {
      try {
        const resposta = await obterInfo({ sinal: cancelamento.signal });
        if (montado) setInfo({ estado: "pronto", info: resposta });
      } catch (erro) {
        // "Não consegui perguntar" fica a ser isso mesmo. Reescrevê-lo como
        // `{ wifi: { rede: null … } }` seria o site a **afirmar** que não há
        // WiFi, morada, telefone nem horário — e a F3-06 herda estes estados
        // (F3-03, 6.5).
        //
        // O `montado` é o que impede o cancelamento de passar por falha: um
        // pedido que **nós** abortámos não é uma resposta que não chegou.
        //
        // O estado HTTP é o que a secção usa para escolher a linha do erro
        // (F3-06a, 2.3); `null` é «não houve resposta» (rede, DNS, prazo, ou
        // um erro que nem é da API). Não é payload: o falhado continua a não
        // trazer informação nenhuma.
        if (montado) {
          setInfo({
            estado: "falhou",
            estadoHttp: erro instanceof ErroDaApi ? erro.estado : null,
          });
        }
      } finally {
        if (montado) {
          aoAcabar.current?.();
          aoAcabar.current = null;
        }
      }
    }

    void perguntar();

    return () => {
      montado = false;
      cancelamento.abort();
    };
  }, [tentativa]);

  // Cumpre-se quando a tentativa acaba, bem ou mal; nunca rejeita.
  const tentarOutraVez = useCallback(
    () =>
      new Promise<void>((cumprir) => {
        // Cumpre a promessa anterior antes de a substituir: ninguém fica à espera para sempre.
        aoAcabar.current?.();
        aoAcabar.current = cumprir;
        setTentativa((anterior) => anterior + 1);
      }),
    [],
  );

  // R-05: o fundo em vídeo e a sua pausa. Vive aqui, e não numa página, para que
  // haja um só `<video>` ao ir de `/` para `/menu` e voltar.
  const { podeTocar, pausado, alternarPausa } = useFundoEmVideo();

  // R-05: o fundo de recurso do `body` (bordo-noite) enquanto o vídeo não
  // chega. O `body` é partilhado com a gestão, por isso é uma classe que só
  // a página pública põe e tira.
  useLayoutEffect(() => {
    document.body.classList.add("fundo-publico");
    return () => document.body.classList.remove("fundo-publico");
  }, []);

  const rota = useRota();
  const [montadas, setMontadas] = useState(() => ({
    inicial: rota.pagina === "inicial",
    ementa: rota.pagina === "ementa",
  }));
  // O padrão do React para ajustar estado a uma mudança de entrada: durante o render.
  if (!montadas[rota.pagina]) setMontadas({ ...montadas, [rota.pagina]: true });

  /*
   * O browser deixa de repor a posição sozinho: com as duas páginas no mesmo
   * documento ele repunha a da outra. Repõe-se à mão (abaixo) e repõe-se o
   * valor anterior ao desmontar.
   */
  useEffect(() => {
    const anterior = history.scrollRestoration;
    history.scrollRestoration = "manual";
    return () => {
      history.scrollRestoration = anterior;
    };
  }, []);

  const paginaAnterior = useRef<Pagina | null>(null);
  // Um «Voltar» já pediu `history.back()` e o `popstate` ainda não chegou.
  const aVoltar = useRef(false);
  // O recurso do "Voltar" se o `history.back()` não gerar `popstate`.
  const recurso = useRef<number | null>(null);
  const montadaAntes = useRef({ inicial: false, ementa: false });

  /*
   * Título, posição e foco, por esta ordem e antes da pintura. A primeira
   * pintura (e a segunda corrida do StrictMode) não mexe na posição nem no
   * foco: o browser decide. Uma página que monta agora vai ao topo, nunca a uma
   * posição guardada de uma página que ainda não existia. O `scrollTo` vem
   * antes do foco, e o foco não desloca (`preventScroll`).
   */
  useLayoutEffect(() => {
    document.title = TITULO_DA_PAGINA[rota.pagina];

    const anterior = paginaAnterior.current;
    paginaAnterior.current = rota.pagina;
    const jaEstavaMontada = montadaAntes.current[rota.pagina];
    montadaAntes.current[rota.pagina] = true;

    if (anterior === null || anterior === rota.pagina) return;

    /*
     * Um modal aberto na página que fica escondida (o Visualizador, a Folha de
     * envio) não pode ficar aberto: o «recuar» do browser muda de página com
     * ele aberto, e ficava o diálogo e o `overflow: hidden` no `<body>`, sem
     * a ementa deslizar. O `close()` dispara o evento `close` e os
     * componentes limpam o estado e o travão: o Visualizador pelo `onClose`,
     * que pede ao dono do estado para fechar; a Folha reabre-se a si própria
     * (`showModal`) e fecha-se de seguida por `aoFechar`, num ciclo de
     * reabrir e fechar que acaba com o diálogo fechado.
     */
    document.querySelectorAll<HTMLDialogElement>("main[hidden] dialog[open]").forEach((dialogo) => {
      dialogo.close();
    });

    window.scrollTo({
      top: jaEstavaMontada ? (lerEstado(history.state)?.scrollY ?? 0) : 0,
      behavior: "instant",
    });
    const alvo = document.getElementById(
      rota.pagina === "ementa" ? ID_DO_TITULO_DA_EMENTA : ID_DE_VER_A_EMENTA,
    );
    alvo?.focus({ preventScroll: true });
  }, [rota.pagina]);

  /*
   * Os chips e o «Saltar para o conteúdo» são `<a href="#…">` que o browser
   * segue sozinho, e nada grava a posição da entrada de onde se sai. Com a
   * restauração manual, recuar para ela levava ao topo. Grava-se aqui, em
   * captura e antes do browser saltar, só em ligações de fragmento.
   */
  useEffect(() => {
    function aoClicarNumFragmento(evento: MouseEvent): void {
      const alvo = evento.target;
      if (!(alvo instanceof Element)) return;
      const ligacao = alvo.closest("a");
      if (ligacao?.getAttribute("href")?.startsWith("#") !== true) return;
      guardarPosicaoAqui();
    }
    document.addEventListener("click", aoClicarNumFragmento, true);
    return () => {
      document.removeEventListener("click", aoClicarNumFragmento, true);
    };
  }, []);

  /*
   * Os chips da ementa criam entradas de fragmento. Com `scrollRestoration`
   * manual o recuar entre elas já não repõe a posição, por isso repõe-se aqui:
   * só quando a página não mudou (numa mudança de página este ouvinte corre
   * antes do render e a página ainda é a anterior).
   *
   * Corre também no `popstate` que o próprio toque num chip gera (o browser
   * segue o `href="#…"` e dispara-o). Aí o browser já deslizou para a secção
   * (ou está a deslizar) e o `scrollIntoView` pede o mesmo alvo outra vez:
   * o duplo deslize é inofensivo, porque os dois acabam no mesmo sítio.
   */
  useEffect(() => {
    function aoRecuar(): void {
      aVoltar.current = false;
      if (recurso.current !== null) window.clearTimeout(recurso.current);
      recurso.current = null;
      if (rotaDe(location.pathname).pagina !== paginaAnterior.current) return;
      if (location.hash === "") {
        // A entrada sem fragmento (depois de recuar por cima dos chips): a
        // posição que ela guardou.
        window.scrollTo({ top: lerEstado(history.state)?.scrollY ?? 0, behavior: "instant" });
        return;
      }
      // Os ids são slugs: não precisam de descodificação.
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
    }
    /*
     * A página sai (o `back()` carregou outro documento, ou vai para a cache
     * de recuar e avançar): o recurso já não tem nada a fazer. Solta-se
     * também a guarda, senão uma página reposta da cache ficava com o
     * "Voltar" morto.
     */
    function aoSair(): void {
      if (recurso.current !== null) window.clearTimeout(recurso.current);
      recurso.current = null;
      aVoltar.current = false;
    }
    window.addEventListener("popstate", aoRecuar);
    window.addEventListener("pagehide", aoSair);
    return () => {
      window.removeEventListener("popstate", aoRecuar);
      window.removeEventListener("pagehide", aoSair);
      if (recurso.current !== null) window.clearTimeout(recurso.current);
    };
  }, []);

  /*
   * Quem veio da inicial por um toque recua com `history.back()` (a posição
   * volta com a entrada). Quem entrou direto em `/menu`, ou veio por um chip
   * (entrada de fragmento sem estado nosso), não tem inicial para onde recuar:
   * `navegar("/")`, com a posição que a inicial deixou.
   */
  const voltar = useCallback(() => {
    if (lerEstado(history.state)?.de === "inicial") {
      // Dois toques antes do `popstate` recuavam duas entradas.
      if (aVoltar.current) return;
      aVoltar.current = true;
      guardarPosicaoAqui();
      history.back();
      /*
       * Há `back()` que não gera `popstate`. O caso real: recarregar
       * `/menu` e tocar em "Voltar". O `de` sobreviveu ao reload, mas a
       * entrada da inicial é do documento de antes, e o `back()` vai buscá-la
       * à rede em vez de a repor aqui. Com a rede lenta o temporizador
       * dispara antes de o documento novo chegar: a inicial pisca (a do
       * `navegar`) e depois carrega a que o `back()` pediu. Com a rede
       * rápida a página sai antes e o `pagehide` limpa o temporizador. Sem
       * entrada anterior nenhuma, o `back()` não faz nada e a guarda ficava
       * presa. Passado o tempo sem `popstate`, solta-se e navega-se à mão.
       */
      recurso.current = window.setTimeout(() => {
        recurso.current = null;
        if (!aVoltar.current) return;
        aVoltar.current = false;
        navegar("/", { estado: { scrollY: posicaoAoSair("inicial") ?? 0 } });
      }, TEMPO_DO_RECURSO_MS);
    } else {
      navegar("/", { estado: { scrollY: posicaoAoSair("inicial") ?? 0 } });
    }
  }, []);

  /*
   * O logótipo do cabeçalho (R-04, ADR 0031). Na inicial leva ao topo, sem
   * entrada nova no histórico e sem mexer no foco.
   *
   * Na ementa leva **sempre ao topo da inicial** (decisão do Tomás,
   * 2026-12-11), e é aí que se separa do «Voltar», que devolve a pessoa à
   * posição onde estava. Empurra `/` com `scrollY: 0`, sem aproveitar a
   * posição guardada nem recuar no histórico. O resto é o de qualquer
   * mudança de página pelo `navegar`: título, topo e o foco no «Ver o menu»
   * (o efeito de layout mais acima), como no «Voltar» de quem entrou direto
   * em `/menu`.
   */
  const irParaOInicio = useCallback(() => {
    if (rotaDe(location.pathname).pagina === "inicial") irAoTopo();
    else navegar("/", { estado: { scrollY: 0 } });
  }, []);

  return (
    /*
     * O invólucro da página pública (R-02, secção 2 e 3.1; R-05). Desde o R-05
     * é escuro e transparente: o vídeo e o véu (z-index negativo) pintam o
     * fundo, e é a transparência que os deixa ver. Os papéis são os do escuro;
     * o creme vive só nos cartões. O `min-h-dvh` leva-o até ao fundo da janela
     * quando a página é curta, e a coluna flex leva lá o rodapé.
     *
     * Tudo o que o `App` desenha fica cá dentro, as Folhas incluídas: um
     * `<dialog>` herda os papéis do antepassado no DOM, e não da camada de
     * topo. Por isso quem tem de ser painel ou creme escreve o seu próprio
     * âmbito (o Visualizador, o rodapé, os cartões).
     */
    <div className="superficie-escura sobre-o-video flex min-h-dvh flex-col bg-transparent">
      {/* O fundo em vídeo (R-05): fora dos `<main>`, decorativo, atrás de tudo. */}
      <FundoEmVideo ativo={podeTocar && !pausado} />
      {/*
       * O mesmo cabeçalho nas duas páginas. A ligação de salto vai para o
       * `<main id="conteudo">` na inicial e, na ementa, para a lista: aí
       * passa por cima do "Voltar" e dos chips, que são as paragens que ela
       * existe para saltar (F3-03, 5.2).
       */}
      <Cabecalho
        info={info}
        destinoDoSalto={
          rota.pagina === "ementa" ? ID_DA_LISTA_DA_EMENTA : ID_DO_CONTEUDO_DA_INICIAL
        }
        aoIrParaOInicio={irParaOInicio}
        fundo={podeTocar ? { pausado, aoAlternar: alternarPausa } : undefined}
      />
      {/*
       * Cada página é o seu `<main>`, que já desconta o cabeçalho
       * (`pt-cabecalho`): um elemento fixo sai do fluxo, e sem esta folga o
       * primeiro título nasce por baixo dele. **Nenhum teste de âncoras
       * apanha isto**, porque todos deslizam a página antes de medir (F3-03,
       * secção 2 e 4.4). Nenhuma secção volta a descontá-lo.
       */}
      {montadas.inicial && (
        <PaginaInicial
          escondida={rota.pagina !== "inicial"}
          info={info}
          aoTentarOutraVez={tentarOutraVez}
        />
      )}
      {montadas.ementa && <PaginaDaEmenta escondida={rota.pagina !== "ementa"} aoVoltar={voltar} />}
      {/*
       * Fora do `<main>`, dentro do invólucro: é o `contentinfo` da página
       * (R-02, 3.9). O `mt-auto` (o invólucro é uma coluna flex) empurra-o
       * para o fundo da janela quando a página é curta: a `/menu` com uma
       * pesquisa de poucos resultados, vazia ou com erro. Sem ele o rodapé
       * ficava a meio do ecrã, com creme por baixo. O `hidden` dos `<main>`
       * continua a esconder: nem o `flex` nem o `mt-auto` mexem no `display`
       * deles. Numa página comprida a margem automática é zero: a folga de
       * 32 px entre o conteúdo e o rodapé é o `pb-8` de cada `<main>` (numa
       * coluna flex as margens não colapsam, e o `mt-8` do rodapé perdia-se).
       */}
      <Rodape margem="mt-auto" />
    </div>
  );
}

export default App;
