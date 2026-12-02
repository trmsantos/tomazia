import type { ReactElement } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { Botao } from "../../../components/ui/Botao";
import { Folha } from "../../../components/ui/Folha";
import type { AlteracaoDeEvento, EventoGestao, NovoEvento } from "../../../lib/api/gestao-eventos";
import { partesEmLisboa } from "../../../lib/formato/data-do-evento";
import { CampoDaGestao } from "../ementa/CampoDaGestao";
import { CampoDeHora } from "../definicoes/CampoDeHora";
import { definirGuardaDeSaida } from "../navegacao";
import { CampoDeData } from "./CampoDeData";
import {
  type AvisoDoCartaz,
  CartazDoEvento,
  type CartazEscolhido,
  type MotivoDeRecarregar,
  type OcupacaoDoCartaz,
} from "./CartazDoEvento";
import {
  type CampoDoFormulario,
  corpoDoPatch,
  corpoDoPost,
  type ErrosDoFormulario,
  type EstadoDoFormulario,
  formularioInicial,
  haAlteracoes,
  type Intencao,
  LIMITE_DA_DESCRICAO,
  pontosDeCodigo,
  validar,
} from "./formulario";
import { deCampo } from "./hora-de-lisboa";
import { PreVisualizacao } from "./PreVisualizacao";
import { TEXTOS } from "./textos";

/**
 * A folha de criar e de editar um evento (F4-03, `docs/ecras/F4-03.md`, 7): a mesma `Folha`
 * (`<dialog>` nativo) para as duas tarefas, como a do produto da F4-02.
 *
 *  - **Criar**: dois botões no fim, «Publicar» (principal) e «Guardar rascunho». Sem interruptor
 *    «Publicado»: quem cria escolhe ao carregar. Sem resposta **nunca reenvia** (duplicava o
 *    evento): quem grava recarrega a lista e a folha diz o que encontrou.
 *  - **Editar**: pré-preenchida com a hora **de Lisboa**; o `PATCH` leva só o que mudou; um
 *    rascunho tem os dois botões, um publicado só «Guardar alterações» (nunca despublica); o
 *    estado muda-se pelo interruptor da linha.
 *  - **O cartaz ao criar** (F4-07 8): a secção só escolhe e pré-visualiza; o escolhido segue com
 *    «Publicar»/«Guardar rascunho» (`aoCriar(novo, cartaz)`: `POST`, depois `PUT`). Os botões
 *    ficam ocupados do `POST` até ao fim do `PUT`, com o guarda num `ref`. Se o `PUT` falha, a
 *    folha passa a editar o evento criado (`cartazPorEnviar`): o formulário remonta com o que o
 *    `POST` devolveu (o que o dono escreveu), o escolhido passa para a abertura nova e a secção
 *    abre com o erro, com o foco nele.
 *  - **O cartaz, ao editar** (F4-07, ADR 0028; `docs/ecras/F4-07.md`): a secção `CartazDoEvento`
 *    envia, troca e retira **na hora**, à parte de «Guardar alterações». O evento que volta
 *    atualiza a folha (o `aberto`) sem a remontar (a `key` é o id), por isso o que se escreveu
 *    fica. O `escolhido` (o ficheiro preparado e ainda não enviado) guarda-se aqui, por abertura.
 *    Com um escolhido, guardar não faz pedido: a secção diz porquê e o foco vai a «Enviar
 *    cartaz» (6.5). A preparar, os botões de guardar param; a enviar, para também tudo o que
 *    fecha a folha (6.2).
 *  - **Sair com alterações** (7.6): a guarda de saída da F4-05a, mais uma pergunta numa segunda
 *    folha empilhada para «Cancelar», `Esc` e a cortina. Conta o cartaz escolhido e não enviado
 *    (e a preparar), nunca um já enviado; a linha da pergunta diz o que se perde (F4-07 9).
 *
 * A validação é só ao guardar, com o foco no primeiro campo com erro. A `mensagem` do backend
 * nunca aparece: um 422 com `campo` vira a frase do campo.
 */
export type ModoDaFolha =
  | { tipo: "criar" }
  | {
      tipo: "editar";
      evento: EventoGestao;
      /**
       * Só quando se chega aqui de um criar cujo `PUT` do cartaz falhou (F4-07 8.4): o erro, já
       * frase do ecrã, e o escolhido que fica — `null` quando o erro o descartou (`400`/`413`:
       * o erro é então da imagem e o campo fica `aria-invalid`).
       */
      cartazPorEnviar?: { escolhido: CartazEscolhido | null; erro: string };
    };

