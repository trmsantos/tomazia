import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";

import { Botao, classesDeBotao } from "../../components/ui/Botao";
import { Esqueleto, RegiaoEmCarga } from "../../components/ui/Esqueleto";
import { EstadoVazio } from "../../components/ui/EstadoVazio";
import { juntar } from "../../components/ui/juntar";
import { ErroDaApi } from "../../lib/api/cliente";
import { obterGaleria } from "../../lib/api/publico";
import type { Galeria as RespostaDaGaleria } from "../../lib/api/publico";
import { srcsetDe } from "../../lib/imagens/versoes";
import { FolhaEnviarFoto } from "./FolhaEnviarFoto";
import { VisualizadorDeFotos } from "./VisualizadorDeFotos";

/**
 * A secção "Galeria" (`docs/ecras/F3-05.md`, secção 3) — a quinta secção
 * pública, a seguir aos eventos.
 *
 * **Ao contrário dos eventos, a galeria nunca desaparece** (2.1): o `<h2>`
 * existe nos seis estados de 12.1, incluindo o vazio e o erro — é a mesma
 * regra 10 do `CLAUDE.md` que já governa a ementa e os eventos, aplicada
 * aqui com uma diferença: aqui "não há fotos" é o estado de lançamento, não
 * um caso de borda, e tem texto de convite próprio (`EstadoVazio`).
 *
 * **O slide (`docs/ecras/F3-10.md`, ADR 0021).** `GET /galeria` devolve todas
 * as aprovadas, mais recentes primeiro; o slide leva as dez primeiras e não
 * há "Ver mais fotos". É scroll nativo com `scroll-snap` em classes (sem
 * `style` inline, CSP) e sem nenhum temporizador a mexer-lhe.
 *
 * **Como se decide a foto atual** (testável em jsdom, que não faz layout):
 * o índice vive em estado. Os botões e as setas mudam-no e chamam
 * `scrollTo({ left })` na faixa; o gesto (scroll nativo) lê-se do
 * `scrollLeft` dividido pelo passo entre itens, no evento `scroll`, e só conta
 * quando a faixa assenta numa foto. Durante um deslize pedido por botão o
 * `destinoRef` ignora os scrolls intermédios, para a posição não piscar.
 *
 * **Três de cada vez no computador (R-06, ADR 0033).** A partir de 1024 px a
 * faixa ocupa a coluna entre as setas e mostra três fotos, alinhadas pelo
 * início (`snap-start`); as setas continuam a andar uma. O `indice` passa a ser
 * a primeira foto à vista, e nunca passa de `total − fotosVisiveis`: a última
 * posição é a que já mostra a última foto. Quantas cabem vem de um só
 * `matchMedia`, sem medir o DOM.
 *
 * O Visualizador e a Folha de envio vivem aqui, fora da `<ul>` (3): dois
 * `<dialog>` que a `Galeria` mantém montados o tempo todo, abertos ou não,
 * e aos quais só passa o que decide quando se abrem.
 */

const TEXTOS = {
  titulo: "Galeria",
  enviarUmaFoto: "Enviar uma foto",
  vazioTitulo: "Ainda não há fotos.",
  vazioLinha: "Sê o primeiro a mostrar uma noite no bar.",
  erroTitulo: "Não consegui carregar a galeria.",
  erroSemResposta: "Verifica a ligação e tenta outra vez.",
  erroComResposta: "O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  tentarOutraVez: "Tentar outra vez",
  aTentar: "A tentar…",
  grupo: "Fotos do bar",
  fotoAnterior: "Foto anterior",
  fotoSeguinte: "Foto seguinte",
  altSemLegenda: "Fotografia do bar enviada por um cliente.",
} as const;

const ID_DA_SECCAO = "galeria";
const ID_DO_TITULO = "titulo-galeria";

/** Quantas fotos entram no slide: as mais recentes (F3-10, 1.1). */
const MAXIMO_NO_SLIDE = 10;

/** Quanto o scroll pode faltar para a foto, em px, e ainda contar como "assentou". */
const TOLERANCIA_PX = 2;

/** A largura a partir da qual cabem três fotos: o `lg` do Tailwind (R-05, R-06). */
const CONSULTA_DO_COMPUTADOR = "(min-width: 1024px)";

