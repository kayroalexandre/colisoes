/** Painel lateral, abas e encaixe da arena na área livre da tela. */
import type { Simulator } from '../app/simulator';
import type { Renderer } from '../render/renderer';
import { byId, onClick } from './dom';

export type TabKey = 'bodies' | 'presets' | 'physics' | 'poc' | 'config';

const DESKTOP = matchMedia('(min-width: 1024px)');
const GAP = 16;

export class Layout {
  drawerOpen = false;
  private readonly drawer = byId('inspectorDrawer');
  private readonly toggle = byId('btnToggleDrawer');
  private readonly stage = byId('canvasContainer');
  private readonly topBar = byId('topBar');

  constructor(
    private readonly sim: Simulator,
    private readonly renderer: Renderer,
    private readonly onDrawerOpen: () => void,
  ) {
    onClick('btnToggleDrawer', () => this.setDrawerOpen(!this.drawerOpen));
    onClick('btnCloseDrawer', () => this.setDrawerOpen(false));
    onClick('drawerBackdrop', () => this.setDrawerOpen(false));
    onClick('btnEnergyChip', () => this.activateTab('physics'));
    onClick('pocLiveChip', () => this.setDrawerOpen(true, 'poc'));
    this.tabs.forEach((tab) => {
      tab.addEventListener('click', () => this.activateTab(tab.dataset.tab as TabKey));
    });

    const observer = new ResizeObserver(() => this.fit());
    observer.observe(this.stage);
    observer.observe(this.topBar);
    observer.observe(byId('pickCard')); // aparece, some e muda de altura
    this.fit();
  }

  setDrawerOpen(open: boolean, tab?: TabKey): void {
    const hadFocusInside = this.drawer.contains(document.activeElement);
    this.drawerOpen = open;
    this.drawer.classList.toggle('drawer-open', open);
    this.drawer.classList.toggle('drawer-closed', !open);
    this.drawer.inert = !open; // fechado, sai da navegação por teclado
    this.toggle.setAttribute('aria-expanded', String(open));
    byId('drawerBackdrop').classList.toggle('hidden', !open);
    if (tab) this.activateTab(tab);
    if (open) this.onDrawerOpen();
    this.fit();
    if (!open && hadFocusInside) this.toggle.focus();
  }

  activateTab(key: TabKey): void {
    this.tabs.forEach((tab) => {
      const active = tab.dataset.tab === key;
      tab.classList.toggle('tab-active', active);
      tab.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `tab-${key}`);
    });
  }

  /** Faixa de baixo ocupada pelo placar ou, no celular em pé, pelo cartão de escolha. */
  private get bottomInset(): number {
    if (!this.sim.world.linesRule) return 24;
    const card = byId('pickCard');
    const cardIsBelow = innerHeight >= innerWidth;
    return this.sim.stage === 'choosing' && cardIsBelow ? card.offsetHeight + 20 : 88;
  }

  /** Recalcula a escala da arena e desloca o HUD para a área não coberta pelo painel. */
  fit(): void {
    const { width, height } = this.stage.getBoundingClientRect();
    if (width < 1 || height < 1) return;

    const reserve = this.drawerOpen && DESKTOP.matches ? this.drawer.offsetWidth + GAP : 0;
    const topHeight = this.topBar.getBoundingClientRect().height;
    this.sim.camera.fit(
      {
        width,
        height,
        dpr: Math.min(window.devicePixelRatio || 1, 3),
        topInset: Math.max(54, Math.min(120, topHeight + 6)),
        bottomInset: this.bottomInset,
        rightReserve: reserve,
      },
      this.sim.world.openRadius,
    );
    this.renderer.resize();

    const shift = reserve > 0 ? `${reserve + 8}px` : '';
    this.topBar.style.paddingRight = shift;
    this.toggle.classList.toggle('lg:hidden', reserve > 0);
    const center = reserve > 0 ? `calc(50% - ${reserve * 0.5}px)` : '50%';
    byId('pocLiveChip').style.left = center;
    for (const id of ['announcer', 'scoreboard', 'resultCard', 'playerOut'])
      byId(id).style.left = center;

    // Redesenha já: mudar o tamanho apaga o canvas e esperar o quadro causaria um pisco.
    this.renderer.draw(this.sim, performance.now());
  }

  private get tabs(): NodeListOf<HTMLElement> {
    return document.querySelectorAll('.tab-btn');
  }
}
