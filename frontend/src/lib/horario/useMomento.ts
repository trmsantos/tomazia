import { useEffect, useMemo, useState } from "react";

import type { Info } from "../api/publico";
import { esperaAteAProximaMudanca, estadoDoHorario, periodosDaSemana } from "./estado-do-horario";
import type { EstadoDoHorario } from "./estado-do-horario";

/**
 * O estado do momento, a recalcular-se sozinho (5.3), ou `null` se este
 * aparelho não souber que horas são em Lisboa.
 *
 * Um só `setTimeout`, nunca um `setInterval`: ao calcular o momento calcula-se
 * também **quando muda a seguir** (até uma hora, no máximo) e agenda-se aí.
 * Recalcula também ao voltar ao ecrã — um telemóvel bloqueado suspende os
 * temporizadores, e quem o desbloqueia às 02:10 não pode ver «Aberto até às
 * 02:00» — e limpa tudo ao desmontar.
 *
 * Com `horario` a `null` devolve `null` e não agenda nada.
 *
 * **Sem Lisboa não há momento**: nem linha, nem destaque, nem temporizador. Não
 * se adivinha o dia com o relógio do telemóvel.
 */
export function useMomento(horario: NonNullable<Info["horario"]> | null): EstadoDoHorario | null {
  const periodos = useMemo(() => (horario === null ? null : periodosDaSemana(horario)), [horario]);
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    if (periodos === null) return undefined;
    const calculo = periodos;
    let temporizador: ReturnType<typeof setTimeout> | undefined;

    function recalcular(): void {
      clearTimeout(temporizador);
      temporizador = undefined;

      const instante = new Date();
      setAgora(instante);
      try {
        temporizador = setTimeout(recalcular, esperaAteAProximaMudanca(calculo, instante));
      } catch {
        // Sem Lisboa: nada agendado (5.3, 5).
      }
    }

    function aoVoltarAoEcra(): void {
      if (document.visibilityState === "visible") recalcular();
    }

    try {
      temporizador = setTimeout(recalcular, esperaAteAProximaMudanca(calculo, new Date()));
    } catch {
      // Sem Lisboa: nada agendado (5.3, 5).
    }
    document.addEventListener("visibilitychange", aoVoltarAoEcra);
    window.addEventListener("pageshow", recalcular);

    return () => {
      clearTimeout(temporizador);
      document.removeEventListener("visibilitychange", aoVoltarAoEcra);
      window.removeEventListener("pageshow", recalcular);
    };
  }, [periodos]);

  return useMemo(() => {
    if (periodos === null) return null;
    try {
      return estadoDoHorario(periodos, agora);
    } catch {
      return null;
    }
  }, [periodos, agora]);
}