/** O mesmo prazo da ementa e dos eventos: mais e a pessoa já saiu, menos e uma rede fraca falha. */
const PRAZO_MS = 10_000;

/**
 * A largura em que a foto do slide se mostra, para o browser escolher a versão
 * (F3-12).
 *
 * Medida no Playwright (`getBoundingClientRect().width` do `<img>`, DPR 1):
 * 288 px a 320, 328 a 360, 358 a 390, 380 a 412 e 608 a 768 e 1023. É 100vw −
 * 32 px (a margem da coluna e o `p-1` do item, que a `-m-1` da faixa devolve)
 * até a coluna chegar aos 640 px (`--coluna-publica`), 608 daí em diante.
 *
 * No `lg:` (R-06) a faixa leva três fotos entre as setas: 270,5 a 1024, 295,8
 * a 1100 e 309,2 a 1140, 1440 e 1920. É um terço de 100vw − 213 px (as
 * margens, as duas setas de 58,2 px com o espaço delas e os dois `gap-2`) até
 * a coluna parar nos 1140 px, e 310 daí em diante.
 */
const SIZES_DA_FOTO =
  "(min-width: 1140px) 310px, (min-width: 1024px) calc((100vw - 213px) / 3), (min-width: 640px) 608px, calc(100vw - 32px)";

/**
 * As fotos do slide cedem a rede ao cartaz do primeiro evento, que é o
 * elemento LCP da inicial quando há eventos (F3-12, ADR 0030).
 *
 * Sem isto, o Chrome subia a primeira foto (a `eager`) a `High` em parte das
 * corridas do Lighthouse, e ela dividia a banda com o cartaz em pé de
 * igualdade. Medido a 2026-12-11, nove corridas: mediana do LCP 5058 → 4912 ms
 * com eventos; sem eventos, com a foto como elemento LCP, 3404 → 3394 ms
 * (3 corridas). O ganho é pequeno e as corridas lentas continuam, quando a
 * resposta da galeria chega antes da dos eventos e as fotos são pedidas
 * primeiro (ADR 0030, «Resultado do Q-01»).
 */
const PRIORIDADE_DA_FOTO = "low";

/** Uma foto da resposta pública, sem repetir o caminho do tipo gerado. */
export type FotoPublica = RespostaDaGaleria["fotos"][number];

type EstadoDaGaleria =
  | { estado: "a-carregar" }
  | { estado: "pronto"; fotos: FotoPublica[] }
  | { estado: "falhou"; semResposta: boolean };

/**
 * O nome do erro, lido sem acreditar na forma dele. `null` é "não sei", não
 * "não é um cancelamento" — a mesma função da `Ementa` e dos `Eventos`,
 * repetida aqui pela razão que a regra 10 do `CLAUDE.md` dá: um guarda que
 * confunda "não encontrei" com "não consegui procurar" decide ao contrário.
 */
function nomeDoErro(erro: unknown): string | null {
  if (typeof erro !== "object" || erro === null || !("name" in erro)) return null;
  return String((erro as { name: unknown }).name);
}

/**
 * A linha de posição (R-06): «Foto N de M.» com uma foto à vista, «Fotos A a B
 * de M.» com duas ou mais. Com menos fotos do que as que cabem, conta as que há.
 */
export function textoDaPosicao(indice: number, visiveis: number, total: number): string {
  const ultimaAVista = Math.min(indice + visiveis, total);
  if (ultimaAVista - indice < 2) return `Foto ${String(indice + 1)} de ${String(total)}.`;
  return `Fotos ${String(indice + 1)} a ${String(ultimaAVista)} de ${String(total)}.`;
}

/** Quantas fotos cabem na faixa agora. Sem `matchMedia` (um browser muito antigo), uma. */
function lerFotosVisiveis(): 1 | 3 {
  if (typeof window.matchMedia !== "function") return 1;
  return window.matchMedia(CONSULTA_DO_COMPUTADOR).matches ? 3 : 1;
}

/** O `alt` de cada foto (5.4): a descrição, ou a frase genérica — nunca vazio. */
export function altDaFoto(foto: FotoPublica): string {
  return foto.descricao ?? TEXTOS.altSemLegenda;
}

/**
 * O lugar de uma seta no esqueleto do computador: uma caixa com as classes do
 * botão e a mesma letra, invisível, para medir o mesmo que a seta e a faixa
 * ficar com a mesma largura (a largura da seta vem da letra, não de um token).
 */
