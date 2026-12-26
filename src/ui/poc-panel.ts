/** Aba "POC" (detalhes e histórico) e o aviso flutuante de contato. */
import { CONTACT_SHORT_LABEL, type Simulator } from '../app/simulator';
import type { ContactBody } from '../physics/types';
import type { TimedContact } from '../render/context';
import { byId, onClick, setText } from './dom';
import { CONTACT_LABEL, contactToText } from './poc-text';
import { showToast } from './toast';

const KIND_COLOR = { ss: 'text-amber-300', w1: 'text-sky-300', w2: 'text-rose-300' } as const;
const BODY_COLOR = ['text-sky-300', 'text-rose-300'] as const;

function breakdownHtml(body: ContactBody, isWall: boolean): string {
  const title = isWall ? 'reflexão na parede rígida' : 'antes → depois em n̂, t̂';
  return `
    <div class="${BODY_COLOR[body.index]} font-semibold font-sans not-first:pt-1.5 not-first:border-t border-white/10">Esfera ${body.index + 1} (${title}):</div>
    <div class="text-neutral-200">v<sub>n</sub>: ${body.vnBefore.toFixed(2)} → <span class="text-emerald-300">${body.vnAfter.toFixed(2)}</span> m/s${isWall ? ' (invertida)' : ''}</div>
    <div class="text-neutral-300">v<sub>t</sub>: ${body.vtBefore.toFixed(2)} → <span class="text-amber-300">${body.vtAfter.toFixed(2)}</span> m/s (inalterada)</div>`;
}

export function mountPocPanel(sim: Simulator): void {
  const chip = byId('pocLiveChip');
  const setChipVisible = (visible: boolean) => {
    chip.classList.toggle('hidden', !visible);
    chip.classList.toggle('flex', visible);
  };

  const renderDetails = () => {
    const poc = sim.selectedPoc;
    byId('pocEmptyMsg').classList.toggle('hidden', poc !== null);
    byId('pocDetails').classList.toggle('hidden', poc === null);
    if (!poc) return;
    setText('pocType', CONTACT_LABEL[poc.kind]);
    setText('pocTime', `t = ${poc.time.toFixed(3)} s`);
    setText('pocCoord', `(${poc.x.toFixed(2)}, ${poc.y.toFixed(2)}) m`);
    setText('pocNormal', `(${poc.nx.toFixed(3)}, ${poc.ny.toFixed(3)})`);
    setText('pocImpulse', `${poc.impulse.toFixed(3)} N·s`);
    setText('pocAngle', `${poc.angleDeg.toFixed(1)}°`);
    byId('pocBreakdown').innerHTML = poc.bodies
      .map((body) => breakdownHtml(body, poc.kind !== 'ss'))
      .join('');
  };

  const historyItem = (poc: TimedContact): HTMLElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'poc-history-item';
    btn.setAttribute('aria-pressed', String(poc.id === sim.selectedPoc?.id));
    btn.innerHTML = `
      <span class="${KIND_COLOR[poc.kind]} font-semibold">#${poc.id} ${CONTACT_SHORT_LABEL[poc.kind]}</span>
      <span class="text-neutral-400 tabular-nums">t=${poc.time.toFixed(2)}s · ${poc.impulse.toFixed(1)} N·s</span>`;
    btn.addEventListener('click', () => sim.selectContact(poc));
    return btn;
  };

  const renderHistory = () => {
    setText('pocHistoryCount', String(sim.history.length));
    byId('pocHistoryEmpty').classList.toggle('hidden', sim.history.length > 0);
    byId('pocHistoryList').replaceChildren(...sim.history.map(historyItem).reverse());
  };

  sim.on('contacts', () => {
    renderDetails();
    renderHistory();
    if (!sim.lastPoc) setChipVisible(false);
  });
  sim.on('running', (running) => {
    if (running) setChipVisible(false);
  });
  sim.on('pausedAtContact', (poc) => {
    const impulse = `|J| = ${poc.impulse.toFixed(2)} N·s`;
    setText('pocLiveChipText', `POC · ${CONTACT_SHORT_LABEL[poc.kind]} · ${impulse}`);
    setChipVisible(true);
  });

  onClick('btnCopyPOC', () => {
    if (!sim.selectedPoc) {
      showToast('Nenhum POC registrado ainda');
      return;
    }
    copyText(contactToText(sim.selectedPoc)).then(
      () => showToast('Dados do POC copiados!'),
      () => showToast('Não foi possível copiar automaticamente'),
    );
  });
}

async function copyText(text: string): Promise<void> {
  // A API só existe em HTTPS ou localhost; na rede local por HTTP ela é indefinida.
  if (!navigator.clipboard) throw new Error('Área de transferência indisponível');
  await navigator.clipboard.writeText(text);
}
