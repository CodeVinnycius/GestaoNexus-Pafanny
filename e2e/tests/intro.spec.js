// Intro de abertura (css/intro.css + js/intro.js): aparece uma vez por sessão, pula de vários
// jeitos, não existe sem JS nem com movimento reduzido e não causa overflow horizontal.
const { test, expect } = require('@playwright/test');

// Estes testes medem tempo (2,5 s de intro, pular em < 1,2 s). Com seis navegadores rodando juntos a
// máquina fica sem CPU e um ou outro passa do tempo; isolados, todos passam sempre. Uma nova tentativa.
test.describe.configure({ retries: 1 });

const TELA = '.fx-intro-tela';
const LARGURAS = [320, 375, 414, 768, 1024, 1440, 1920];

/** Classes da intro que sobraram no <html> e se a tela da intro ainda existe. */
const restos = page => page.evaluate(() => ({
  classes: [...document.documentElement.classList].filter(c => c.startsWith('fx-intro')),
  tela: !!document.querySelector('.fx-intro-tela')
}));

/** Rede de celular: o CSS principal chega 300 ms depois (o intro.js, pequeno e async, roda antes
 *  da primeira pintura, como no mundo real). Sem isso, num servidor local instantâneo o Firefox às
 *  vezes pinta antes e a intro (corretamente) desiste. */
const redeDeCelular = page => page.route(/\/css\/loja\.css/, async r => { await new Promise(ok => setTimeout(ok, 300)); await r.continue(); });

