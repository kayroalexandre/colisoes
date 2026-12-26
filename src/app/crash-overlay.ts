/** Mostra na tela qualquer erro não tratado, em vez de deixar o app congelado em silêncio. */
let shown = false;

export function reportCrash(error: unknown): void {
  console.error(error);
  if (shown) return;
  shown = true;

  const overlay = document.createElement('div');
  overlay.id = 'crashOverlay';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-label', 'Erro no simulador');
  overlay.innerHTML = `
    <div class="crash-card">
      <strong>Algo deu errado no simulador</strong>
      <pre></pre>
      <button type="button">Recarregar</button>
    </div>`;
  const detail = overlay.querySelector('pre');
  if (detail) detail.textContent = error instanceof Error ? error.message : String(error);
  overlay.querySelector('button')?.addEventListener('click', () => location.reload());
  document.body.append(overlay);
}

export function installCrashHandlers(): void {
  window.addEventListener('error', (evt) => {
    // Aviso inofensivo do navegador, não é uma falha.
    if (evt.message.startsWith('ResizeObserver loop')) return;
    reportCrash(evt.error ?? evt.message);
  });
  window.addEventListener('unhandledrejection', (evt) => reportCrash(evt.reason));
}