function LugarDaSeta({ letra }: { letra: string }): ReactElement {
  return (
    <div
      aria-hidden="true"
      className={juntar(classesDeBotao("secundario"), "invisible hidden lg:inline-flex")}
    >
      <span className="text-titulo">{letra}</span>
    </div>
  );
}

/**
 * O esqueleto do slide (F3-10, 4.1): um quadrado e a linha dos controlos
 * reservada, sem botões. A região leva `aria-busy`; o que está dentro, não é
 * lido.
 *
 * No `lg:` (R-06) copia a linha do slide: o lugar das duas setas, e entre
 * elas três quadrados com as mesmas classes de largura dos itens, para cada
 * um ter a altura de uma foto e a página não saltar quando elas chegam.
 */
function EsqueletoDoSlide(): ReactElement {
  return (
    <RegiaoEmCarga ocupada className="mx-auto max-w-coluna px-4">
      <div className="lg:flex lg:items-center lg:gap-x-4">
        <LugarDaSeta letra="‹" />
        <div className="-m-1 flex min-w-0 gap-2 lg:flex-1">
          {[0, 1, 2].map((posicao) => (
            <div
              key={posicao}
              className={juntar(
                "w-full shrink-0 p-1 lg:basis-[calc((100%-2*var(--espaco-2))/3)]",
                posicao > 0 && "hidden lg:block",
              )}
            >
              <Esqueleto largura="full" forma="foto" />
            </div>
          ))}
        </div>
        <LugarDaSeta letra="›" />
      </div>
      <div aria-hidden="true" className="min-h-toque pt-2" />
    </RegiaoEmCarga>
  );
}

/**
 * Um item do slide, com o mesmo cuidado do cartaz de evento (`Eventos.tsx`,
 * `CartaoDoEvento`): se a imagem falhar a chegar (um 404, por exemplo),
 * mostra-se uma caixa neutra do mesmo tamanho em vez do ícone nativo de
 * imagem partida do browser — sugestão da ui-ux, confirmada com um 404 a
 * sério: sem isto, o Chromium desenha o próprio ícone, mais o `alt` como
 * texto corrido por baixo dele.
 *
 * O botão tem o `bg-esqueleto` por trás (ADR 0024): é o esqueleto da imagem
 * `lazy`, que aparece logo e fica tapado quando a foto chega. A `<img>` é
 * `block` para não deixar a folga da linha de texto por baixo dela, que
 * aparecia como uma faixa do esqueleto debaixo de cada foto.
 */
function ItemDoSlide({
  foto,
  primeira,
  focavel,
  referenciaDoBotao,
  onAbrir,
  onFocar,
}: {
  foto: FotoPublica;
  primeira: boolean;
  focavel: boolean;
  referenciaDoBotao: (botao: HTMLButtonElement | null) => void;
  onAbrir: () => void;
  onFocar: () => void;
}): ReactElement {
  const [falhou, setFalhou] = useState(false);
  /*
   * F3-12 (ADR 0030), a mesma volta do cartaz: o primeiro `error` com `srcset`
   * tira-o e a foto tenta outra vez só com o original; a caixa neutra fica para
   * quando o original também falha, ou para o primeiro `error` sem `srcset`.
   */
  const [versaoFalhou, setVersaoFalhou] = useState(false);
  const srcset = versaoFalhou ? undefined : srcsetDe(foto.ficheiro);

  // `p-1` (4 px) = `--espessura-foco` + `--afastamento-foco`: a folga onde
  // o anel de foco cabe sem o `overflow-x-auto` da faixa o cortar. No `lg:`
  // cada item é um terço da faixa menos os dois `gap-2` entre os três (R-06).
  return (
    <li className="w-full shrink-0 snap-center snap-always p-1 lg:basis-[calc((100%-2*var(--espaco-2))/3)] lg:snap-start">
      {/* O botão herda o `alt` da `<img>` como nome acessível, sem
          `aria-label` próprio (3, 5.4) — exceto quando a imagem falha: aí
          não há `alt` nenhum para herdar (a caixa neutra é decorativa), e
          só nesse estado o botão ganha o seu próprio `aria-label`. */}
      <button
        ref={referenciaDoBotao}
        type="button"
        tabIndex={focavel ? 0 : -1}
        aria-label={falhou ? altDaFoto(foto) : undefined}
        className="block w-full rounded-pequeno bg-esqueleto"
        onClick={onAbrir}
        onFocus={onFocar}
      >
        {falhou ? (
          <div
            aria-hidden="true"
            className="aspect-foto w-full rounded-pequeno border border-fio-interno bg-fio-interno"
          />
        ) : (
          <img
            src={`/media/${foto.ficheiro}`}
            srcSet={srcset}
            sizes={srcset === undefined ? undefined : SIZES_DA_FOTO}
            alt={altDaFoto(foto)}
            loading={primeira ? "eager" : "lazy"}
            fetchPriority={PRIORIDADE_DA_FOTO}
            decoding="async"
            draggable={false}
            onError={() => {
              if (srcset !== undefined) setVersaoFalhou(true);
              else setFalhou(true);
            }}
            className="block aspect-foto w-full rounded-pequeno border border-fio-interno object-cover"
          />
        )}
      </button>
    </li>
  );
}

