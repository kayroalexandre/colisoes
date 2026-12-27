/** Mantém a tela acesa durante a partida, onde o aparelho permitir. */
let lock: WakeLockSentinel | null = null;
let wanted = false;

export function keepScreenOn(on: boolean): void {
  // O sistema solta a trava quando o app sai da frente; ao voltar, pede de novo.
  document.addEventListener('visibilitychange', reapply);
  wanted = on;
  void apply();
}

const reapply = () => void apply();

async function apply(): Promise<void> {
  if (!('wakeLock' in navigator)) return;
  try {
    if (wanted && document.visibilityState === 'visible' && (!lock || lock.released)) {
      lock = await navigator.wakeLock.request('screen');
    }
    // A partida pode ter parado enquanto o pedido era atendido.
    if (!wanted && lock && !lock.released) await lock.release();
  } catch {
    // Negado (bateria fraca, por exemplo): a tela só apaga no tempo normal.
  }
}
