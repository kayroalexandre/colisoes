/** Menu flutuante de reprodução, velocidade e som. */
import type { Simulator } from '../app/simulator';
import { byId, onClick, setText } from './dom';
import { formatTimeScale } from './format';
import { showToast } from './toast';

export class ControlsMenu {
  open = false;
  private readonly fab = byId('btnControlsFab');
  private readonly stack = byId('controlsMenuStack');
  private readonly speedToggle = byId('btnSpeedToggle');
  private readonly speedPopover = byId('speedPopover');

  constructor(private readonly sim: Simulator) {
    this.fab.addEventListener('click', () => this.setOpen(!this.open));
    this.speedToggle.addEventListener('click', () => this.setSpeedOpen(!this.speedOpen));

    onClick('btnPlayPause', () => sim.toggleRunning());
    onClick('btnNextPOC', () => sim.jumpToNextContact());
    onClick('btnStep', () => sim.stepOnce());
    onClick('btnReset', () => sim.restart());
    onClick('btnToggleSound', () => sim.toggleSound());
    onClick('btnClearTrails', () => {
      sim.clearMarks();
      showToast('Rastros e marcas limpos');
    });

    const slider = byId('sliderTimeScale', HTMLInputElement);
    slider.addEventListener('input', () => sim.updateSettings({ timeScale: slider.valueAsNumber }));
    this.quickButtons.forEach((btn) => {
      btn.addEventListener('click', () =>
        sim.updateSettings({ timeScale: Number(btn.dataset.timescale) }),
      );
    });

    // Fecha ao tocar em qualquer lugar fora do menu.
    document.addEventListener('pointerdown', (evt) => {
      const inside = evt.target instanceof Node && byId('controlsFabWrap').contains(evt.target);
      if (this.open && !inside) this.setOpen(false);
    });

    sim.on('running', () => this.renderRunning());
    sim.on('settings', () => this.renderSettings());
    this.renderRunning();
    this.renderSettings();
  }

  get speedOpen(): boolean {
    return !this.speedPopover.classList.contains('hidden');
  }

  setSpeedOpen(open: boolean): void {
    this.speedPopover.classList.toggle('hidden', !open);
    this.speedToggle.setAttribute('aria-expanded', String(open));
  }

  setOpen(open: boolean): void {
    const hadFocusInside = this.stack.contains(document.activeElement);
    this.open = open;
    this.stack.classList.toggle('controls-menu-open', open);
    this.stack.classList.toggle('controls-menu-closed', !open);
    this.stack.inert = !open;
    this.fab.setAttribute('aria-expanded', String(open));
    this.fab.setAttribute('aria-label', open ? 'Fechar controles' : 'Abrir controles');
    this.fab.classList.toggle('fab-open', open);
    if (!open) this.setSpeedOpen(false);
    if (!open && hadFocusInside) this.fab.focus();
  }

  private renderRunning(): void {
    const { running } = this.sim;
    byId('playIcon', SVGElement).classList.toggle('hidden', running);
    byId('pauseIcon', SVGElement).classList.toggle('hidden', !running);
    setText('playPauseLabel', running ? 'Pausar' : 'Continuar');
  }

  private renderSettings(): void {
    const { timeScale, soundEnabled } = this.sim.settings;
    const label = formatTimeScale(timeScale);
    byId('sliderTimeScale', HTMLInputElement).value = String(timeScale);
    setText('timeScaleVal', label);
    setText('timeScalePopoverVal', label);
    this.quickButtons.forEach((btn) => {
      const match = Math.abs(Number(btn.dataset.timescale) - timeScale) < 0.03;
      btn.setAttribute('aria-pressed', String(match));
    });

    setText('soundLabel', soundEnabled ? 'Som' : 'Mudo');
    byId('btnToggleSound').setAttribute('aria-pressed', String(soundEnabled));
    byId('soundOnIcon', SVGElement).classList.toggle('hidden', !soundEnabled);
    byId('soundOffIcon', SVGElement).classList.toggle('hidden', soundEnabled);
  }

  private get quickButtons(): NodeListOf<HTMLElement> {
    return document.querySelectorAll('.ts-quick');
  }
}
