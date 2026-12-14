import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";

import { Botao } from "../../components/ui/Botao";
import { Cartao } from "../../components/ui/Cartao";
import { Esqueleto } from "../../components/ui/Esqueleto";
import { EstadoVazio } from "../../components/ui/EstadoVazio";
import { ErroDaApi } from "../../lib/api/cliente";
import { obterEventos } from "../../lib/api/publico";
import type { Eventos as RespostaDosEventos } from "../../lib/api/publico";
import { diaEMesDoEvento, formatarDataDoEvento } from "../../lib/formato/data-do-evento";
import type { DataDoEvento } from "../../lib/formato/data-do-evento";
import { srcsetDe } from "../../lib/imagens/versoes";

/**
 * Próximos eventos — a terceira secção da página pública (`docs/ecras/F3-04.md`).
 *
 * Na inicial entra logo a seguir ao cartão de cima (P-01, ADR 0025: a ementa
 * tem página própria). O "Saltar para o conteúdo" do cabeçalho vai para o
 * `<main id="conteudo">` inteiro, e não para esta secção, que não paga uma
 * ligação de salto só sua.
 *
 * Quatro coisas que este ficheiro carrega e que não se mudam sem passar pela
 * especificação:
 *
 * 1. **A secção some quando não há eventos, e aparece quando o pedido
 *    falhou** (8). É a regra 10 do `CLAUDE.md` num ecrã público, e é o
 *    defeito mais provável desta tarefa: "não há" e "não consegui perguntar"
 *    desenham-se igual se ninguém escrever o contrário.
 * 2. **A carregar há um esqueleto de um cartão, sem `<h2>`** (ADR 0024, que
 *    substitui o «nem esqueleto» de 8.1). O título é que prometia eventos, e
 *    na maior parte dos dias a resposta é vazia e a secção desaparece (ADR
 *    0015): por isso o esqueleto mostra a forma de um cartão e não diz o
 *    que é.
 * 3. **Nada aqui é tocável** (1, ponto 4). Não há ecrã de detalhe do evento
 *    neste projeto, e um cartão clicável que não leva a lado nenhum é pior do
 *    que um cartão quieto. A única paragem de `Tab` da secção é o "Tentar
 *    outra vez" do erro.
 * 4. **A data calcula-se no browser, no render** (5.5). `GET /eventos` tem
 *    cache de 60 s: um "Hoje" cozido na resposta servia-se na manhã seguinte.
 */

/** O texto visível, todo ele. A tabela está em `docs/ecras/F3-04.md`, 9. */
const TEXTOS = {
  titulo: "Próximos eventos",
  maisEventos: "Há mais eventos marcados. Pergunta no balcão.",
  erroTitulo: "Não consegui carregar os eventos.",
  erroSemResposta: "Verifica a ligação e tenta outra vez.",
  erroComResposta: "O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  /*
   * A terceira causa tem **a sua própria frase e nenhum botão** (5.4).
   * «mostrar» e não «carregar» porque os eventos carregaram: o pedido
   * correu bem e quem não sabe ler datas de Lisboa é o aparelho. Nenhuma
   * das duas linhas de cima servia — não é a ligação da pessoa, não é
   * problema nosso, e «daqui a pouco» é falso: o aparelho continua sem a
   * base de fusos.
   *
   * Esta linha **não** colide com o par da ementa: a ementa não formata
   * datas e nunca chega a este estado, por isso não há aqui dois verbos
   * para a mesma avaria na mesma página — há dois verbos para duas.
   */
  erroSemLisboaTitulo: "Não consegui mostrar os eventos.",
  erroSemLisboa: "Não consegui ler as datas neste aparelho. Pergunta no balcão.",
  tentarOutraVez: "Tentar outra vez",
  aTentar: "A tentar…",
} as const;

const ID_DA_SECCAO = "eventos";
const ID_DO_TITULO = "titulo-eventos";

/** Quantos cartões ficam à vista. Quem corta é a secção, não o backend (7.1). */
const QUANTOS_CABEM = 3;

/** O mesmo prazo da ementa: mais e a pessoa já saiu, menos e uma rede fraca falha. */
const PRAZO_MS = 10_000;

