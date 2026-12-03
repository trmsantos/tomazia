import type { ReactElement } from "react";
import { useEffect, useRef } from "react";

import { Botao } from "../../../components/ui/Botao";
import { Folha } from "../../../components/ui/Folha";
import { TEXTOS } from "./textos";

/**
 * «Tem a certeza?» antes de retirar o cartaz (F4-07, `docs/ecras/F4-07.md` 6.6 e 7): o título de
 * todas as confirmações da gestão, o título do evento **como está guardado**, e que para o voltar
 * a pôr é preciso escolhê-lo outra vez. Sem miniatura: a folha de baixo é a do próprio evento.
 *
 * O foco **começa em «Cancelar»**, a ação segura. «Cancelar», `Esc` e a cortina fecham sem pedido;
 * **a retirar** nada a fecha e o «Retirar cartaz» não volta a pedir (`ocupado`). Os erros ficam
 * dentro dela, por cima dos botões. Papel, sem dourado: o perigo é a única cor forte (R-03 3.11).
 *
 * Quem a controla é a `CartazDoEvento`; a folha só desenha e avisa.
 */
export function FolhaRetirarCartaz({
  aberta,
  titulo,
  ocupado,
  erro,
  aoConfirmar,
  aoCancelar,
}: {
  aberta: boolean;
  /** O título do evento como está guardado (não o que se está a escrever). */
  titulo: string;
  ocupado: boolean;
  /** A frase do erro do `DELETE`, já do ecrã (nunca a `mensagem` do backend). */
  erro: string | null;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}): ReactElement {
  const botaoDeCancelar = useRef<HTMLButtonElement>(null);

  // Depois de a `Folha` abrir (o `showModal` dela corre antes): a ação segura.
  useEffect(() => {
    if (aberta) botaoDeCancelar.current?.focus();
  }, [aberta]);

  return (
    <Folha
      aberta={aberta}
      // Fechada, a Folha não leva texto: um título no DOM de uma folha escondida confunde.
      titulo={aberta ? TEXTOS.retirarTitulo : ""}
      aoFechar={() => {
        if (!ocupado) aoCancelar();
      }}
    >
      {aberta && (
        <>
          <p className="text-corpo text-texto">{TEXTOS.vaisRetirar(titulo)}</p>
          <p className="text-corpo text-texto">{TEXTOS.retirarAviso}</p>
          {erro !== null && (
            <p role="status" className="text-corpo text-erro">
              {erro}
            </p>
          )}
          <Botao
            variante="perigo"
            larguraTotal
            desativado={ocupado}
            aTrabalhar={ocupado}
            textoATrabalhar={TEXTOS.aRetirarCartaz}
            onClick={aoConfirmar}
          >
            {TEXTOS.retirarCartaz}
          </Botao>
          <Botao ref={botaoDeCancelar} larguraTotal desativado={ocupado} onClick={aoCancelar}>
            {TEXTOS.cancelar}
          </Botao>
        </>
      )}
    </Folha>
  );
}
