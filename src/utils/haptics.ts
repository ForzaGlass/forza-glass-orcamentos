import { useCallback, useEffect, useRef, useState } from 'react';

export type HapticKind = 'confirm' | 'danger' | 'light';

let globalHapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  globalHapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return globalHapticsEnabled;
}

/**
 * Dispara vibração física em aparelhos compatíveis (ex.: Android Chrome).
 * Em dispositivos/navegadores sem suporte (ex.: iOS Safari ou desktop), falha silenciosamente,
 * mantendo o feedback visual como garantia tátil universal.
 */
export function triggerHapticFeedback(kind: HapticKind = 'confirm'): void {
  try {
    if (!globalHapticsEnabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    if (kind === 'danger') {
      navigator.vibrate([32, 36, 42]);
    } else if (kind === 'confirm') {
      navigator.vibrate(24);
    } else {
      navigator.vibrate(14);
    }
  } catch {
    // Ignorar silenciosamente quando bloqueado pelo sistema operacional
  }
}

/**
 * Hook simples para aplicar feedback tátil + destaque visual azul temporário em botões
 * (evita cliques duplicados no celular ao adicionar itens, copiar ou salvar).
 */
export function useActionFeedback(durationMs = 950) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const trigger = useCallback(
    (key: string, kind: HapticKind = 'confirm') => {
      triggerHapticFeedback(kind);
      setActiveKey(key);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setActiveKey((curr) => (curr === key ? null : curr));
      }, durationMs);
    },
    [durationMs]
  );

  const isTriggered = useCallback(
    (key: string) => activeKey === key,
    [activeKey]
  );

  return { activeKey, trigger, isTriggered };
}