/**
 * A largura em que o cartaz se mostra, para o browser escolher a versão (F3-12).
 *
 * Medida no Playwright (`getBoundingClientRect().width` do `<img>`, DPR 1):
 * 254 px a 320, 294 a 360, 324 a 390, 346 a 412, e 574 a 768 (até 1023). É
 * 100vw − 66 px (a margem da coluna, o papel do cartão e a moldura do cartaz)
 * até a coluna chegar aos seus 640 px (`--coluna-publica`), e daí em diante fica
 * nos 574. A 1024 px (R-05) o cartão passa a um terço da coluna de 1140 px:
 * medidos 286 px a 1024, 311 a 1100, 324 a 1139 e 325 a 1140, 1280, 1440 e 1920.
 * O `sizes` usa 325 a partir de 1140 e `(100vw - 160px) / 3` entre 1024 e 1139
 * (288 a 1024, por excesso, 2 px acima do medido).
 *
 * Com isto, a 390 px e DPR 1 o browser escolhe a de 480 (≤ 2 × 324, a TAREFAS),
 * e no telemóvel do Lighthouse (412 px, DPR 1,75 → 606 px físicos) a de 640.
 */
const SIZES_DO_CARTAZ =
  "(min-width: 1140px) 325px, (min-width: 1024px) calc((100vw - 160px) / 3), " +
  "(min-width: 640px) 574px, calc(100vw - 66px)";

/** Um evento da resposta pública, sem repetir o caminho do tipo gerado. */
type EventoPublico = RespostaDosEventos["eventos"][number];

/**
 * A máquina de estados de 8.3. Três membros, e o render tem três ramos.
 *
 * **O vazio não é um estado à parte**: é o `pronto` com uma lista vazia, e os
 * dois dão o mesmo ecrã — nenhum. O que tem de ser um estado à parte é o
 * `falhou`, porque é o único que tem de aparecer.
 */
type EstadoDosEventos =
  | { estado: "a-carregar" }
  | { estado: "pronto"; eventos: EventoPublico[] }
  | { estado: "falhou"; semResposta: boolean };

/**
 * Um cartão já com a data escrita, pronto a desenhar. O `bloco` é o dia e o
 * mês curto do bloco da data (R-02, `docs/ecras/R-02.md` 3.6).
 */
type CartaoDeEvento = {
  evento: EventoPublico;
  data: DataDoEvento;
  bloco: { dia: string; mes: string };
};

/**
 * `prioritario` só o primeiro cartão da lista o leva (F3-07, Q-01, decisão do
 * Tomás de 2026-12-09): o cartaz dele é o elemento LCP da inicial, medido no
 * Lighthouse a 494 px do topo. Se o primeiro não tiver cartaz, ninguém herda a
 * prioridade: o do segundo cartão já está abaixo da dobra.
 */
type PropsDoCartaoDoEvento = CartaoDeEvento & { prioritario?: boolean };

/**
 * O nome do erro, lido sem acreditar na forma dele.
 *
 * Devolve `null` quando não há nome nenhum para ler — que é "não sei" e não
 * "não é um cancelamento". É a mesma função da `Ementa`, e está repetida pela
 * razão que o `CLAUDE.md` dá na regra 10: um guarda que confunda "não
 * encontrei" com "não consegui procurar" decide ao contrário.
 */
function nomeDoErro(erro: unknown): string | null {
  if (typeof erro !== "object" || erro === null || !("name" in erro)) return null;
  return String((erro as { name: unknown }).name);
}

/**
 * As datas dos cartões, ou `null` se o aparelho não souber que dia é em
 * Lisboa.
 *
 * `formatarDataDoEvento` lança `RangeError` num aparelho sem a base de dados
 * de fusos (5.4). Se a excessão subisse do render, não era a secção dos
 * eventos que desaparecia: era a página inteira a ficar em branco, com a
 * ementa e o cabeçalho lá dentro. Aqui ela vira **estado de erro** — "não
 * consegui saber que dia é em Lisboa" não se pode ler como "não há eventos"
 * (regra 10).
 */
