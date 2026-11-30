import type { ComponentType, ReactElement } from "react";
import { useEffect, useRef, useState } from "react";

import { Botao } from "../components/ui/Botao";
import { Cartao } from "../components/ui/Cartao";
import { EstadoVazio } from "../components/ui/EstadoVazio";
import { Esqueleto, RegiaoEmCarga } from "../components/ui/Esqueleto";

/**
 * Os ecrãs de «a abrir a gestão» e de «não consegui abrir» (F4-01, secção 4).
 *
 * **Vivem fora de `src/pages/gestao/` de propósito.** São usados em dois sítios:
 * pelo `main.tsx`, enquanto o ficheiro da gestão vem (e se não vier), e pela
 * guarda do `AppGestao`, enquanto o `GET /auth/eu` responde. O texto e a
 * posição são os mesmos nas duas esperas — nunca um estado e depois outro. O
 * público nunca importa nada de `src/pages/gestao` (Q-02); isto é o pouco que o
 * `main.tsx` precisa e custa umas centenas de bytes.
 */
const TEXTOS = {
  erroTitulo: "Não consegui abrir a gestão.",
  erroSemResposta: "Verifica a ligação e tenta outra vez.",
  erroServidor: "O problema é nosso, não da tua ligação. Tenta outra vez daqui a pouco.",
  tentarOutraVez: "Tentar outra vez",
  aTentar: "A tentar…",
} as const;

/**
 * As classes da barra e do conteúdo da gestão vivem aqui e a `MolduraDaGestao`
 * importa-as (R-03, 3.2), e assim o esqueleto e a moldura nunca divergem em
 * medidas. A barra flutuante (<1024) e a coluna lateral (≥1024) estão em 3.1.
 *
 * Isto não contradiz a `PreVisualizacao` dos eventos, que copia o cartão de
 * `pages/publico/Eventos.tsx` em vez de o importar: este ficheiro não é uma
 * página do público, é o carregador partilhado da gestão, que só vive no pacote
 * principal porque o `main.tsx` precisa dele antes de a gestão chegar (Q-02).
 * O que a gestão importa daqui é dela; o que a `PreVisualizacao` evita é ficar a
 * depender do desenho de `pages/publico/`.
 */
export const CLASSES_DA_BARRA_DA_GESTAO =
  "superficie-escura barra-flutuante-da-gestao fixed inset-x-3 z-20 mx-auto h-barra-gestao max-w-coluna rounded-barra p-2 " +
  "lg:sticky lg:inset-x-auto lg:top-0 lg:z-auto lg:mx-0 lg:h-screen lg:max-w-none lg:rounded-nenhum lg:p-4";

export const CLASSES_DO_CONTEUDO_DA_GESTAO =
  "folga-da-barra-da-gestao mx-auto w-full max-w-coluna px-4 lg:px-8 lg:pb-8";

/**
 * A faixa e a folha do Entrar (R-03, 3.3), partilhadas com o `Entrar` real
 * para o esqueleto e o ecrã não saltarem. A folha é `relative`: a faixa é
 * `relative` com `isolation` e, sem isso, a folha que sobe com `-mt-6` ficava
 * por baixo dela.
 */
export const CLASSES_DA_FAIXA_DO_ENTRAR =
  "superficie-destaque cartao-destaque relative overflow-hidden px-4 pb-12 pt-12";
export const CLASSES_DA_FOLHA_DO_ENTRAR =
  "superficie-creme relative -mt-6 rounded-t-grande px-4 pb-8 pt-6";

const DESTINOS_NA_ABERTURA = [0, 1, 2, 3, 4] as const;

/**
 * A abertura da gestão em esqueleto (R-03, D3.5 e 3.2): a forma da moldura e de
 * um destino, sem uma palavra. A região é um `<main aria-busy>` — sem
 * `role="status"`, sem texto, sem botões nem ligações — e a barra é um bloco
 * `aria-hidden` com as classes da `<nav>` verdadeira, para a moldura não saltar
 * quando chega.
 *
 * `comBarra` é falso em `/gestao/entrar`: aí não há sessão nem barra, e o
 * esqueleto é o do Entrar (a faixa de destaque e a folha creme).
 */
export function AAbrirAGestao({ comBarra }: { comBarra: boolean }): ReactElement {
  if (!comBarra) {
    return (
      <RegiaoEmCarga como="main" ocupada className="min-h-dvh">
        <div className={CLASSES_DA_FAIXA_DO_ENTRAR}>
          <div className="mx-auto flex max-w-folha flex-col gap-3">
            {/* O espaço do logótipo (44 px), sem esqueleto: o logótipo real chega a seguir e não salta. */}
            <div aria-hidden="true" className="min-h-toque" />
            <Esqueleto largura="1/3" altura="corpo" />
            <Esqueleto largura="1/2" altura="titulo" />
          </div>
        </div>
        <div className={CLASSES_DA_FOLHA_DO_ENTRAR}>
          <div className="mx-auto flex max-w-folha flex-col gap-4">
            <Esqueleto largura="full" altura="toque" forma="bloco" />
            <Esqueleto largura="full" altura="toque" forma="bloco" />
            <Esqueleto largura="full" altura="toque" forma="bloco" />
          </div>
        </div>
      </RegiaoEmCarga>
    );
  }

  return (
    <div className="lg:grid lg:grid-cols-gestao">
      <div aria-hidden="true" className={CLASSES_DA_BARRA_DA_GESTAO}>
        <div className="grid h-full grid-cols-5 gap-1 lg:flex lg:flex-col lg:gap-3">
          {DESTINOS_NA_ABERTURA.map((indice) => (
            <div key={indice} className="flex items-center justify-center">
              <Esqueleto largura="1/2" altura="corpo" />
            </div>
          ))}
        </div>
      </div>

      <div className="min-w-0">
        {/* O espaço do logótipo (44 px), sem esqueleto: o logótipo real chega a seguir e não salta. */}
        <div aria-hidden="true" className="px-4 pt-4 lg:hidden">
          <div className="mx-auto min-h-toque max-w-coluna" />
        </div>
        <RegiaoEmCarga como="main" ocupada className={CLASSES_DO_CONTEUDO_DA_GESTAO}>
          <div className="pb-3 pt-4 lg:pt-8">
            <Esqueleto largura="1/3" altura="titulo" />
          </div>
          <div className="flex flex-col gap-4">
            {[0, 1].map((indice) => (
              <Cartao key={indice} escondido>
                <div className="flex flex-col gap-3">
                  <Esqueleto largura="1/2" altura="seccao" />
                  <Esqueleto largura="3/4" altura="corpo" />
                </div>
              </Cartao>
            ))}
          </div>
        </RegiaoEmCarga>
      </div>
    </div>
  );
}

