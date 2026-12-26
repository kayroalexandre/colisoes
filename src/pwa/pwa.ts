/** Funcionamento offline, atualização de versão e instalação no aparelho. */
import { registerSW } from 'virtual:pwa-register';
import { byId, onClick, setText } from '../ui/dom';
import { showToast } from '../ui/toast';

/** Evento do Chromium, ainda fora dos tipos padrão do TypeScript. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIos(): boolean {
  // O iPad se apresenta como Mac, mas é o único "Mac" com tela de toque.
  const isIpad = navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || isIpad;
}

function isInstalled(): boolean {
  const iosStandalone = (navigator as { standalone?: boolean }).standalone === true;
  return iosStandalone || matchMedia('(display-mode: standalone)').matches;
}

function mountInstall(): void {
  const button = byId('btnInstall');
  let pending: BeforeInstallPromptEvent | null = null;

  const markInstalled = () => {
    button.classList.add('hidden');
    setText('installHint', 'Aplicativo instalado neste aparelho.');
  };
  if (isInstalled()) {
    markInstalled();
    return;
  }
  if (isIos()) {
    setText(
      'installHint',
      'No iPhone ou iPad: abra no Safari, toque em Compartilhar e em "Adicionar à Tela de Início".',
    );
  }

  window.addEventListener('beforeinstallprompt', (evt) => {
    evt.preventDefault();
    pending = evt as BeforeInstallPromptEvent;
    button.classList.remove('hidden');
    setText('installHint', 'Abre em tela cheia, com ícone próprio, e funciona sem internet.');
  });
  window.addEventListener('appinstalled', markInstalled);
  onClick('btnInstall', () => {
    // O navegador só permite usar cada convite uma vez.
    void pending?.prompt();
    pending = null;
    button.classList.add('hidden');
  });
}

function mountOfflineStatus(): void {
  const ready = () => setText('offlineStatus', 'Pronto para uso offline');
  if (!('serviceWorker' in navigator)) {
    setText('offlineStatus', 'Offline indisponível aqui (requer HTTPS)');
    return;
  }
  // Só está pronto quando o service worker passa a atender esta página.
  if (navigator.serviceWorker.controller) ready();
  else navigator.serviceWorker.addEventListener('controllerchange', ready, { once: true });

  const update = registerSW({
    onOfflineReady: () => showToast('Pronto para uso offline'),
    // Quem decide a hora de atualizar é o usuário, para não perder a simulação aberta.
    onNeedRefresh: () => byId('updateBanner').classList.remove('hidden'),
    onRegisterError: () => setText('offlineStatus', 'Não foi possível ativar o modo offline'),
  });
  onClick('btnUpdate', () => void update(true));
  onClick('btnDismissUpdate', () => byId('updateBanner').classList.add('hidden'));
}

export function mountPwa(): void {
  mountInstall();
  mountOfflineStatus();
}
