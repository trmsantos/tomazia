import {
  MESES,
  comMaiuscula,
  diaDaSemanaEmLisboa,
  partesEmLisboa,
} from "../../../lib/formato/data-do-evento";
import { TEXTOS } from "./textos";

/**
 * A data de hoje no cabeçalho do Início (R-03, Tarefa 12, decisão 2 do Tomás): «Quinta, 26 de
 * novembro», como na maqueta, sem o «-feira» e sem o ano.
 *
 * Lida **em Lisboa** (ADR 0010) pelo mesmo formatador e pelas mesmas tabelas da data dos eventos
 * (`lib/formato/data-do-evento`), nunca pelo `Intl` nem pelo fuso do aparelho: o dia muda à
 * meia-noite de Lisboa. Função pura, com o `agora` por argumento. Sem Lisboa no aparelho
 * **lança** (`ErroSemLisboa`), e o Início mostra o erro de carregar (regra 10).
 */
export function dataDeHoje(agora: Date): string {
  const hoje = partesEmLisboa(agora);
  const mes = MESES[hoje.mes - 1];
  if (mes === undefined) {
    throw new Error("Não consegui escrever a data de hoje: o mês não está na tabela.");
  }
  const curto = diaDaSemanaEmLisboa(hoje).replace(/-feira$/, "");
  return TEXTOS.dataDeHoje(comMaiuscula(curto), hoje.dia, mes);
}
