import { expect, test, type Page } from '@playwright/test';

const time = async (page: Page) =>
  Number((await page.locator('#timeBadge').textContent())!.replace(/[^\d.]/g, ''));

async function openTab(page: Page, tab: string): Promise<void> {
  if (await page.locator('#inspectorDrawer.drawer-closed').count()) {
    await page.getByRole('button', { name: 'Abrir painel' }).click();
  }
  await page.locator(`[data-tab="${tab}"]`).click();
}

/** Começa uma partida só com os pilotos. */
async function watch(page: Page): Promise<void> {
  await page.locator('#btnWatch').click();
  await expect.poll(() => time(page)).toBeGreaterThan(0.1);
}

let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await watch(page);
});

test.afterEach(async ({ page }) => {
  expect(errors).toEqual([]);
  await expect(page.locator('#crashOverlay')).toHaveCount(0);
});

test('abre e continua funcionando sem internet', async ({ page, context }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost') && !/^(data|blob):/.test(r.url()))
      external.push(r.url());
  });
  await openTab(page, 'config');
  await expect(page.locator('#offlineStatus')).toHaveText('Pronto para uso offline');

  const failed: string[] = [];
  page.on('requestfailed', (r) => failed.push(`${r.failure()?.errorText} ${r.url()}`));
  await context.setOffline(true);
  await page.reload();
  await watch(page);
  await expect
    .poll(() => page.evaluate(() => document.fonts.check('12px "Inter Variable"', 'Colisões')))
    .toBe(true);
  expect(external).toEqual([]);
  expect(failed).toEqual([]);
});

test('o manifesto permite instalar', async ({ page }) => {
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const response = await page.request.get(new URL(href!, page.url()).href);
  const manifest = (await response.json()) as { display: string; icons: { src: string }[] };
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) {
    expect((await page.request.get(new URL(icon.src, page.url()).href)).ok()).toBe(true);
  }
});

test('pausa, salta ao próximo POC e mostra os dados do contato', async ({ page }) => {
  await page.keyboard.press('Space');
  const paused = await time(page);
  await page.waitForTimeout(200);
  expect(await time(page)).toBe(paused);

  await page.keyboard.press('p');
  await expect(page.locator('#pocLiveChip')).toBeVisible();
  expect(await time(page)).toBeGreaterThan(paused);
  await page.locator('#pocLiveChip').click();
  await expect(page.locator('#pocDetails')).toBeVisible();
  await expect(page.locator('#pocBreakdown')).toContainText('Esfera');
  await expect(page.locator('#pocArea')).toContainText('cm²');
  await expect(page.locator('#telKEErr')).toHaveText('0.000000%');
});

test('controla tudo pelo menu flutuante', async ({ page }) => {
  await page.locator('#btnControlsFab').click();
  await page.locator('#btnPlayPause').click();
  await expect(page.locator('#playPauseLabel')).toHaveText('Continuar');
  await page.getByRole('button', { name: '0.25×', exact: true }).first().click();
  await expect(page.locator('#timeScaleVal')).toHaveText('0.25×');
  await page.locator('#btnToggleSound').click();
  await expect(page.locator('#soundLabel')).toHaveText('Som desligado');
  await page.locator('#btnReset').click();
  expect(await time(page)).toBeLessThan(0.2);
});

test('lembra preferências e cenário depois de fechar', async ({ page }) => {
  await openTab(page, 'presets');
  await page.locator('[data-preset=heavyLight]').click();
  await openTab(page, 'config');
  await page.locator('label:has(#chkGrid)').click();
  await page.reload();
  await expect(page.locator('#chkGrid')).toBeChecked();
  await expect(page.locator('[data-preset=heavyLight]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-field=summary]').first()).toContainText('10.0 kg');
});

test('reiniciar um cenário aleatório repete o mesmo cenário', async ({ page }) => {
  await page.keyboard.press('Space');
  await openTab(page, 'presets');
  await page.locator('#btnRandom').click();
  const velocityInput = page.locator('[data-field=vx]').first();
  const velocity = await velocityInput.inputValue();
  await page.keyboard.press('p');
  await page.keyboard.press('r');
  await expect(velocityInput).toHaveValue(velocity);
});

test('arrastar uma esfera pausa e depois retoma a simulação', async ({ page }) => {
  // Câmera lenta para o ponteiro alcançar a esfera, que parte de (-2.2, -0.35).
  await page.evaluate(() =>
    localStorage.setItem(
      'colisoes:settings:v2',
      JSON.stringify({ timeScale: 0.1, preset: 'oblique' }),
    ),
  );
  await page.reload();
  const { width, height } = page.viewportSize()!;
  const top = (await page.locator('#topBar').boundingBox())!.height + 6;
  const bottom = 24;
  const side = Math.min(width, height - top - bottom);
  const scale = (side / 2 - (side < 480 ? 20 : 36)) / 5;
  const x = width / 2 - 2.2 * scale;
  const y = top + (height - top - bottom) / 2 + 0.35 * scale;

  await page.keyboard.press('r');
  const angularMomentum = await page.locator('#telLz').textContent();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 40, { steps: 4 });
  await expect(page.locator('#playPauseLabel')).toHaveText('Continuar');
  const dragged = await time(page);
  await expect(page.locator('#telLz')).not.toHaveText(angularMomentum!);
  await expect(page.locator('[data-field=speed]').first()).toHaveText('3.97 m/s'); // só a posição mudou

  await page.mouse.up();
  await expect(page.locator('#playPauseLabel')).toHaveText('Pausar');
  await expect.poll(() => time(page)).toBeGreaterThan(dragged);
});

test('escolhe uma esfera e a atrai segurando na arena', async ({ page }) => {
  await page.reload();
  await expect(page.locator('.pick-btn')).toHaveCount(6);
  expect(await time(page)).toBe(0); // espera a escolha
  await page.locator('[data-level=normal]').click();
  await expect(page.locator('[data-level=normal]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.pick-btn').nth(2).click();
  await expect(page.locator('#pickCard')).toBeHidden();
  await expect(page.locator('.score-mine')).toHaveCount(1);
  await expect.poll(() => time(page)).toBeGreaterThan(0.05);

  // Com a parede a 2 m ou mais, meio segundo de atração sempre muda a velocidade.
  const velocity = page.locator('[data-field=speed]').nth(2);
  const before = await velocity.textContent();
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await expect(velocity).not.toHaveText(before!);
});

test('o som já está ligado quando a partida começa', async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        (window as unknown as { sound: AudioContext }).sound = this;
      }
    };
  });
  await page.reload();
  await page.locator('.pick-btn').first().click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { sound: AudioContext }).sound.state))
    .toBe('running');
});

test('joga uma partida até o fim, guarda o resultado e começa outra', async ({ page }) => {
  test.slow();
  await page.evaluate(() =>
    localStorage.setItem('colisoes:settings:v2', JSON.stringify({ timeScale: 3 })),
  );
  await page.reload();
  await page.locator('.pick-btn').first().click();
  await expect(page.locator('#resultCard')).toBeVisible({ timeout: 80_000 });
  await expect(page.locator('#resultTitle')).toContainText('venceu');
  await expect(page.locator('.score-out')).toHaveCount(5);
  await page.locator('#btnNewRound').click();
  await expect(page.locator('#resultCard')).toBeHidden();
  await expect(page.locator('#pickCard')).toBeVisible();
  await page.reload();
  await expect(page.locator('#pickRecord')).toContainText('em 1 partida');
});