/**
 * «Não consegui abrir a gestão.» (4.2), sem moldura e **nunca** com um «Entrar»:
 * não conseguir perguntar não é não ter sessão (regra 10).
 *
 * O foco só vai para o botão **depois** de uma nova tentativa falhar outra vez —
 * quem navega por teclado ouve que o erro continua. Na primeira chegada não se
 * move.
 */
export function ErroAoAbrirAGestao({
  semResposta,
  aTentar,
  aoTentar,
}: {
  semResposta: boolean;
  aTentar: boolean;
  aoTentar: () => void;
}): ReactElement {
  const botao = useRef<HTMLButtonElement>(null);
  const jaTentou = useRef(false);

  useEffect(() => {
    if (!aTentar && jaTentou.current) botao.current?.focus();
  }, [aTentar]);

  return (
    <main className="px-4 pt-12">
      <EstadoVazio
        tom="erro"
        titulo={TEXTOS.erroTitulo}
        linha={semResposta ? TEXTOS.erroSemResposta : TEXTOS.erroServidor}
      >
        <Botao
          ref={botao}
          aTrabalhar={aTentar}
          textoATrabalhar={TEXTOS.aTentar}
          onClick={() => {
            jaTentou.current = true;
            aoTentar();
          }}
        >
          {TEXTOS.tentarOutraVez}
        </Botao>
      </EstadoVazio>
    </main>
  );
}

/** `/gestao/entrar` (com ou sem barra final): aí não há sessão, e por isso não há barra. */
function eOLogin(): boolean {
  return window.location.pathname.replace(/\/+$/, "") === "/gestao/entrar";
}

type Resultado = { tipo: "pronto"; Gestao: ComponentType } | { tipo: "falhou" };

function iniciar(carregar: () => Promise<{ default: ComponentType }>): Promise<Resultado> {
  return carregar().then(
    (modulo): Resultado => ({ tipo: "pronto", Gestao: modulo.default }),
    (): Resultado => ({ tipo: "falhou" }),
  );
}

type Estado = { tipo: "a-abrir" } | { tipo: "a-tentar" } | Resultado;

/**
 * Carrega a gestão à parte (F4-01, «Rotas e carregamento»).
 *
 * `carregar` é o `import()` dinâmico, que o `main.tsx` escreve por extenso (é o
 * que o Vite precisa de ver para pôr a gestão num ficheiro à parte). Não é
 * `React.lazy`: o `lazy` guarda a promessa rejeitada, e «Tentar outra vez» tem
 * de refazer o `import()` — depois de a rede voltar, um toque basta, sem
 * recarregar a página.
 *
 * O primeiro pedido fica numa referência e não num efeito solto: em
 * `React.StrictMode` os efeitos correm duas vezes em desenvolvimento, e sem isto
 * pedia-se o ficheiro duas vezes. O pedido **nunca rejeita** — a falha passa a
 * valor —, para não haver uma rejeição sem ninguém à escuta enquanto o React
 * ainda não montou o efeito.
 */
export function CarregadorDaGestao({
  carregar,
}: {
  carregar: () => Promise<{ default: ComponentType }>;
}): ReactElement {
  const [estado, setEstado] = useState<Estado>({ tipo: "a-abrir" });
  const pedido = useRef<Promise<Resultado> | null>(null);
  const montado = useRef(false);

  useEffect(() => {
    montado.current = true;
    pedido.current ??= iniciar(carregar);
    void pedido.current.then((resultado) => {
      if (montado.current) setEstado(resultado);
    });
    return () => {
      montado.current = false;
    };
  }, [carregar]);

  if (estado.tipo === "pronto") return <estado.Gestao />;
  if (estado.tipo === "a-abrir") return <AAbrirAGestao comBarra={!eOLogin()} />;

  return (
    <ErroAoAbrirAGestao
      // O ficheiro que não chegou é «sem resposta»: a falha é de rede.
      semResposta
      aTentar={estado.tipo === "a-tentar"}
      aoTentar={() => {
        setEstado({ tipo: "a-tentar" });
        pedido.current = iniciar(carregar);
        void pedido.current.then((resultado) => {
          if (montado.current) setEstado(resultado);
        });
      }}
    />
  );
}
