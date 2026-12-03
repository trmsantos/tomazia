import type { ReactElement, SyntheticEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";

import { Botao, classesDeBotao, type VarianteDeBotao } from "../../../components/ui/Botao";
import { juntar } from "../../../components/ui/juntar";
import { ErroDaApi } from "../../../lib/api/cliente";
import { type EventoGestao, enviarCartaz, retirarCartaz } from "../../../lib/api/gestao-eventos";
import { reduzir } from "../../../lib/imagens/reduzir";
import { armarPrazo } from "../prazo";
import { FolhaRetirarCartaz } from "./FolhaRetirarCartaz";
import { TEXTOS } from "./textos";

/**
 * A secção «Cartaz» da folha do evento (F4-07, ADR 0028; valores em `docs/ecras/F4-07.md`).
 *
 *  - **Ao criar** (`evento: null`): só escolhe, prepara (`reduzir()`) e pré-visualiza. **Nunca**
 *    faz pedido: o cartaz segue com «Publicar» ou «Guardar rascunho» (Task 11).
 *  - **Ao editar**: enviar, trocar e retirar têm efeito imediato, à parte de «Guardar
 *    alterações». Um envio sem resposta pode repetir-se (um segundo `PUT` grava um ficheiro novo
 *    no lugar do primeiro, ADR 0028), por isso a frase pede para tocar outra vez.
 *
 * O `escolhido` é **de quem usa a secção** (controlado): tem de sobreviver à passagem de criar a
 * editar, quando o `PUT` falha depois do `POST`. A secção avisa-o por `aoEscolher`.
 *
 * O campo é um `<label>` com aspeto de botão sobre **um só** `<input type="file">` `sr-only`, que
 * nunca se desmonta: quando o seletor do sistema fecha, o foco volta a ele (3.4). O anel de foco
 * desenha-se no `<label>` por `has-[:focus-visible]`.
 *
 * A pré-visualização é um `data:` (`FileReader.readAsDataURL`) do ficheiro **já reduzido**, nunca
 * `blob:`: a CSP de produção é `img-src 'self' data:`. A `mensagem` do backend nunca aparece: o
 * `erro` vira a frase do ecrã (6.3). `400`/`413` descartam o escolhido (o servidor já disse que
 * aquela imagem não serve); `409`, `5xx` e sem resposta mantêm-no.
 *
 * A confirmação de retirar (`FolhaRetirarCartaz`) vive aqui dentro, e portanto dentro da folha do
 * evento: o invólucro dela trava o `cancel` e o `close`, que no React sobem pela árvore e
 * chegariam à folha de baixo (um `Esc` na de cima pedia para fechar as duas).
 *
 * O foco move-se só depois de o React assentar o estado (um efeito sobre um pedido de foco),
 * nunca dentro de uma promessa (10.1).
 */
export type CartazEscolhido = { imagem: Blob; previsualizacao: string };

export type AvisoDoCartaz = "enviado" | "trocado" | "retirado";

/** O que a secção não resolve sozinha: a lista tem de recarregar. */
export type MotivoDeRecarregar = "evento-inexistente" | "cartaz-mudou";

/**
 * O que a secção está a fazer, para a folha de cima (4, 6.2, 9): **a preparar**, os botões de
 * guardar o evento ficam inertes e a guarda de saída conta o cartaz como escolhido; **a enviar**,
 * fica inerte também tudo o que fecha a folha. Retirar não entra: a folha de retirar já cobre a de
 * baixo (é modal), e é ela que fica parada a meio do `DELETE`.
 */
export type OcupacaoDoCartaz = "livre" | "a-preparar" | "a-enviar";

type AlvoDeFoco = "campo" | "enviar" | "retirar" | "erro";
type Erro = { texto: string; daImagem: boolean };
type Retirar = { aberta: boolean; ocupado: boolean; erro: string | null };

/** Um envio por dados móveis: não os 10 s das leituras (F4-04 7.4). Também o do `PUT` ao criar. */
export const PRAZO_DO_ENVIO_DO_CARTAZ_MS = 30_000;
/** Passado este tempo a preparar, avisa-se que imagens grandes demoram. */
const AVISO_DE_DEMORA_MS = 1_000;

const RETIRAR_FECHADA: Retirar = { aberta: false, ocupado: false, erro: null };

const LEGENDA = "text-nota text-texto-suave";

function aviso(qual: AvisoDoCartaz, noSite: boolean): string {
  if (qual === "enviado") return noSite ? TEXTOS.cartazEnviado : TEXTOS.cartazEnviadoCurto;
  if (qual === "trocado") return noSite ? TEXTOS.cartazTrocado : TEXTOS.cartazTrocadoCurto;
  return noSite ? TEXTOS.cartazRetirado : TEXTOS.cartazRetiradoCurto;
}

export function CartazDoEvento({
  evento,
  escolhido,
  aoEscolher,
  erroInicial,
  erroInicialDaImagem = false,
  parado = false,
  noSite,
  aoMudar,
  aoPerderSessao,
  aoDesatualizar,
  aoMudarOcupacao,
  aoMudarNaoSeMostra,
  pedidoDeEnvio = 0,
}: {
  /** `null` ao criar: só escolhe e pré-visualiza, nunca pede nada. */
  evento: EventoGestao | null;
  /** Controlado pela folha, para sobreviver à passagem de criar a editar. */
  escolhido: CartazEscolhido | null;
  aoEscolher: (escolhido: CartazEscolhido | null) => void;
  /** O erro do `PUT` que falhou depois do `POST` (Task 11); `null` nos outros casos. */
  erroInicial: string | null;
  /**
   * O `erroInicial` é da imagem (um `400`/`413` ao criar, que descartou o escolhido): o campo
   * fica `aria-invalid` e descrito pela frase (3.5). Só se lê na montagem, como o `erroInicial`.
   */
  erroInicialDaImagem?: boolean;
  /**
   * A folha está a guardar o evento (o `POST` e o `PUT` de criar, ou um `PATCH`): os controlos
   * da secção ficam inertes (8.2).
   */
  parado?: boolean;
  /**
   * O evento está publicado e nos Próximos: o aviso leva a frase do minuto (6.4). Num rascunho ou
   * num evento cuja data já passou, a forma curta. É a lista que sabe em que parte o evento está.
   */
  noSite: boolean;
  aoMudar: (atualizado: EventoGestao, aviso: AvisoDoCartaz) => void;
  aoPerderSessao: () => void;
  /** `404` (fecha a folha e recarrega) ou `409` (recarrega; a secção fica com o erro). */
  aoDesatualizar: (motivo: MotivoDeRecarregar) => void;
  /** Chamada só quando a ocupação muda (e uma vez ao montar, com `"livre"`). */
  aoMudarOcupacao?: (ocupacao: OcupacaoDoCartaz) => void;
  /**
   * O cartaz atual (`/media/`) não se mostrou (`onError`, estado «Cartaz que não se mostra»).
   * Chamada só quando muda (e uma vez ao montar, com `false`). A folha usa-o para a linha
   * `temCartaz` da pré-visualização não dizer o contrário da secção (ronda 1 da Task 12, B2).
   */
  aoMudarNaoSeMostra?: (naoSeMostra: boolean) => void;
  /**
   * Um contador da folha: cada valor novo é um «Guardar» tocado com um cartaz escolhido e não
   * enviado (6.5). Com um escolhido, a secção mostra `cartazPorEnviar` e foca «Enviar cartaz».
   */
  pedidoDeEnvio?: number;
}): ReactElement {
  const base = useId();
  const idDoTitulo = `${base}-titulo`;
  const idDoErro = `${base}-erro`;

  const [aPreparar, setAPreparar] = useState(false);
  const [demora, setDemora] = useState(false);
  const [erro, setErro] = useState<Erro | null>(
    erroInicial === null ? null : { texto: erroInicial, daImagem: erroInicialDaImagem },
  );
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [aEnviar, setAEnviar] = useState(false);
  const [retirar, setRetirar] = useState<Retirar>(RETIRAR_FECHADA);
  /** O nome da imagem de `/media/` que não se conseguiu mostrar; um cartaz novo tem outro nome. */
  const [falhou, setFalhou] = useState<string | null>(null);
  // Um objeto novo a cada pedido: o mesmo alvo duas vezes seguidas volta a receber o foco.
  const [foco, setFoco] = useState<{ alvo: AlvoDeFoco } | null>(
    erroInicial === null ? null : { alvo: "erro" },
  );

  const campo = useRef<HTMLInputElement>(null);
  const botaoDeEnviar = useRef<HTMLButtonElement>(null);
  const botaoDeRetirar = useRef<HTMLButtonElement>(null);
  const linhaDeErro = useRef<HTMLDivElement>(null);
  /** Cada escolha invalida a anterior: um resultado tardio nunca a sobrepõe. */
  const operacao = useRef(0);
  /** Um pedido no ar (enviar ou retirar): o guarda vive num `ref` para dois toques no mesmo tique. */
  const ocupadoAgora = useRef(false);
  const vivo = useRef(true);
  const escolhidoAgora = useRef(escolhido);
  const aoMudarOcupacaoAgora = useRef(aoMudarOcupacao);
  const aoMudarNaoSeMostraAgora = useRef(aoMudarNaoSeMostra);
  const [pedidoVisto, setPedidoVisto] = useState(pedidoDeEnvio);

  useEffect(() => {
    escolhidoAgora.current = escolhido;
    aoMudarOcupacaoAgora.current = aoMudarOcupacao;
    aoMudarNaoSeMostraAgora.current = aoMudarNaoSeMostra;
  });

  // Guardar o evento com um cartaz por enviar (6.5): a folha não faz pedido e pede aqui a frase e
  // o foco. Lê-se durante o desenho (como a `falhaDeFora` da folha), uma vez por pedido.
  if (pedidoDeEnvio !== pedidoVisto) {
    setPedidoVisto(pedidoDeEnvio);
    if (evento !== null && escolhido !== null && !aPreparar && !aEnviar) {
      setErro({ texto: TEXTOS.cartazPorEnviar, daImagem: false });
      setSucesso(null);
      setFoco({ alvo: "enviar" });
    }
  }

  const ocupacao: OcupacaoDoCartaz = aEnviar ? "a-enviar" : aPreparar ? "a-preparar" : "livre";
  useEffect(() => {
    aoMudarOcupacaoAgora.current?.(ocupacao);
  }, [ocupacao]);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  useEffect(() => {
    if (foco === null) return;
    if (foco.alvo === "enviar") botaoDeEnviar.current?.focus();
    else if (foco.alvo === "erro") linhaDeErro.current?.focus();
    // O 409 do retirar pode trazer um evento já sem cartaz: sem «Retirar», o campo.
    else if (foco.alvo === "retirar" && botaoDeRetirar.current !== null)
      botaoDeRetirar.current.focus();
    else campo.current?.focus();
  }, [foco]);

  useEffect(() => {
    if (!aPreparar) return;
    const temporizador = setTimeout(() => {
      setDemora(true);
    }, AVISO_DE_DEMORA_MS);
    return () => {
      clearTimeout(temporizador);
    };
  }, [aPreparar]);

  function pedirFoco(alvo: AlvoDeFoco): void {
    setFoco({ alvo });
  }

  /** O seletor nativo guarda o ficheiro: repõe-se para o mesmo poder ser escolhido outra vez. */
  function reporCampo(): void {
    if (campo.current !== null) campo.current.value = "";
  }

  // --- Escolher: reduzir e pré-visualizar (6.1) ---------------------------------------------

  function falharAPreparar(): void {
    setAPreparar(false);
    // Volta ao estado de antes de escolher (Sem cartaz ou Com cartaz).
    if (escolhidoAgora.current !== null) aoEscolher(null);
    reporCampo();
    setErro({ texto: TEXTOS.cartazNaoAbre, daImagem: true });
    pedirFoco("campo");
  }

  function lerPrevisualizacao(imagem: Blob, minha: number): void {
    const leitor = new FileReader();
    leitor.onload = () => {
      if (!vivo.current || operacao.current !== minha) return;
      if (typeof leitor.result !== "string") {
        falharAPreparar();
        return;
      }
      setAPreparar(false);
      aoEscolher({ imagem, previsualizacao: leitor.result });
    };
    leitor.onerror = () => {
      if (!vivo.current || operacao.current !== minha) return;
      falharAPreparar();
    };
    leitor.readAsDataURL(imagem);
  }

  function escolher(ficheiro: File): void {
    operacao.current += 1;
    const minha = operacao.current;
    setErro(null);
    setSucesso(null);
    setDemora(false);
    setAPreparar(true);

    reduzir(ficheiro)
      .then((resultado) => {
        if (!vivo.current || operacao.current !== minha) return;
        if (resultado.estado === "reduzida" || resultado.estado === "sem-mudanca") {
          lerPrevisualizacao(resultado.ficheiro, minha);
          return;
        }
        // O que o browser não consegue preparar recusa-se aqui, sem gastar um pedido.
        falharAPreparar();
      })
      .catch(() => {
        // `reduzir()` nunca lança: este ramo só impede uma promessa rejeitada sem dono.
        if (!vivo.current || operacao.current !== minha) return;
        falharAPreparar();
      });
  }

  /** «Deixar sem cartaz» e «Manter o atual»: nada saiu do telemóvel, sem pergunta. */
  function desistir(): void {
    if (ocupadoAgora.current) return;
    aoEscolher(null);
    reporCampo();
    setErro(null);
    setSucesso(null);
    pedirFoco("campo");
  }

  // --- Enviar (6.2, 6.3) ------------------------------------------------------------------

  /** `400`/`413`: o servidor já disse que esta imagem não serve; larga-se. */
  function descartar(texto: string): void {
    aoEscolher(null);
    reporCampo();
    setErro({ texto, daImagem: true });
    pedirFoco("campo");
  }

  function manter(texto: string): void {
    setErro({ texto, daImagem: false });
    pedirFoco("enviar");
  }

  function tratarErroDoEnvio(falha: unknown): void {
    if (!(falha instanceof ErroDaApi)) {
      manter(TEXTOS.cartazServidor);
      return;
    }
    const { estado, codigo } = falha;
    if (estado === 401) {
      aoPerderSessao();
      return;
    }
    if (estado === 404) {
      aoDesatualizar("evento-inexistente");
      return;
    }
    if (estado === null) manter(TEXTOS.cartazSemResposta);
    else if (estado === 400 && codigo === "imagem_invalida") descartar(TEXTOS.cartazInvalido);
    else if (estado === 400 && codigo === "imagem_demasiado_grande") {
      descartar(TEXTOS.cartazPixeisAMais);
    } else if (estado === 413) descartar(TEXTOS.cartazGrandeDemais);
    else if (estado === 409) {
      manter(TEXTOS.cartazMudou);
      aoDesatualizar("cartaz-mudou");
    } else if (estado === 411 || estado === 422) manter(TEXTOS.cartazNaoEnviado);
    else manter(TEXTOS.cartazServidor);
  }

  async function enviar(): Promise<void> {
    if (evento === null || escolhido === null || ocupadoAgora.current) return;
    ocupadoAgora.current = true;
    const tinha = temImagem(evento);
    setErro(null);
    setSucesso(null);
    setAEnviar(true);

    const controlador = new AbortController();
    const desarmar = armarPrazo(controlador, PRAZO_DO_ENVIO_DO_CARTAZ_MS);
    let atualizado: EventoGestao;
    try {
      atualizado = await enviarCartaz(evento.id, escolhido.imagem, { sinal: controlador.signal });
    } catch (falha) {
      desarmar();
      ocupadoAgora.current = false;
      if (!vivo.current) return;
      setAEnviar(false);
      tratarErroDoEnvio(falha);
      return;
    }
    desarmar();
    ocupadoAgora.current = false;
    if (!vivo.current) return;
    setAEnviar(false);
    const qual: AvisoDoCartaz = tinha ? "trocado" : "enviado";
    aoEscolher(null);
    reporCampo();
    aoMudar(atualizado, qual);
    setSucesso(aviso(qual, noSite));
    pedirFoco("campo");
  }

  // --- Retirar (6.6) ----------------------------------------------------------------------

  function abrirRetirar(): void {
    if (ocupadoAgora.current) return;
    setErro(null);
    setSucesso(null);
    setRetirar({ aberta: true, ocupado: false, erro: null });
  }

  function cancelarRetirar(): void {
    if (ocupadoAgora.current) return;
    setRetirar(RETIRAR_FECHADA);
    pedirFoco("retirar");
  }

  async function confirmarRetirar(): Promise<void> {
    if (evento === null || ocupadoAgora.current) return;
    ocupadoAgora.current = true;
    setRetirar({ aberta: true, ocupado: true, erro: null });

    const controlador = new AbortController();
    const desarmar = armarPrazo(controlador);
    let atualizado: EventoGestao;
    try {
      atualizado = await retirarCartaz(evento.id, { sinal: controlador.signal });
    } catch (falha) {
      desarmar();
      ocupadoAgora.current = false;
      if (!vivo.current) return;
      if (falha instanceof ErroDaApi && falha.estado === 401) {
        setRetirar({ aberta: true, ocupado: false, erro: null });
        aoPerderSessao();
        return;
      }
      if (falha instanceof ErroDaApi && falha.estado === 404) {
        setRetirar(RETIRAR_FECHADA);
        aoDesatualizar("evento-inexistente");
        return;
      }
      if (falha instanceof ErroDaApi && falha.estado === 409) {
        setRetirar(RETIRAR_FECHADA);
        setErro({ texto: TEXTOS.cartazMudou, daImagem: false });
        pedirFoco("retirar");
        aoDesatualizar("cartaz-mudou");
        return;
      }
      const semResposta = falha instanceof ErroDaApi && falha.estado === null;
      setRetirar({
        aberta: true,
        ocupado: false,
        erro: semResposta ? TEXTOS.retirarSemResposta : TEXTOS.retirarServidor,
      });
      return;
    }
    desarmar();
    ocupadoAgora.current = false;
    if (!vivo.current) return;
    setRetirar(RETIRAR_FECHADA);
    reporCampo();
    aoMudar(atualizado, "retirado");
    setSucesso(aviso("retirado", noSite));
    pedirFoco("campo");
  }

  // --- O que se vê (3, 4) -------------------------------------------------------------------

  const aCriar = evento === null;
  const atual = evento !== null && temImagem(evento) ? evento.imagem : null;
  const naoSeMostra = atual !== null && falhou === atual;
  useEffect(() => {
    aoMudarNaoSeMostraAgora.current?.(naoSeMostra);
  }, [naoSeMostra]);
  const ocupado = aEnviar || retirar.ocupado;
  const campoInerte = aPreparar || ocupado || parado;
  const comEscolhido = !aPreparar && escolhido !== null;

  let textoDoCampo: string;
  let varianteDoCampo: VarianteDeBotao = "secundario";
  if (aPreparar) {
    textoDoCampo = TEXTOS.escolherOutro;
    varianteDoCampo = "discreto";
  } else if (escolhido !== null) {
    textoDoCampo = TEXTOS.escolherOutro;
    // Ao editar, a ação que leva o cartaz ao servidor é a secundária; o campo passa a discreto.
    if (!aCriar) varianteDoCampo = "discreto";
  } else if (atual !== null) {
    textoDoCampo = TEXTOS.trocarCartaz;
  } else {
    textoDoCampo = TEXTOS.escolherCartaz;
  }

  const erroDaImagem = erro !== null && erro.daImagem;

  return (
    <section aria-labelledby={idDoTitulo} className="flex flex-col gap-3">
      <h3 id={idDoTitulo} className="text-corpo font-forte text-texto">
        {TEXTOS.cartazTitulo}
      </h3>

      {erro !== null && (
        <div ref={linhaDeErro} tabIndex={-1}>
          <p id={idDoErro} role="status" className="text-corpo text-erro">
            {erro.texto}
          </p>
        </div>
      )}

      {aPreparar && <div className={CAIXA} />}
      {comEscolhido && (
        <div className={CAIXA}>
          <img
            src={escolhido.previsualizacao}
            alt={TEXTOS.altCartazEscolhido}
            decoding="async"
            className="h-full w-full object-cover"
          />
        </div>
      )}
      {!aPreparar && escolhido === null && atual !== null && !naoSeMostra && (
        <div className={CAIXA}>
          <img
            // Um nome novo é uma imagem nova: o elemento recomeça.
            key={atual}
            src={`/media/${atual}`}
            alt={TEXTOS.altCartazAtual}
            decoding="async"
            className="h-full w-full object-cover"
            onError={() => {
              setFalhou(atual);
            }}
          />
        </div>
      )}

      {(comEscolhido || (!aPreparar && escolhido === null && atual !== null && !naoSeMostra)) && (
        <p className={LEGENDA}>{TEXTOS.corteDoCartaz}</p>
      )}
      {comEscolhido && aCriar && <p className={LEGENDA}>{TEXTOS.cartazVaiComOEvento}</p>}
      {aPreparar && (
        <div role="status" className="flex flex-col gap-1 text-nota text-texto-suave">
          <p>{TEXTOS.aPrepararCartaz}</p>
          {demora && <p>{TEXTOS.demoraCartaz}</p>}
        </div>
      )}
      {!aPreparar && escolhido === null && naoSeMostra && (
        <p className="text-nota text-texto">{TEXTOS.cartazNaoSeMostra}</p>
      )}
      {!aPreparar && escolhido === null && atual === null && (
        <p className={LEGENDA}>{TEXTOS.semCartaz}</p>
      )}

      <div className="flex flex-col gap-2">
        {comEscolhido && !aCriar && (
          <Botao
            ref={botaoDeEnviar}
            larguraTotal
            desativado={aEnviar || parado}
            aTrabalhar={aEnviar}
            textoATrabalhar={TEXTOS.aEnviarCartaz}
            onClick={() => {
              void enviar();
            }}
          >
            {TEXTOS.enviarCartaz}
          </Botao>
        )}

        <label
          key="campo"
          className={juntar(
            classesDeBotao(varianteDoCampo),
            "w-full",
            // O `<input>` `sr-only` é absoluto: sem um antepassado posicionado ficava referido ao
            // `<dialog>` fixo (o painel da Folha não é posicionado) e, ao receber o foco, o
            // browser fazia scroll ao `<dialog>` e a Folha subia (ronda 1 da Task 12, B1).
            "relative",
            "has-[:focus-visible]:outline has-[:focus-visible]:outline-foco",
            "has-[:focus-visible]:outline-offset-foco",
            campoInerte ? "cursor-not-allowed opacity-desativado" : "cursor-pointer",
          )}
        >
          <input
            ref={campo}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-disabled={campoInerte ? "true" : undefined}
            aria-invalid={erroDaImagem ? "true" : undefined}
            aria-describedby={erroDaImagem ? idDoErro : undefined}
            onClick={(e) => {
              // `aria-disabled` não trava o seletor nativo: trava-se aqui (nunca `disabled`).
              if (campoInerte) e.preventDefault();
            }}
            onChange={(e) => {
              const ficheiro = e.target.files?.[0];
              if (ocupadoAgora.current || parado || ficheiro === undefined) return;
              escolher(ficheiro);
            }}
          />
          {textoDoCampo}
        </label>

        {comEscolhido && (
          <Botao variante="discreto" larguraTotal desativado={aEnviar || parado} onClick={desistir}>
            {atual !== null ? TEXTOS.manterOAtual : TEXTOS.deixarSemCartaz}
          </Botao>
        )}
        {!aPreparar && escolhido === null && atual !== null && (
          <Botao
            ref={botaoDeRetirar}
            larguraTotal
            desativado={ocupado || parado}
            onClick={abrirRetirar}
          >
            {TEXTOS.retirarCartaz}
          </Botao>
        )}
      </div>

      {sucesso !== null && (
        <p role="status" className="text-nota text-sucesso">
          {sucesso}
        </p>
      )}

      {evento !== null && (
        <div className="contents" {...TRAVAR_A_FOLHA_DE_BAIXO}>
          <FolhaRetirarCartaz
            aberta={retirar.aberta}
            titulo={evento.titulo}
            ocupado={retirar.ocupado}
            erro={retirar.erro}
            aoConfirmar={() => {
              void confirmarRetirar();
            }}
            aoCancelar={cancelarRetirar}
          />
        </div>
      )}
    </section>
  );
}

/**
 * O `cancel` (o `Esc`) e o `close` da folha de retirar **sobem pela árvore do React** até ao
 * `<dialog>` da folha do evento, que está por cima dela na árvore: sem isto, um `Esc` na
 * confirmação pedia também para fechar a folha do evento. O React entrega-os a qualquer
 * antepassado com o `onCancel`/`onClose` (provado no teste do `Esc`), mas os tipos só os
 * declaram no `<dialog>`; por isso vão num objeto, e não como atributos escritos no `<div>`.
 */
function parar(evento: SyntheticEvent): void {
  evento.stopPropagation();
}
const TRAVAR_A_FOLHA_DE_BAIXO = { onCancel: parar, onClose: parar };

/** As classes da caixa do cartão público (`Eventos.tsx`) sem o `mt-4`, com `w-full` (3.2). */
const CAIXA =
  "aspect-cartaz w-full overflow-hidden rounded-pequeno border border-fio-interno bg-esqueleto";

function temImagem(evento: EventoGestao): boolean {
  return evento.imagem !== null && evento.imagem !== "";
}