export type ResultadoDaFolha =
  | { tipo: "fechou" }
  /** O `POST` passou e o `PUT` do cartaz não: a folha já passou a editar este evento (8.4). */
  | { tipo: "criado-sem-cartaz"; evento: EventoGestao; erro: string }
  | {
      tipo: "erro";
      /** Erros junto de campos (um 422 com `campo`). */
      campos?: ErrosDoFormulario;
      primeiro?: CampoDoFormulario;
      /** A linha por cima dos botões, quando o erro não é de um campo. */
      texto?: string;
    };

/** Uma linha de erro que vem de fora da folha (a eliminação que falhou), com identidade própria. */
export type FalhaDeFora = { texto: string };

/** A pergunta de sair é desta abertura (`chave`) e diz o que se perde (`linha`). */
type SaidaPendente = { seguir: () => void; chave: string; linha: string };

/** Uma abertura da folha: o evento (pelo id) ou «criar». Igual à `key` do formulário. */
function chaveDe(modo: ModoDaFolha): string {
  return modo.tipo === "editar" ? `editar-${String(modo.evento.id)}` : "criar";
}

const FUSO_DO_BAR = "Europe/Lisbon";
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

function dois(n: number): string {
  return String(n).padStart(2, "0");
}

export function FolhaDoEvento({
  modo,
  agora,
  falhaDeFora,
  aoFechar,
  aoCriar,
  aoEditar,
  aoPedirEliminar,
  noSite,
  aoMudarCartaz,
  aoDesatualizarCartaz,
  aoPerderSessao,
}: {
  /** `null` = fechada. */
  modo: ModoDaFolha | null;
  agora: Date;
  falhaDeFora: FalhaDeFora | null;
  aoFechar: () => void;
  /** `cartaz`: o escolhido na folha de criar, que segue com o evento (ADR 0028); `null` sem cartaz. */
  aoCriar: (novo: NovoEvento, cartaz: CartazEscolhido | null) => Promise<ResultadoDaFolha>;
  aoEditar: (evento: EventoGestao, corpo: AlteracaoDeEvento) => Promise<ResultadoDaFolha>;
  aoPedirEliminar: (evento: EventoGestao) => void;
  /** O evento aberto está publicado e nos Próximos (a lista é que sabe): o aviso do cartaz leva a frase do minuto. */
  noSite: boolean;
  /** O cartaz foi enviado, trocado ou retirado: o evento que o servidor devolveu. */
  aoMudarCartaz: (atualizado: EventoGestao, aviso: AvisoDoCartaz) => void;
  /** `404` no cartaz (fechar e recarregar) ou `409` (recarregar e ficar). */
  aoDesatualizarCartaz: (motivo: MotivoDeRecarregar) => void;
  aoPerderSessao: () => void;
}): ReactElement {
  const chave = modo === null ? null : chaveDe(modo);
  const [pendente, setSaida] = useState<SaidaPendente | null>(null);
  const [escolhidoDe, setEscolhidoDe] = useState<{
    chave: string;
    escolhido: CartazEscolhido;
  } | null>(null);
  // Fechada a folha, a pergunta e o cartaz escolhido vão com ela: a abertura seguinte, mesmo do
  // mesmo evento, começa limpa.
  if (modo === null && (pendente !== null || escolhidoDe !== null)) {
    setSaida(null);
    setEscolhidoDe(null);
  }
  // Vindo de um criar cujo cartaz falhou (8.4), o escolhido passa para esta abertura nova, uma vez
  // por `cartazPorEnviar` (enviar o cartaz depois traz um `modo` novo com o mesmo objeto).
  const porEnviar = modo?.tipo === "editar" ? (modo.cartazPorEnviar ?? null) : null;
  const [porEnviarVisto, setPorEnviarVisto] = useState(porEnviar);
  if (porEnviar !== porEnviarVisto) {
    setPorEnviarVisto(porEnviar);
    if (porEnviar !== null && chave !== null) {
      setEscolhidoDe(
        porEnviar.escolhido === null ? null : { chave, escolhido: porEnviar.escolhido },
      );
    }
  }
  // A pergunta é desta abertura da folha. Pela `chave` e não pelo objeto `modo`: enviar o cartaz
  // traz um evento novo para a mesma abertura, e isso não é outra folha.
  const saida = pendente !== null && pendente.chave === chave ? pendente : null;
  const escolhido =
    escolhidoDe !== null && escolhidoDe.chave === chave ? escolhidoDe.escolhido : null;
  // O formulário regista aqui o seu «fechar com pergunta»: quem fecha a `Folha` (Esc, cortina,
  // a cruz) é de fora dele, mas quem sabe se há alterações é ele.
  const pedirFechar = useRef<(() => void) | null>(null);
  const botaoDeContinuar = useRef<HTMLButtonElement>(null);

  const temSaida = saida !== null;
  useEffect(() => {
    // Depois de a `Folha` abrir (o `showModal` dela corre antes): a ação segura.
    if (temSaida) botaoDeContinuar.current?.focus();
  }, [temSaida]);

  const titulo = modo?.tipo === "editar" ? TEXTOS.tituloEditar : TEXTOS.tituloCriar;

  return (
    <>
      <Folha
        aberta={modo !== null}
        titulo={titulo}
        aoFechar={() => {
          (pedirFechar.current ?? aoFechar)();
        }}
      >
        {modo !== null && (
          <Formulario
            // Cada abertura é um formulário novo: nada do que se escreveu antes volta. A `key` é
            // o id e não o evento: o cartaz enviado muda o `aberto` sem remontar (F4-07).
            key={chaveDe(modo)}
            aberto={modo.tipo === "editar" ? modo.evento : null}
            agora={agora}
            falhaDeFora={falhaDeFora}
            aoFechar={aoFechar}
            aoCriar={aoCriar}
            aoEditar={aoEditar}
            aoPedirEliminar={aoPedirEliminar}
            escolhido={escolhido}
            erroDoCartaz={
              porEnviar === null
                ? null
                : { texto: porEnviar.erro, daImagem: porEnviar.escolhido === null }
            }
            aoEscolher={(novo) => {
              setEscolhidoDe(novo === null ? null : { chave: chaveDe(modo), escolhido: novo });
            }}
            noSite={noSite}
            aoMudarCartaz={aoMudarCartaz}
            aoDesatualizarCartaz={aoDesatualizarCartaz}
            aoPerderSessao={aoPerderSessao}
            aoPedirSaida={(seguir, linha) => {
              setSaida({ seguir, chave: chaveDe(modo), linha });
            }}
            registarFechar={(fechar) => {
              pedirFechar.current = fechar;
            }}
          />
        )}
      </Folha>

      <Folha
        aberta={saida !== null}
        // Fechada, a Folha não leva texto no DOM.
        titulo={saida !== null ? TEXTOS.saidaTitulo : ""}
        aoFechar={() => {
          setSaida(null);
        }}
      >
        {saida !== null && (
          <>
            <p>{saida.linha}</p>
            <Botao
              variante="perigo"
              larguraTotal
              onClick={() => {
                const dela = saida;
                setSaida(null);
                // O que se escreveu descarta-se: a guarda sai antes de a navegação seguir.
                definirGuardaDeSaida(null);
                dela.seguir();
              }}
            >
              {TEXTOS.saidaSair}
            </Botao>
            <Botao
              ref={botaoDeContinuar}
              variante="principal"
              larguraTotal
              onClick={() => {
                setSaida(null);
              }}
            >
              {TEXTOS.saidaContinuar}
            </Botao>
          </>
        )}
      </Folha>
    </>
  );
}

