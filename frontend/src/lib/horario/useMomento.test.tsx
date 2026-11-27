import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { horarioPadrao } from "../../testes/visita-nos";
import { useMomento } from "./useMomento";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useMomento", () => {
  it("sem horário devolve null e não agenda nada", () => {
    vi.setSystemTime(new Date("2026-07-09T17:00:00Z"));
    const espiao = vi.spyOn(globalThis, "setTimeout");
    const { result } = renderHook(() => useMomento(null));
    expect(result.current).toBeNull();
    expect(espiao).not.toHaveBeenCalled();
  });

  it("quinta às 18:00 com 17:00–02:00 está aberto até às 02:00", () => {
    vi.setSystemTime(new Date("2026-07-09T17:00:00Z"));
    const horario = horarioPadrao();
    const { result } = renderHook(() => useMomento(horario));
    expect(result.current).toMatchObject({ tipo: "aberto", fechaAs: "02:00" });
  });

  it("às 02:00 passa a fechado, sem setInterval", () => {
    vi.setSystemTime(new Date("2026-07-10T00:59:00Z"));
    const intervalo = vi.spyOn(globalThis, "setInterval");
    const horario = horarioPadrao();
    const { result } = renderHook(() => useMomento(horario));
    expect(result.current?.tipo).toBe("aberto");
    act(() => {
      vi.advanceTimersByTime(61_000);
    });
    expect(result.current?.tipo).toBe("fechado");
    expect(intervalo).not.toHaveBeenCalled();
  });

  it("limpa o temporizador ao desmontar", () => {
    vi.setSystemTime(new Date("2026-07-09T17:00:00Z"));
    const horario = horarioPadrao();
    const { unmount } = renderHook(() => useMomento(horario));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
