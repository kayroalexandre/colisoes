/** Aba "POC" (detalhes e histórico) e o aviso flutuante de contato. */
import { contactLabel, type Simulator } from '../app/simulator';
import type { Contact, ContactBody } from '../physics/types';
import { bodyColor } from '../render/palette';
import { byId, onClick, setText } from './dom';
import { contactToText, impactStyle } from './poc-text';
import { hideDragHint } from './drag-hint';
import { showToast } from './toast';

function breakdownHtml(body: ContactBody): string {
  const row = (label: string, before: number, after: number, unit: string) =>
    `<div class="text-neutral-300">${label}: ${before.toFixed(2)} → <span class="text-white">${after.toFixed(2)}</span> ${unit}</div>`;
  return `
    <div class="font-semibold font-sans not-first:pt-1.5 not-first:border-t border-white/10" style="color: rgb(${bodyColor(body.id).base})">Esfera ${body.id + 1}, antes → depois:</div>
    ${row('v<sub>n</sub>', body.vnBefore, body.vnAfter, 'm/s')}
    ${row('v<sub>t</sub>', body.vtBefore, body.vtAfter, 'm/s')}
    ${row('giro', body.spinBefore, body.spinAfter, 'rad/s')}`;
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
    setText('pocType', contactLabel(poc));
    setText('pocTime', `t = ${poc.time.toFixed(3)} s`);
    setText('pocCoord', `(${poc.x.toFixed(2)}, ${poc.y.toFixed(2)}) m`);
    setText('pocNormal', `(${poc.nx.toFixed(3)}, ${poc.ny.toFixed(3)})`);
    setText('pocImpulse', `${poc.impulse.toFixed(3)} N·s`);
    setText('pocAngle', `${poc.angleDeg.toFixed(1)}° · ${impactStyle(poc.angleDeg)}`);
    setText('pocArea', `${(Math.PI * poc.patch.radius ** 2 * 1e4).toFixed(1)} cm²`);
    setText('pocWidth', `${(poc.patch.radius * 200).toFixed(1)} cm`);
    setText('pocCompression', `${(poc.patch.compression * 1000).toFixed(1)} mm`);
    setText('pocDuration', `${(poc.patch.duration * 1000).toFixed(1)} ms`);
    byId('pocBreakdown').innerHTML = poc.bodies.map(breakdownHtml).join('');
  };

  const historyItem = (poc: Contact): HTMLElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'poc-history-item';
    btn.setAttribute('aria-pressed', String(poc.id === sim.selectedPoc?.id));
    btn.innerHTML = `
      <span class="font-semibold">#${poc.id} ${contactLabel(poc)}</span>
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
    if (!sim.selectedPoc) setChipVisible(false);
  });
  sim.on('running', (running) => {
    if (running) setChipVisible(false);
  });
  sim.on('pausedAtContact', (poc) => {
    const impulse = `|J| = ${poc.impulse.toFixed(2)} N·s`;
    setText('pocLiveChipText', `POC · ${contactLabel(poc)} · ${impulse}`);
    hideDragHint();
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