/** O `<input>` está escrito a meio? (`value` vazio e `validity.badInput`). Lê-se do DOM ao guardar. */
function escritoAMeio(id: string): boolean {
  const campo = document.getElementById(id);
  return campo instanceof HTMLInputElement && campo.value === "" && campo.validity.badInput;
}

function Formulario({
  aberto,
  agora,
  falhaDeFora,
  aoFechar,
  aoCriar,
  aoEditar,
  aoPedirEliminar,
  escolhido,
  erroDoCartaz,
  aoEscolher,
  noSite,
  aoMudarCartaz,
  aoDesatualizarCartaz,
  aoPerderSessao,
  aoPedirSaida,
  registarFechar,
}: {
  aberto: EventoGestao | null;
  agora: Date;
  falhaDeFora: FalhaDeFora | null;
  aoFechar: () => void;
  aoCriar: (novo: NovoEvento, cartaz: CartazEscolhido | null) => Promise<ResultadoDaFolha>;
  aoEditar: (evento: EventoGestao, corpo: AlteracaoDeEvento) => Promise<ResultadoDaFolha>;
  aoPedirEliminar: (evento: EventoGestao) => void;
  escolhido: CartazEscolhido | null;
  /** O erro do `PUT` que falhou depois do `POST` (8.4); lido só na montagem, pela secção. */
  erroDoCartaz: { texto: string; daImagem: boolean } | null;
  aoEscolher: (escolhido: CartazEscolhido | null) => void;
  noSite: boolean;
  aoMudarCartaz: (atualizado: EventoGestao, aviso: AvisoDoCartaz) => void;
  aoDesatualizarCartaz: (motivo: MotivoDeRecarregar) => void;
  aoPerderSessao: () => void;
  /** `linha`: o que se perde (F4-07 9). */
  aoPedirSaida: (seguir: () => void, linha: string) => void;
  registarFechar: (fechar: (() => void) | null) => void;
}): ReactElement {
  const base = useId();
  const ids: Record<CampoDoFormulario, string> = {
    titulo: `${base}-titulo`,
    descricao: `${base}-descricao`,
    data: `${base}-data`,
    hora: `${base}-hora`,
  };
  const idDaNotaDaData = `${base}-nota-da-data`;
  const idDaNotaDaHora = `${base}-nota-da-hora`;

  const [f, setF] = useState<EstadoDoFormulario>(() => formularioInicial(aberto));
  const [erros, setErros] = useState<ErrosDoFormulario>({});
  const [falha, setFalha] = useState<string | null>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [emCurso, setEmCurso] = useState<Intencao | null>(null);
  // Um objeto novo a cada pedido de foco: o mesmo campo duas vezes seguidas volta a recebê-lo.
  const [foco, setFoco] = useState<{ campo: CampoDoFormulario | "geral" } | null>(null);
  const [falhaVista, setFalhaVista] = useState(falhaDeFora);
  const geral = useRef<HTMLDivElement>(null);
  // O que a secção do cartaz está a fazer (F4-07 4, 6.2). Em estado para desenhar os botões e num
  // `ref` para os guardas lerem já, sem esperar pelo desenho seguinte.
  const [ocupacao, setOcupacao] = useState<OcupacaoDoCartaz>("livre");
  /** O cartaz atual não se mostrou (a secção diz que o site também não o mostra; B2). */
  const [cartazNaoSeMostra, setCartazNaoSeMostra] = useState(false);
  const ocupacaoAgora = useRef<OcupacaoDoCartaz>("livre");
  // Cada «Guardar» com um cartaz por enviar é um pedido novo à secção (6.5).
  const [pedidoDeEnvio, setPedidoDeEnvio] = useState(0);

  // Uma falha que veio de fora (eliminar com 5xx) entra na linha de estado, uma vez.
  if (falhaDeFora !== falhaVista) {
    setFalhaVista(falhaDeFora);
    if (falhaDeFora !== null) {
      setFalha(falhaDeFora.texto);
      setFoco({ campo: "geral" });
    }
  }

  useEffect(() => {
    if (foco === null) return;
    if (foco.campo === "geral") geral.current?.focus();
    else document.getElementById(ids[foco.campo])?.focus();
    // `ids` deriva de `base`, que não muda; só o pedido de foco dispara isto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco]);

  // A preparar conta como escolhido (F4-07 9): o ficheiro já saiu do seletor.
  const cartazPorGuardar = escolhido !== null || ocupacao === "a-preparar";
  const camposMudaram = haAlteracoes(f, aberto, false);
  const ha = haAlteracoes(f, aberto, cartazPorGuardar);
  let linhaDaSaida: string = TEXTOS.saidaLinha;
  if (cartazPorGuardar)
    linhaDaSaida = camposMudaram ? TEXTOS.saidaLinhaTudo : TEXTOS.saidaLinhaCartaz;

  // --- Sair com alterações por guardar --------------------------------------

  const aoFecharAgora = useRef(aoFechar);
  const aoPedirSaidaAgora = useRef(aoPedirSaida);
  const haAgora = useRef(ha);
  const linhaAgora = useRef(linhaDaSaida);
  const aGuardarAgora = useRef(aGuardar);
  useEffect(() => {
    aoFecharAgora.current = aoFechar;
    aoPedirSaidaAgora.current = aoPedirSaida;
    haAgora.current = ha;
    linhaAgora.current = linhaDaSaida;
    aGuardarAgora.current = aGuardar;
  });

  /** «Cancelar», `Esc`, a cortina e a cruz: com alterações pergunta; a meio de um pedido, espera. */
  function fecharComPergunta(): void {
    // A folha não fecha antes da resposta de um pedido que já partiu: o `PATCH` ou o `PUT` do
    // cartaz (fechar a meio deixava o ecrã sem saber se o cartaz chegou, F4-07 6.2).
    if (aGuardarAgora.current || ocupacaoAgora.current === "a-enviar") return;
    if (haAgora.current) aoPedirSaidaAgora.current(aoFecharAgora.current, linhaAgora.current);
    else aoFecharAgora.current();
  }

  useEffect(() => {
    registarFechar(fecharComPergunta);
    return () => {
      registarFechar(null);
    };
    // `fecharComPergunta` só lê referências e `registarFechar` é uma função nova a cada render do
    // pai: o registo faz-se uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ha) return;
    definirGuardaDeSaida((seguir) => {
      aoPedirSaidaAgora.current(seguir, linhaAgora.current);
      return true;
    });
    const aoDescarregar = (evento: BeforeUnloadEvent): void => {
      evento.preventDefault();
    };
    window.addEventListener("beforeunload", aoDescarregar);
    return () => {
      window.removeEventListener("beforeunload", aoDescarregar);
      definirGuardaDeSaida(null);
    };
  }, [ha]);

  // --- Editar ---------------------------------------------------------------

  function limpar(campo: CampoDoFormulario): void {
    setErros((antes) => {
      if (antes[campo] === undefined) return antes;
      return Object.fromEntries(
        Object.entries(antes).filter(([chave]) => chave !== campo),
      ) as ErrosDoFormulario;
    });
  }

  function mudar(parcial: Partial<EstadoDoFormulario>, campo: CampoDoFormulario): void {
    setF((antes) => ({ ...antes, ...parcial }));
    limpar(campo);
  }

  // --- Guardar --------------------------------------------------------------

  async function guardar(intencao: Intencao): Promise<void> {
    // No `ref`, e não só no estado: dois toques no mesmo tique fariam dois `POST` (8.2).
    if (aGuardar || aGuardarAgora.current) return;
    // A preparar ou a enviar o cartaz, os botões de guardar estão parados (F4-07 4, 6.2).
    if (ocupacaoAgora.current !== "livre") return;
    // Um cartaz escolhido e não enviado: nenhum pedido. «Guardar alterações» sem alterações
    // fechava a folha e largava-o sem pergunta; a secção diz porquê e foca «Enviar cartaz» (6.5).
    if (aberto !== null && escolhido !== null) {
      setPedidoDeEnvio((n) => n + 1);
      return;
    }
    // `value === ""` com `validity.badInput` não dispara `change` (de vazio para vazio): lê-se
    // do DOM aqui, para «escreveu metade» nunca se ler como «não escreveu» (regra 10).
    const lido: EstadoDoFormulario = {
      ...f,
      dataIncompleta: f.dataIncompleta || escritoAMeio(ids.data),
      horaIncompleta: f.horaIncompleta || escritoAMeio(ids.hora),
    };

    const v = validar(lido, aberto, intencao);
    if (!v.ok) {
      setF(lido);
      setErros(v.erros);
      setFalha(null);
      setFoco({ campo: v.primeiro });
      return;
    }

    let pedido: Promise<ResultadoDaFolha>;
    if (aberto !== null) {
      const corpo = corpoDoPatch(lido, aberto, intencao);
      // Nada mudou: fecha sem pedido e sem aviso.
      if (Object.keys(corpo).length === 0) {
        aoFechar();
        return;
      }
      pedido = aoEditar(aberto, corpo);
    } else {
      // O cartaz escolhido segue com o evento: o `PUT` parte depois do `POST` (ADR 0028).
      pedido = aoCriar(
        corpoDoPost(lido, intencao === "publicar" ? "publicar" : "rascunho"),
        escolhido,
      );
    }

    aGuardarAgora.current = true;
    setErros({});
    setFalha(null);
    setEmCurso(intencao);
    setAGuardar(true);
    const resultado = await pedido;
    // Fechou, ou passou a editar o evento criado (outro formulário, com outra `key`).
    if (resultado.tipo === "fechou" || resultado.tipo === "criado-sem-cartaz") return;

    aGuardarAgora.current = false;
    setAGuardar(false);
    setEmCurso(null);
    if (resultado.campos !== undefined && resultado.primeiro !== undefined) {
      setErros(resultado.campos);
      setFoco({ campo: resultado.primeiro });
    } else {
      setFalha(resultado.texto ?? null);
      setFoco({ campo: "geral" });
    }
  }

  // --- O que se vê ----------------------------------------------------------

  const lerData = DATA.test(f.data);
  const publicado = aberto?.publicado === true;

  // Os avisos de data não bloqueiam: o relógio do telemóvel pode estar errado, e a verdade é a
  // parte onde a lista recarregada põe o evento.
  const hoje = partesEmLisboa(agora);
  const hojeEmTexto = `${String(hoje.ano).padStart(4, "0")}-${dois(hoje.mes)}-${dois(hoje.dia)}`;
  const daquiAUmAno = `${String(hoje.ano + 1).padStart(4, "0")}-${dois(hoje.mes)}-${dois(hoje.dia)}`;
  let notaDaData: string | null = null;
  if (lerData && f.data < hojeEmTexto) {
    notaDaData = publicado ? TEXTOS.dataPassada : TEXTOS.dataPassadaRascunho;
  } else if (lerData && f.data > daquiAUmAno) {
    notaDaData = TEXTOS.dataLonge;
  }

  const avisoDeFuso = Intl.DateTimeFormat().resolvedOptions().timeZone !== FUSO_DO_BAR;
  const horaDeMadrugada = HORA.test(f.hora) && f.hora < "06:00";

  const leitura = deCampo(`${f.data}T${f.hora}`, f.dataIncompleta || f.horaIncompleta);
  const inicioDoCartao = leitura.ok ? leitura.inicio : null;

  const caracteresEmFalta = LIMITE_DA_DESCRICAO - pontosDeCodigo(f.descricao);
  let contador: string | undefined;
  if (pontosDeCodigo(f.descricao) >= 900) {
    if (caracteresEmFalta > 1) contador = TEXTOS.contadorFaltam(caracteresEmFalta);
    else if (caracteresEmFalta === 1) contador = TEXTOS.contadorUm;
    else if (caracteresEmFalta === 0) contador = TEXTOS.contadorLimite;
  }

  const comErros = Object.keys(erros).length > 0;
  const linhaDeEstado = falha ?? (comErros ? TEXTOS.corrigeOsCampos : null);

  const campoDeTexto = (campo: "titulo" | "descricao", etiqueta: string): ReactElement => (
    <CampoDaGestao
      id={ids[campo]}
      etiqueta={etiqueta}
      valor={f[campo]}
      aoMudar={(valor) => {
        mudar({ [campo]: valor }, campo);
      }}
      parado={aGuardar}
      {...(erros[campo] !== undefined ? { erro: erros[campo] } : {})}
      {...(campo === "titulo"
        ? { enterKeyHint: "next" as const, autoCapitalize: "sentences" as const }
        : { multilinha: true, ...(contador !== undefined ? { ajuda: contador } : {}) })}
    />
  );

  /** «Publicar» e «Guardar alterações» são os principais; «Guardar rascunho» é o secundário. */
  function botaoDeGuardar(intencao: Intencao, texto: string): ReactElement {
    return (
      <Botao
        variante={intencao === "rascunho" ? "secundario" : "principal"}
        larguraTotal
        desativado={aGuardar || ocupacao !== "livre"}
        aTrabalhar={aGuardar && emCurso === intencao}
        textoATrabalhar={TEXTOS.aGuardar}
        onClick={() => {
          void guardar(intencao);
        }}
      >
        {texto}
      </Botao>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {campoDeTexto("titulo", TEXTOS.etiquetaTitulo)}
      {campoDeTexto("descricao", TEXTOS.etiquetaDescricao)}

      <div className="grid grid-cols-5 gap-3">
        <div className="col-span-3 min-w-0">
          <CampoDeData
            id={ids.data}
            etiqueta={TEXTOS.etiquetaData}
            nome={TEXTOS.etiquetaData}
            valor={f.data}
            parado={aGuardar}
            aoMudar={(valor, incompleto) => {
              mudar({ data: valor, dataIncompleta: incompleto }, "data");
            }}
            {...(erros.data !== undefined ? { erro: erros.data } : {})}
            {...(notaDaData !== null ? { idDaNota: idDaNotaDaData } : {})}
          />
        </div>
        <div className="col-span-2 min-w-0">
          <CampoDeHora
            id={ids.hora}
            etiqueta={TEXTOS.etiquetaHora}
            nome={TEXTOS.etiquetaHora}
            valor={f.hora}
            parado={aGuardar}
            aoMudar={(valor, incompleto) => {
              mudar({ hora: valor, horaIncompleta: incompleto }, "hora");
            }}
            {...(erros.hora !== undefined ? { erro: erros.hora } : {})}
            {...(horaDeMadrugada ? { idDaNota: idDaNotaDaHora } : {})}
          />
        </div>
      </div>

      {avisoDeFuso && <p className="text-nota text-texto-suave">{TEXTOS.avisoDeFuso}</p>}
      {horaDeMadrugada && (
        <p id={idDaNotaDaHora} className="text-nota text-texto-suave">
          {TEXTOS.ajudaMeiaNoite}
        </p>
      )}
      {notaDaData !== null && (
        <p id={idDaNotaDaData} className="text-nota text-texto">
          {notaDaData}
        </p>
      )}

      {/* Nos dois modos (F4-07 2). Ao criar (`evento` nulo) só escolhe e pré-visualiza. */}
      <CartazDoEvento
        evento={aberto}
        escolhido={escolhido}
        aoEscolher={aoEscolher}
        erroInicial={erroDoCartaz?.texto ?? null}
        erroInicialDaImagem={erroDoCartaz?.daImagem ?? false}
        parado={aGuardar}
        noSite={noSite}
        aoMudar={aoMudarCartaz}
        aoPerderSessao={aoPerderSessao}
        aoDesatualizar={aoDesatualizarCartaz}
        aoMudarOcupacao={(nova) => {
          ocupacaoAgora.current = nova;
          setOcupacao(nova);
        }}
        aoMudarNaoSeMostra={setCartazNaoSeMostra}
        pedidoDeEnvio={pedidoDeEnvio}
      />

      <PreVisualizacao
        titulo={f.titulo}
        descricao={f.descricao}
        inicio={inicioDoCartao}
        agora={agora}
        publicado={publicado}
        // O escolhido por enviar, ou o cartaz atual **que se mostrou** (F4-07 3.3; ronda 1 da
        // Task 12, B2: com o «Cartaz que não se mostra» a linha contradizia a secção).
        temCartaz={
          escolhido !== null ||
          (aberto !== null && aberto.imagem !== null && aberto.imagem !== "" && !cartazNaoSeMostra)
        }
      />

      {aberto !== null && (
        <p className="text-nota text-texto-suave">
          {publicado ? TEXTOS.estadoPublicado : TEXTOS.estadoRascunho}
        </p>
      )}

      {linhaDeEstado !== null && (
        <div ref={geral} tabIndex={-1}>
          <p role="status" className="text-corpo text-erro">
            {linhaDeEstado}
          </p>
        </div>
      )}

      {publicado ? (
        botaoDeGuardar("guardar", TEXTOS.guardarAlteracoes)
      ) : (
        <>
          {botaoDeGuardar("publicar", TEXTOS.publicar)}
          {botaoDeGuardar("rascunho", TEXTOS.guardarRascunho)}
        </>
      )}
      <Botao
        larguraTotal
        desativado={aGuardar || ocupacao === "a-enviar"}
        onClick={fecharComPergunta}
      >
        {TEXTOS.cancelar}
      </Botao>

      {aberto !== null && (
        <div className="flex flex-col gap-4 border-t border-fio-interno pt-6">
          <Botao
            variante="perigo"
            larguraTotal
            desativado={aGuardar || ocupacao === "a-enviar"}
            onClick={() => {
              if (ocupacaoAgora.current === "a-enviar") return;
              aoPedirEliminar(aberto);
            }}
          >
            {TEXTOS.eliminarEvento}
          </Botao>
        </div>
      )}
    </div>
  );
}