function prepararCartoes(eventos: EventoPublico[], agora: Date): CartaoDeEvento[] | null {
  try {
    return eventos.map((evento) => ({
      evento,
      data: formatarDataDoEvento(evento.inicio, agora),
      // Dentro do mesmo `try`: o bloco também se lê em Lisboa e também lança
      // sem ela, e tem de cair no mesmo estado de erro (R-02).
      bloco: diaEMesDoEvento(evento.inicio),
    }));
  } catch {
    return null;
  }
}

/**
 * Um cartão, e nada nele recebe `Tab` (2.2).
 *
 * Exportado só para o `PreVisualizacao.test.tsx` da gestão (R-03, 3.8), que o desenha ao lado
 * da pré-visualização e compara os dois: a gestão copia o markup e não o importa.
 */
export function CartaoDoEvento({
  evento,
  data,
  bloco,
  prioritario = false,
}: PropsDoCartaoDoEvento): ReactElement {
  /*
   * O cartaz desaparece do cartão quando a imagem não chega (6.3). Um 404 em
   * `/media/` é um caso normal e não uma avaria: a F2-08 importou nomes de
   * ficheiro da base de dados antiga e esses ficheiros podem nunca ter
   * chegado ao servidor. Deixar lá a caixa vazia era um buraco permanente.
   */
  const [cartazFalhou, setCartazFalhou] = useState(false);
  /*
   * F3-12 (ADR 0030): primeiro pede-se a versão do tamanho do ecrã. Se ela
   * falhar (o `gerar_versoes.py` ainda não correu, por exemplo), o primeiro
   * `error` tira o `srcset` e a imagem tenta outra vez só com o original; o
   * cartaz só sai do cartão quando o original também falha. Um nome do site
   * antigo não tem `srcset`, e o primeiro `error` já é essa falha.
   */
  const [versaoFalhou, setVersaoFalhou] = useState(false);
  const comCartaz = evento.imagem !== null && evento.imagem !== "" && !cartazFalhou;
  const srcset = versaoFalhou || evento.imagem === null ? undefined : srcsetDe(evento.imagem);

  return (
    <Cartao como="li">
      {/*
       * **Um só cabeçalho por cartão, com a data lá dentro** (4.3). Quem usa
       * leitor de ecrã salta de cabeçalho em cabeçalho: com o `<h3>` a conter
       * só o nome, ouvia "Noite de samba" e não ouvia a data — ela está
       * *acima* do cabeçalho, e teria de voltar atrás para a encontrar.
       *
       * É também o que faz o texto do cartão chegar sozinho: o cartaz traz a
       * data e a hora desenhadas dentro da imagem, e isso não existe para
       * quem não vê a imagem.
       */}
      {/*
       * R-02 (`docs/ecras/R-02.md` 3.6): o bloco da data à esquerda e a
       * coluna do texto à direita, e **dentro do `<h3>` só há `<span>`** — um
       * `<div>` num título é HTML inválido. O bloco é `aria-hidden`: quem
       * ouve tem a data por extenso na linha `grande · pequena`, e o nome
       * acessível fica "nome, data, hora", como na maqueta.
       *
       * Os espaços entre o nome e a linha da data, e à volta do separador,
       * são **texto, e de propósito**. O nome acessível de um cabeçalho
       * junta-se a partir dos filhos, e sem eles escritos uma folha de estilo
       * que não chegue (e o jsdom é precisamente isso) dá "Noite de
       * sambaQuinta-feira" colado numa palavra só. O separador ` · ` é
       * `aria-hidden`; o espaço antes dele fica fora, para "Quinta-feira" e
       * "A partir das" não se colarem.
       */}
      <h3 className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="superficie-destaque flex min-h-toque w-bloco-data flex-none flex-col items-center justify-center rounded-botao px-3 py-2"
        >
          <span className="font-preco text-seccao">{bloco.dia}</span>
          <span className="text-nota font-medio">{bloco.mes}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-corpo font-forte text-texto">{evento.titulo}</span>{" "}
          <span className="mt-1 block text-nota text-texto-suave">
            {data.grande} <span aria-hidden="true">· </span>
            {data.pequena}
          </span>
        </span>
      </h3>

      {/*
       * A descrição aparece **inteira**, sem corte e sem "ver mais" (10): não
       * há ecrã de detalhe para onde mandar quem quer ler o resto. As quebras
       * de linha que o dono escreveu na gestão respeitam-se (`whitespace-pre-line`,
       * F4-03): o que ele escreve é o que aparece. E só
       * existe quando há texto — um `<p>` vazio não se vê e ocupa a sua linha
       * de altura, e o cartão curto deixava de ser curto.
       */}
      {evento.descricao !== null && evento.descricao !== "" && (
        <p className="mt-2 whitespace-pre-line text-corpo text-texto">{evento.descricao}</p>
      )}

      {/*
       * O cartaz é a última coisa do cartão e **não tem lugar reservado**
       * (6.1): sem imagem, o cartão é mais baixo e mais nada. Em baixo e não
       * em cima para que os três cartões comecem todos na data grande, que é
       * o que se vem aqui ler.
       *
       * A caixa é de proporção fixa porque o contrato não manda dimensões:
       * sem ela, a imagem só ocupa lugar depois de chegar e a página salta
       * por baixo de quem está a ler, numa ligação de dados móveis (6.2).
       * Vazia, é o esqueleto da imagem (ADR 0024): o `bg-esqueleto` por trás
       * e o fio de 1 px à volta, sem animação — o movimento, neste projeto, é
       * só resposta a ações. A imagem pinta-se por cima quando chega.
       */}
      {comCartaz && (
        <div className="mt-4 aspect-cartaz overflow-hidden rounded-pequeno border border-fio-interno bg-esqueleto">
          <img
            src={`/media/${evento.imagem ?? ""}`}
            srcSet={srcset}
            sizes={srcset === undefined ? undefined : SIZES_DO_CARTAZ}
            /* O título, e não "cartaz": "cartaz" nomeia o objeto e deixa quem
               ouve sem saber de quê. É a única descrição honesta que temos —
               o contrato não traz texto alternativo nenhum (6.4). */
            alt={evento.titulo}
            /* Só o primeiro cartaz carrega logo e à frente (é o LCP); os
               outros esperam pelo scroll, para não lhe disputarem a ligação. */
            loading={prioritario ? undefined : "lazy"}
            fetchPriority={prioritario ? "high" : undefined}
            decoding="async"
            className="h-full w-full object-cover"
            onError={() => {
              if (srcset !== undefined) setVersaoFalhou(true);
              else setCartazFalhou(true);
            }}
          />
        </div>
      )}
    </Cartao>
  );
}