test.describe('aparece e some', () => {
  test.beforeEach(({ page }) => redeDeCelular(page));
  test('primeira visita: intro com foco no "Pular" e termina sozinha em até 2,5 s', async ({ page }) => {
    // A duração é medida dentro da página (quando a tela entra e sai do DOM), sem a latência do teste.
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const tem = !!document.querySelector('.fx-intro-tela');
        if (tem && !window.__introEntrou) window.__introEntrou = performance.now();
        if (!tem && window.__introEntrou && !window.__introSaiu) window.__introSaiu = performance.now();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator(TELA)).toBeVisible();
    await expect(page.locator(TELA)).toHaveClass(/fx-intro-tela--a/); // conceito padrão
    await expect(page.locator('.fx-intro-tela__pular')).toBeFocused();
    await expect(page.locator(TELA)).toHaveCount(0, { timeout: 6000 });
    const duracao = await page.evaluate(() => window.__introSaiu - window.__introEntrou);
    expect(duracao).toBeLessThan(2700); // 2,45 s de intro + um quadro de folga
    expect(await restos(page)).toEqual({ classes: [], tela: false });
    // O hero entra logo depois e fica visível.
    await page.waitForTimeout(1600);
    expect(await page.locator('.hero__copy > :not(.fx-decor)').evaluateAll(els => els.map(e => getComputedStyle(e).opacity))).toEqual(['1', '1', '1', '1']);
  });

  test('uma vez por sessão: recarregar e navegar não mostram de novo', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator(TELA)).toBeVisible();
    await expect(page.locator(TELA)).toHaveCount(0, { timeout: 4000 });
    await page.reload();
    await page.waitForTimeout(300);
    expect(await restos(page)).toEqual({ classes: [], tela: false });
    await page.goto('/loja.html');
    await page.waitForTimeout(300);
    expect(await restos(page)).toEqual({ classes: [], tela: false });
  });

  test('link direto para uma seção não mostra a intro', async ({ page }) => {
    await page.goto('/#catalogo');
    await page.waitForTimeout(300);
    expect(await restos(page)).toEqual({ classes: [], tela: false });
  });

  test('?intro=0 desliga; ?intro=a|b|c mostra sempre o conceito pedido', async ({ page }) => {
    await page.goto('/?intro=0');
    await page.waitForTimeout(300);
    expect(await restos(page)).toEqual({ classes: [], tela: false });
    for (const c of ['a', 'b', 'c']) {
      await page.goto(`/?intro=${c}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator(TELA)).toHaveClass(new RegExp(`fx-intro-tela--${c}`));
      await expect(page.locator(TELA)).toHaveCount(0, { timeout: 4000 });
      expect(await restos(page)).toEqual({ classes: [], tela: false });
    }
  });
});

test.describe('pular', () => {
  test.beforeEach(({ page }) => redeDeCelular(page));
  for (const [nome, acao] of [
    ['botão "Pular"', page => page.locator('.fx-intro-tela__pular').click({ force: true }) /* a fonte trocando no carregamento conta como "instável" */],
    ['clique em qualquer lugar', page => page.mouse.click(40, 140)],
    ['tecla ESC', page => page.keyboard.press('Escape')],
    ['Tab sai do "Pular" e vai para a página', page => page.keyboard.press('Tab')]
  ]) {
    test(nome, async ({ page }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.fx-intro-tela__pular')).toBeFocused();
      const inicio = Date.now();
      await acao(page);
      await expect(page.locator(TELA)).toHaveCount(0, { timeout: 1500 });
      expect(Date.now() - inicio).toBeLessThan(1200);
      expect(await restos(page)).toEqual({ classes: [], tela: false });
      // O foco nunca fica preso nem perdido dentro de algo que sumiu.
      expect(await page.evaluate(() => !document.activeElement || document.body.contains(document.activeElement))).toBe(true);
    });
  }

  test('pular não deixa nada escondido no hero', async ({ page }) => {
    await page.goto('/?intro=b', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(2200);
    const opacidades = await page.locator('.hero__copy > :not(.fx-decor), .hero__figure').evaluateAll(els => els.map(e => getComputedStyle(e).opacity));
    expect(opacidades.every(o => o === '1')).toBe(true);
  });
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('não existe intro e o site aparece normal', async ({ page }) => {
    await page.goto('/?intro=a');
    expect(await restos(page)).toEqual({ classes: [], tela: false });
    await expect(page.locator('#hero-title')).toBeVisible();
    await expect(page.locator('#hero-img')).toBeVisible();
    const veu = await page.evaluate(() => getComputedStyle(document.documentElement, '::before').content);
    expect(veu === 'none' || veu === 'normal').toBe(true);
  });
});

test.describe('prefers-reduced-motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('nenhuma intro, nem pedindo pelo endereço', async ({ page }) => {
    for (const url of ['/', '/?intro=a', '/?intro=b', '/?intro=c']) {
      await page.goto(url);
      await page.waitForTimeout(200);
      expect(await restos(page), url).toEqual({ classes: [], tela: false });
    }
  });
});

test('intro.js chegou depois do site aparecer: não mostra a intro (nunca cobre o que já apareceu)', async ({ page }) => {
  await page.route(/\/js\/intro\.js/, async r => { await new Promise(ok => setTimeout(ok, 1500)); await r.continue(); });
  await page.goto('/');
  await page.waitForTimeout(2000);
  expect(await restos(page)).toEqual({ classes: [], tela: false });
  expect(await page.locator('.hero__copy').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
  // E a visita não conta como vista: na próxima página a intro ainda pode aparecer.
  expect(await page.evaluate(() => sessionStorage.getItem('pafanny-intro-vista'))).toBeNull();
});

test('intro.css não carrega: a intro desiste e o site aparece', async ({ page }) => {
  await page.route(/\/css\/intro\.css/, r => r.abort());
  await redeDeCelular(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  expect(await restos(page)).toEqual({ classes: [], tela: false });
});

test('JS da intro bloqueado: o site aparece normal', async ({ page }) => {
  await page.route(/\/js\/intro\.js/, r => r.abort());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  expect(await restos(page)).toEqual({ classes: [], tela: false });
  expect(await page.locator('.hero__copy').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
});

test('sem os dois arquivos da intro, nada dela sobra na página', async ({ page }) => {
  await page.route(/\/(css\/intro\.css|js\/intro\.js)/, r => r.abort());
  await page.goto('/?intro=a');
  await page.waitForSelector('.produto-card');
  expect(await restos(page)).toEqual({ classes: [], tela: false });
  expect(await page.locator('[class*="fx-intro"]').count()).toBe(0);
});

test('sessionStorage indisponível: sem intro (não dá para garantir "uma vez só")', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('bloqueado'); } });
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(300);
  expect(await restos(page)).toEqual({ classes: [], tela: false });
});

test.describe('sem overflow horizontal durante a intro', () => {
  for (const largura of LARGURAS) {
    test(`${largura}px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura < 700 ? 760 : 900 });
      for (const c of ['a', 'b', 'c']) {
        await page.goto(`/?intro=${c}`, { waitUntil: 'domcontentloaded' });
        for (const espera of [500, 900, 900]) { // durante, já com o texto, e na saída
          await page.waitForTimeout(espera);
          const m = await page.evaluate(() => {
            const vw = document.documentElement.clientWidth;
            const fora = [...document.querySelectorAll('.fx-intro-tela__centro *')]
              .filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > vw + 1); })
              .map(el => el.className);
            return { scroll: document.documentElement.scrollWidth, client: vw, fora };
          });
          expect(m.scroll, `intro ${c}`).toBeLessThanOrEqual(m.client);
          expect(m.fora, `intro ${c}: texto cortado`).toEqual([]);
        }
      }
    });
  }
});