/**
 * As posições de scroll de cada foto, em px, a contar do primeiro item. Cada
 * `offsetLeft` é arredondado à parte, por isso o erro não cresce com o índice
 * (um passo único, multiplicado pelo índice, fazia-o crescer).
 */
function posicoesDaFaixa(faixa: HTMLElement): number[] {
  const itens = Array.from(faixa.children) as HTMLElement[];
  const origem = itens[0]?.offsetLeft ?? 0;
  return itens.map((item) => item.offsetLeft - origem);
}

export function Galeria(): ReactElement {
  const [estado, setEstado] = useState<EstadoDaGaleria>({ estado: "a-carregar" });
  const [tentativa, setTentativa] = useState(0);
  const [aTentar, setATentar] = useState(false);
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [indiceAberto, setIndiceAberto] = useState<number | null>(null);
  const [indice, setIndice] = useState(0);
  const [fotosVisiveis, setFotosVisiveis] = useState<1 | 3>(lerFotosVisiveis);
  /**
   * A foto com o foco: a que recebeu o foco por último, ou para onde as setas
   * do teclado o levaram. No computador é separada do `indice` (a primeira à
   * vista): o teclado anda por todas as fotos e só empurra a janela quando sai
   * dela. Não precisa de se limpar: só conta enquanto está à vista (`focavel`).
   */
  const [fotoComFoco, setFotoComFoco] = useState<number | null>(null);

  const faixaRef = useRef<HTMLUListElement>(null);
  const botoesRef = useRef<(HTMLButtonElement | null)[]>([]);
  /** A foto para onde um botão ou seta mandou a faixa; enquanto não chega, os scrolls intermédios não contam. */
  const destinoRef = useRef<number | null>(null);
  /** A foto que recebe o foco quando o Visualizador fecha. */
  const focarAoFecharRef = useRef<number | null>(null);
  /** O `fotosVisiveis` do desenho anterior, para o efeito abaixo só agir quando ele muda. */
  const visiveisAntesRef = useRef(fotosVisiveis);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia(CONSULTA_DO_COMPUTADOR);
    const mudar = (evento: MediaQueryListEvent): void => {
      setFotosVisiveis(evento.matches ? 3 : 1);
    };
    consulta.addEventListener("change", mudar);
    return () => {
      consulta.removeEventListener("change", mudar);
    };
  }, []);

  useEffect(() => {
    const controlo = new AbortController();
    const prazo = window.setTimeout(() => {
      controlo.abort(new DOMException("prazo", "TimeoutError"));
    }, PRAZO_MS);

    obterGaleria({ sinal: controlo.signal })
      .then((resposta) => {
        if (controlo.signal.aborted) return;
        setEstado({ estado: "pronto", fotos: resposta.fotos });
        setIndice(0);
        destinoRef.current = null;
        setATentar(false);
      })
      .catch((erro: unknown) => {
        if (erro instanceof ErroDaApi) {
          setEstado({ estado: "falhou", semResposta: erro.estado === null });
          setATentar(false);
          return;
        }
        if (controlo.signal.aborted || nomeDoErro(erro) === "AbortError") return;
        setEstado({ estado: "falhou", semResposta: false });
        setATentar(false);
      })
      .finally(() => {
        window.clearTimeout(prazo);
      });

    return () => {
      window.clearTimeout(prazo);
      controlo.abort();
    };
  }, [tentativa]);

  // `scrollend` (onde o browser o tem) diz que o deslize acabou, tenha chegado
  // ao destino ou não. O ESLint não conhece `onScrollEnd`, por isso ouve-se à mão.
  const haFaixa = estado.estado === "pronto" && estado.fotos.length > 0;
  useEffect(() => {
    const faixa = faixaRef.current;
    if (faixa === null) return;
    const largar = (): void => {
      destinoRef.current = null;
    };
    faixa.addEventListener("scrollend", largar);
    return () => {
      faixa.removeEventListener("scrollend", largar);
    };
  }, [haFaixa]);

  // O Visualizador devolve o foco ao botão que o abriu; se a pessoa mudou de
  // foto lá dentro, o foco vai antes para a foto onde ele acabou (F3-10, 6).
  // Este efeito corre depois do dele (filho primeiro), por isso ganha.
  useEffect(() => {
    if (indiceAberto !== null || focarAoFecharRef.current === null) return;
    botoesRef.current[focarAoFecharRef.current]?.focus();
    focarAoFecharRef.current = null;
  }, [indiceAberto]);

  // As mais recentes primeiro: a resposta já vem ordenada assim.
  const fotos = estado.estado === "pronto" ? estado.fotos.slice(0, MAXIMO_NO_SLIDE) : [];
  /** A última posição possível: a que já mostra a última foto (R-06). */
  const ultimoInicio = Math.max(0, fotos.length - fotosVisiveis);
  /**
   * O `indice` já limitado. Ao atravessar os 1024 px o `indice` só é corrigido
   * no efeito, depois do desenho: lido assim, o texto, as setas e a paragem de
   * tabulação nunca mostram, nem por um desenho, uma posição impossível.
   */
  const indiceEfetivo = Math.min(indice, ultimoInicio);

  /**
   * Leva a faixa à foto `destino`, ou à última posição possível se ele passar
   * dela. Sem `behavior`, o `motion-safe:scroll-smooth` da faixa decide.
   */
  function irPara(pedido: number, instantaneo = false): void {
    const faixa = faixaRef.current;
    if (faixa === null) return;
    const destino = Math.min(Math.max(pedido, 0), ultimoInicio);
    const primeiro = faixa.children[0] as HTMLElement | undefined;
    const alvo = faixa.children[destino] as HTMLElement | undefined;
    if (primeiro === undefined || alvo === undefined) return;

    setIndice(destino);
    const left = alvo.offsetLeft - primeiro.offsetLeft;
    // Se a faixa já lá está o browser não dispara `scroll`, e um destino
    // marcado nunca se limparia: os scrolls seguintes seriam ignorados.
    destinoRef.current = Math.abs(faixa.scrollLeft - left) <= TOLERANCIA_PX ? null : destino;
    faixa.scrollTo(instantaneo ? { left, behavior: "instant" } : { left });
  }

  // Ao atravessar os 1024 px (Review Focus 2) o `indice` é limitado como no
  // `irPara`, e a faixa leva-se, sem animação, à foto onde estava. Não corre
  // ao montar: aí a faixa já está no início.
  useEffect(() => {
    if (visiveisAntesRef.current === fotosVisiveis) return;
    visiveisAntesRef.current = fotosVisiveis;
    irPara(indice, true);
    // Só a mudança do número de fotos à vista conta; o `indice` lê-se como está.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fotosVisiveis]);

  function andar(passo: -1 | 1): boolean {
    const destino = indiceEfetivo + passo;
    if (destino < 0 || destino > ultimoInicio) return false;
    irPara(destino);
    return true;
  }

  function aoDeslizar(): void {
    const faixa = faixaRef.current;
    if (faixa === null) return;
    const posicoes = posicoesDaFaixa(faixa);
    // A foto mais perto do scroll; só conta quando a faixa assenta nela, e não a cada pixel (3.7).
    let chegou = 0;
    for (let i = 1; i < posicoes.length; i += 1) {
      const candidata = posicoes[i] ?? 0;
      const atual = posicoes[chegou] ?? 0;
      if (Math.abs(faixa.scrollLeft - candidata) < Math.abs(faixa.scrollLeft - atual)) chegou = i;
    }
    // No fim da faixa, com três à vista, a última posição de scroll pode não
    // pôr a foto `total − 3` exatamente na borda (larguras arredondadas): o fim
    // conta como a última posição possível, e nada passa dela (R-06).
    const fim = faixa.scrollWidth - faixa.clientWidth;
    if (fim > 0 && faixa.scrollLeft >= fim - TOLERANCIA_PX) chegou = ultimoInicio;
    else if (Math.abs(faixa.scrollLeft - (posicoes[chegou] ?? 0)) > TOLERANCIA_PX) return;
    chegou = Math.min(chegou, ultimoInicio);

    if (destinoRef.current !== null) {
      if (chegou === destinoRef.current) destinoRef.current = null;
      return;
    }
    setIndice(chegou);
  }

  /** O deslize acabou ou a pessoa pegou na faixa: já não há destino pedido por esperar. */
  function largarODestino(): void {
    destinoRef.current = null;
  }

  /*
   * A paragem de tabulação da faixa (o `tabindex` 0 de um só botão): a foto
   * com o foco, se ainda está à vista, ou a primeira à vista. No telemóvel só
   * há uma à vista e dá sempre o `indice`, como antes; no computador, fechar o
   * Visualizador na 7.ª deixa a faixa em 5 a 7 e o foco na 7.ª, que tem de
   * continuar a ser a paragem (Review Focus 3).
   */
  const focavel =
    fotoComFoco !== null &&
    fotoComFoco >= indiceEfetivo &&
    fotoComFoco < indiceEfetivo + fotosVisiveis
      ? fotoComFoco
      : indiceEfetivo;

  /*
   * As setas do teclado (F3-10, 3.5). No telemóvel andam a faixa e o foco fica
   * onde está, como sempre. No computador (R-06) levam o foco de foto em foto,
   * por todas, e a janela só anda quando o foco sai dela: sem isto, a 2.ª e a
   * 3.ª foto só se alcançavam depois de empurrar a janela, e a 6.ª e a 7.ª
   * nunca chegavam a ser paragem de tabulação.
   */
  function aoTeclar(evento: KeyboardEvent<HTMLElement>): void {
    if (evento.key !== "ArrowLeft" && evento.key !== "ArrowRight") return;
    const passo = evento.key === "ArrowLeft" ? -1 : 1;
    if (fotosVisiveis === 1) {
      if (andar(passo)) evento.preventDefault();
      return;
    }

    // Parte da foto `focavel`, não do foco do DOM: depois de um scroll com a roda
    // o foco pode estar numa foto que já saiu da janela.
    const destino = focavel + passo;
    if (destino < 0 || destino >= fotos.length) return;
    evento.preventDefault();
    if (destino < indiceEfetivo) irPara(destino);
    else if (destino >= indiceEfetivo + fotosVisiveis) irPara(destino - fotosVisiveis + 1);
    setFotoComFoco(destino);
    // Sem `preventScroll`, o browser puxava a foto para a vista por conta
    // própria, por cima do deslize do `irPara`.
    botoesRef.current[destino]?.focus({ preventScroll: true });
  }

  const acaoDeEnviar = (
    <Botao
      variante="secundario"
      onClick={() => {
        setFolhaAberta(true);
      }}
    >
      {TEXTOS.enviarUmaFoto}
    </Botao>
  );

  return (
    <section id={ID_DA_SECCAO} aria-labelledby={ID_DO_TITULO} className="pb-8">
      <h2
        id={ID_DO_TITULO}
        className="mx-auto max-w-coluna px-4 pb-3 pt-8 font-titulo text-titulo text-texto"
      >
        {TEXTOS.titulo}
      </h2>

      {estado.estado === "a-carregar" && <EsqueletoDoSlide />}

      {estado.estado === "falhou" && (
        <div className="mx-auto max-w-coluna px-4">
          <EstadoVazio
            tom="erro"
            titulo={TEXTOS.erroTitulo}
            linha={estado.semResposta ? TEXTOS.erroSemResposta : TEXTOS.erroComResposta}
          >
            <Botao
              aTrabalhar={aTentar}
              textoATrabalhar={TEXTOS.aTentar}
              onClick={() => {
                setATentar(true);
                setTentativa((anterior) => anterior + 1);
              }}
            >
              {TEXTOS.tentarOutraVez}
            </Botao>
          </EstadoVazio>
        </div>
      )}

      {estado.estado === "pronto" && fotos.length === 0 && (
        <div className="mx-auto max-w-coluna px-4">
          <EstadoVazio titulo={TEXTOS.vazioTitulo} linha={TEXTOS.vazioLinha}>
            {acaoDeEnviar}
          </EstadoVazio>
        </div>
      )}

      {estado.estado === "pronto" && fotos.length > 0 && (
        <>
          <div
            role="group"
            aria-roledescription="slide"
            aria-label={TEXTOS.grupo}
            className="mx-auto max-w-coluna px-4"
          >
            {/* A ordem no DOM é a de tabulação: anterior, foto, seguinte. A 390 px
                `order-first` põe a faixa em cima, sozinha numa linha, e por baixo
                vêm botão, posição, botão. A 1024 px é uma só linha (botão, faixa
                de três fotos, botão) a toda a largura da coluna, e a posição sai
                do fluxo para baixo da faixa. A faixa parte de largura 0
                (`lg:flex-1`, sem `basis-auto`): com a largura das dez fotos
                como base, era ela que espremia as setas abaixo do conteúdo. */}
            <div className="relative flex flex-wrap items-center justify-between gap-y-2 lg:mb-8 lg:flex-nowrap lg:gap-x-4 lg:gap-y-0">
              <Botao
                rotulo={TEXTOS.fotoAnterior}
                desativado={indiceEfetivo <= 0}
                onClick={() => {
                  andar(-1);
                }}
              >
                <span aria-hidden="true" className="text-titulo">
                  ‹
                </span>
              </Botao>

              {/* As setas do teclado valem na faixa e nos botões das fotos (F3-10, 3.5): o
                  evento sobe dos botões, que são focáveis; a faixa não é paragem de tabulação. */}
              {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
              <ul
                ref={faixaRef}
                onKeyDown={aoTeclar}
                onScroll={aoDeslizar}
                onTouchStart={largarODestino}
                onPointerDown={largarODestino}
                onWheel={largarODestino}
                className={`sem-barra-de-deslocamento order-first -m-1 flex min-w-0 grow basis-full snap-x snap-mandatory gap-2 overflow-x-auto motion-safe:scroll-smooth lg:order-none lg:flex-1${fotos.length < fotosVisiveis ? " lg:justify-center" : ""}`}
              >
                {fotos.map((foto, posicaoDaFoto) => (
                  <ItemDoSlide
                    key={foto.id}
                    foto={foto}
                    primeira={posicaoDaFoto === 0}
                    focavel={posicaoDaFoto === focavel}
                    referenciaDoBotao={(botao) => {
                      botoesRef.current[posicaoDaFoto] = botao;
                    }}
                    onAbrir={() => {
                      setIndiceAberto(posicaoDaFoto);
                    }}
                    onFocar={() => {
                      setFotoComFoco(posicaoDaFoto);
                    }}
                  />
                ))}
              </ul>

              <p
                aria-live="polite"
                aria-atomic="true"
                className="flex-1 text-center text-nota text-texto-suave lg:absolute lg:inset-x-0 lg:top-full lg:pt-2"
              >
                {textoDaPosicao(indiceEfetivo, fotosVisiveis, fotos.length)}
              </p>

              <Botao
                rotulo={TEXTOS.fotoSeguinte}
                desativado={indiceEfetivo >= ultimoInicio}
                onClick={() => {
                  andar(1);
                }}
              >
                <span aria-hidden="true" className="text-titulo">
                  ›
                </span>
              </Botao>
            </div>
          </div>

          <div className="mx-auto max-w-coluna px-4 pt-3 lg:flex lg:justify-center">
            {acaoDeEnviar}
          </div>
        </>
      )}

      <VisualizadorDeFotos
        fotos={fotos}
        indiceAberto={indiceAberto}
        aoFechar={() => {
          if (indiceAberto !== null) {
            irPara(indiceAberto, true);
            focarAoFecharRef.current = indiceAberto;
          }
          setIndiceAberto(null);
        }}
        aoNavegar={(novoIndice) => {
          setIndiceAberto(novoIndice);
        }}
      />

      <FolhaEnviarFoto
        aberta={folhaAberta}
        aoFechar={() => {
          setFolhaAberta(false);
        }}
      />
    </section>
  );
}