/**
 * A secção enquanto o pedido está no ar (ADR 0024): um cartão papel com o
 * lugar do bloco da data e duas barras, o nome e a linha da data.
 *
 * **Sem `<h2>`** e, por isso, sem `aria-labelledby`: o título promete eventos
 * e, na maior parte dos dias, a resposta é vazia e a secção desaparece (ADR
 * 0015). O `pt-8` é o mesmo do `<h2>`, para os 64 px de respiro depois da
 * ementa ficarem onde estão. Um cartão e não três: é o caso mais comum, e
 * três cartões vazios que dão em nada eram uma promessa maior.
 */
function EsqueletoDosEventos(): ReactElement {
  return (
    <section id={ID_DA_SECCAO} aria-busy="true" className="pb-8 pt-8">
      <div className="mx-auto max-w-coluna px-4">
        <Cartao escondido classeExtra="lg:w-1/3">
          <div className="flex items-start gap-3">
            <div className="w-bloco-data flex-none">
              <Esqueleto largura="full" altura="toque" forma="bloco" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Esqueleto largura="3/4" altura="corpo" />
              <Esqueleto largura="1/2" altura="nota" />
            </div>
          </div>
        </Cartao>
      </div>
    </section>
  );
}

export function Eventos(): ReactElement | null {
  const [estado, setEstado] = useState<EstadoDosEventos>({ estado: "a-carregar" });
  const [tentativa, setTentativa] = useState(0);
  const [aTentar, setATentar] = useState(false);

  /*
   * O relógio contra o qual as datas se lêem (5.6).
   *
   * Duas fronteiras mexem sozinhas enquanto a página está aberta: a
   * meia-noite de Lisboa (que troca "Amanhã" por "Hoje") e a hora de início
   * (que troca "A partir das" por "Começou às"). Um telemóvel ficado numa
   * mesa atravessa as duas.
   *
   * A recontagem é **no regresso à página**, e não num `setInterval`: um
   * relógio a bater num separador aberto durante uma noite inteira gasta
   * bateria para corrigir uma frase que ninguém está a olhar.
   */
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    function aoVoltar(): void {
      if (document.visibilityState === "visible") setAgora(new Date());
    }

    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, []);

  /*
   * O pedido é desta secção e não do `App.tsx` (8.1): o `/info` subiu porque
   * dois ecrãs precisam do mesmo payload, e o `/eventos` é só daqui, como o
   * `/menu` é só da ementa. Parte **ao montar** e não ao chegar perto do
   * ecrã — um pedido adiado punha a secção a aparecer por baixo do polegar de
   * quem está a ler a ementa.
   *
   * O prazo não é zelo. Sem ele, um pedido pendurado deixa a secção
   * invisível para sempre, e uma secção invisível lê-se exactamente como
   * "não há eventos marcados": a regra 10 outra vez, desta vez pelo relógio.
   */
  useEffect(() => {
    const controlo = new AbortController();
    const prazo = window.setTimeout(() => {
      controlo.abort(new DOMException("prazo", "TimeoutError"));
    }, PRAZO_MS);

    obterEventos({ sinal: controlo.signal })
      .then((resposta) => {
        if (controlo.signal.aborted) return;
        setEstado({ estado: "pronto", eventos: resposta.eventos });
        setATentar(false);
      })
      .catch((erro: unknown) => {
        // Três ramos para três casos, pela mesma ordem da `Ementa`, e **a
        // ordem não é óbvia**.
        //
        // 1. Um erro da API é sempre ecrã de erro.
        if (erro instanceof ErroDaApi) {
          setEstado({ estado: "falhou", semResposta: erro.estado === null });
          setATentar(false);
          return;
        }
        // 2. **Só depois** se pergunta pelo cancelamento. Um prazo esgotado
        //    põe `signal.aborted` a `true` **e** chega aqui como `ErroDaApi`:
        //    com o guarda do cancelamento à frente, ele era engolido e a
        //    secção ficava invisível para sempre, sem botão nenhum para
        //    tentar outra vez. Um cancelamento nosso, esse, não é uma
        //    resposta que não chegou — em `StrictMode` há sempre um.
        if (controlo.signal.aborted || nomeDoErro(erro) === "AbortError") return;
        // 3. Tudo o resto é o nosso próprio código a rebentar com uma
        //    resposta que chegou mas não era a esperada. Houve resposta, por
        //    isso a linha é a do servidor.
        setEstado({ estado: "falhou", semResposta: false });
        setATentar(false);
      })
      .finally(() => {
        window.clearTimeout(prazo);
      });

    return () => {
      window.clearTimeout(prazo);
      // Sem motivo: um desmontar é um cancelamento, e tem de se distinguir
      // do prazo esgotado.
      controlo.abort();
    };
  }, [tentativa]);

  const eventos = estado.estado === "pronto" ? estado.eventos : undefined;

  /*
   * Os três mais próximos, que são os três primeiros porque a lista vem
   * ordenada do backend (ADR 0010): quem corta não reordena.
   *
   * A memória não é otimização — é o que mantém o estado de erro **estável**.
   * Sem ela, uma data que falhou a ser escrita podia ser tentada outra vez no
   * render seguinte e a secção oscilava entre o erro e os cartões.
   */
  const cartoes = useMemo(
    () => (eventos === undefined ? null : prepararCartoes(eventos.slice(0, QUANTOS_CABEM), agora)),
    [eventos, agora],
  );

  // A carregar há o esqueleto (ADR 0024); sem eventos não há ecrã nenhum (8,
  // ADR 0015) — o esqueleto sai com a secção.
  if (estado.estado === "a-carregar") return <EsqueletoDosEventos />;
  if (estado.estado === "pronto" && estado.eventos.length === 0) return null;

  const semLisboa = estado.estado === "pronto" && cartoes === null;
  const falhou = estado.estado === "falhou" || semLisboa;

  /*
   * **Três causas, três ecrãs** — e é a regra 10 outra vez, no quarto sítio
   * desta secção. Durante uma versão houve três causas e duas frases: o fuso
   * que o aparelho não conhece caía na linha do servidor e a pessoa lia "o
   * problema é nosso… tenta outra vez daqui a pouco", com um botão que
   * repetia o pedido e voltava a falhar, para sempre.
   *
   * O botão só existe onde pode resolver alguma coisa. Sem Lisboa, tentar
   * outra vez traz a mesma resposta e volta a não se conseguir ler: um botão
   * que não pode funcionar é pior do que nenhum (decisão do Tomás).
   */
  const avaria = semLisboa
    ? { titulo: TEXTOS.erroSemLisboaTitulo, linha: TEXTOS.erroSemLisboa, comBotao: false }
    : {
        titulo: TEXTOS.erroTitulo,
        // Um erro sem resposta é a ligação da pessoa; com resposta é nossa.
        linha:
          estado.estado === "falhou" && estado.semResposta
            ? TEXTOS.erroSemResposta
            : TEXTOS.erroComResposta,
        comBotao: true,
      };

  return (
    <section
      id={ID_DA_SECCAO}
      aria-labelledby={ID_DO_TITULO}
      /*
       * Sem `aria-live`: a secção aparece uma vez, depois de a resposta
       * chegar, e nunca mais muda sozinha. Uma região viva anunciava a
       * chegada dos eventos a quem está a ler o cartão de cima da inicial,
       * por cima do que estava a ler (3).
       */
      className="pb-8"
    >
      {/*
       * As mesmas classes dos `<h2>` da Galeria e do Visita-nos, à letra: as
       * secções da inicial alinham na mesma coluna de 640 px e os títulos têm
       * de assentar na mesma linha vertical, senão a página lê-se como blocos
       * colados. Desde a P-01 o menu é outra página (`/menu`) e quem vem
       * antes dos eventos é o cartão de cima; o `pt-8` daqui é o respiro
       * entre os dois, o mesmo que separa as outras secções (3).
       */}
      <h2
        id={ID_DO_TITULO}
        className="mx-auto max-w-coluna px-4 pb-3 pt-8 font-titulo text-titulo text-texto"
      >
        {TEXTOS.titulo}
      </h2>

      {falhou ? (
        <div className="px-4">
          <EstadoVazio tom="erro" titulo={avaria.titulo} linha={avaria.linha}>
            {/*
             * **Secundário.** Esta não é a ação principal de ecrã nenhum.
             * Desde o R-02 a página pública está no creme e no papel, e o
             * único dourado é o «Ver o menu» do cartão de cima (P-01): o
             * anel de foco é o `--cor-foco` do âmbito, um bordô.
             *
             * E o botão fica montado durante a tentativa, a dizer "A
             * tentar…": voltar ao estado "a carregar" fazia a secção
             * desaparecer, botão incluído, e o foco de quem acabou de
             * carregar caía para o `<body>` (8.3).
             */}
            {avaria.comBotao && (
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
            )}
          </EstadoVazio>
        </div>
      ) : (
        <>
          {/* Uma `<ul>` só: um leitor de ecrã anuncia "lista com 3 itens",
              que é a informação que o olho recebe de graça (3). */}
          <ul className="mx-auto flex max-w-coluna flex-col gap-4 px-4 lg:grid lg:grid-cols-3 lg:items-start">
            {(cartoes ?? []).map((cartao, indice) => (
              <CartaoDoEvento
                key={cartao.evento.id}
                evento={cartao.evento}
                data={cartao.data}
                bloco={cartao.bloco}
                prioritario={indice === 0}
              />
            ))}
          </ul>

          {/*
           * A linha dos excedentes (7.2). Aparece **só** quando a resposta
           * trouxe mais de três: com exactamente três não há nada a mais.
           *
           * Não é ligação, não é botão e não tem seta — não existe ecrã
           * público de eventos neste projeto e não há para onde mandar
           * ninguém. Existe por honestidade de contagem: nós sabemos quantos
           * eventos há, e mostrar três em silêncio era omitir uma coisa que
           * acabámos de receber.
           */}
          {eventos !== undefined && eventos.length > QUANTOS_CABEM && (
            <p className="mx-auto max-w-coluna px-4 pt-4 text-nota text-texto-suave">
              {TEXTOS.maisEventos}
            </p>
          )}
        </>
      )}
    </section>
  );
}
