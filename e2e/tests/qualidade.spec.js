// Armadilhas que já derrubaram um projeto parecido: overflow horizontal, site sem JS, reduced-motion e nomes que bloqueadores barram.
const { test, expect } = require('./sem-intro'); // intro já vista: aqui se testa o site

const LARGURAS = [320, 375, 414, 768, 1024, 1440, 1920];

async function percorrerPagina(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
      scrollTo(0, y); await new Promise(r => setTimeout(r, 60));
    }
    scrollTo(0, 0);
  });
}

test.describe('sem overflow horizontal', () => {
  for (const largura of LARGURAS) {
    test(`${largura}px`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto('/');
      await page.waitForSelector('.produto-card');
      await percorrerPagina(page);
      const medidas = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
        culpados: [...document.querySelectorAll('body *')]
          .filter(el => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1
            && !el.closest('.catalogo-chips, .produto-detalhe__galeria, .produto-detalhe__miniaturas, .hero, .sr-only, .skip-link, .fx-faixa__janela, .fx-depoimentos__trilho, .destaque-grid'))
          .slice(0, 5).map(el => `${el.tagName}.${el.className}`)
      }));
      expect(medidas.culpados, 'elementos passando da largura da tela').toEqual([]);
      expect(medidas.scroll).toBeLessThanOrEqual(medidas.client);

      // O modal de detalhe também não pode vazar.
      // dispatchEvent: o clique não espera as animações de rolagem pararem (sob carga isso demora)
      await page.locator('.produto-card__link').first().dispatchEvent('click');
      await page.waitForSelector('#btn-quero-esse');
      const modal = await page.evaluate(() => {
        const s = document.getElementById('sheet-produto');
        return { scroll: s.scrollWidth, client: s.clientWidth };
      });
      expect(modal.scroll).toBeLessThanOrEqual(modal.client);
    });
  }
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('conteúdo visível e completo', async ({ page }) => {
    await page.goto('/');
    for (const titulo of ['O conforto que', 'Escolha seu momento PAFANNY', 'Os pijamas PAFANNY',
      'Mais que um pijama, um momento seu.', 'Uma marca feita de carinho', 'Guia de Tamanhos',
      'Como comprar', 'Perguntas frequentes', 'Siga a PAFANNY']) {
      await expect(page.locator('main').getByText(titulo).first()).toBeVisible();
    }
    // Nada pode ficar preso em opacity 0 esperando o JS.
    const invisiveis = await page.evaluate(() => [...document.querySelectorAll('main *')]
      .filter(el => getComputedStyle(el).opacity === '0' && !el.closest('[hidden]'))
      .map(el => el.className || el.tagName));
    expect(invisiveis).toEqual([]);
    await expect(page.locator('#hero-img')).toBeVisible();
  });
});

test.describe('JS bloqueado ou API travada', () => {
  const semNadaInvisivel = page => page.evaluate(() => [...document.querySelectorAll('main .reveal')]
    .filter(el => getComputedStyle(el).opacity !== '1').map(el => el.className));

  test('loja.js bloqueado: conteúdo aparece mesmo assim', async ({ page }) => {
    await page.route(/\/js\/loja\.js/, r => r.abort());
    await page.goto('/');
    await page.waitForTimeout(5000);
    expect(await semNadaInvisivel(page)).toEqual([]);
  });

  test('API lenta: o conteúdo do <noscript> nunca aparece como texto', async ({ page }) => {
    await page.route('**/api/loja/produtos', () => { /* nunca responde */ });
    await page.goto('/');
    await page.waitForTimeout(1000);
    const texto = await page.locator('#catalogo').innerText();
    expect(texto).not.toContain('wa.me');
    expect(texto).not.toContain('<article');
    const largura = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(largura).toBe(true);
  });

  test('API de produtos travada: hero aparece na hora', async ({ page }) => {
    await page.route('**/api/loja/**', () => { /* nunca responde */ });
    await page.goto('/');
    await page.waitForTimeout(2000);
    await expect(page.locator('#hero-img')).toBeVisible();
    expect(await page.locator('.hero__copy').evaluate(el => getComputedStyle(el).opacity)).toBe('1');
  });
});

test.describe('prefers-reduced-motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sem movimento contínuo, conteúdo e estilo mantidos', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('.produto-card');
    await percorrerPagina(page);
    await page.waitForTimeout(500);
    const emLoop = await page.evaluate(() => document.getAnimations()
      .filter(a => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity)
      .map(a => a.animationName || a.constructor.name));
    expect(emLoop).toEqual([]);
    const opacidades = await page.evaluate(() => [...document.querySelectorAll('.reveal')]
      .map(el => getComputedStyle(el).opacity));
    expect(opacidades.every(o => o === '1')).toBe(true);
  });
});

test('nenhum nome que bloqueadores de anúncio costumam barrar', async ({ page }) => {
  const proibido = /(^|[^a-z])(ads?|advert\w*|banners?|track\w*|analytics|promo\w*|sponsor\w*)([^a-z]|$)/i;
  const urls = [];
  page.on('request', r => urls.push(new URL(r.url()).pathname));
  await page.goto('/');
  await page.waitForSelector('.produto-card');
  const nomes = await page.evaluate(() => [...document.querySelectorAll('*')]
    .flatMap(el => [el.id, ...el.classList]).filter(Boolean));
  expect(nomes.filter(n => proibido.test(n))).toEqual([]);
  // Fotos de produto têm nome aleatório (UUID) que às vezes contém "ad" (ex.: d54429ad-...): só a pasta conta.
  const semNomeDeFoto = u => /^\/(uploads|miniaturas)\//.test(u) ? u.replace(/[^/]+$/, '') : u;
  expect(urls.map(semNomeDeFoto).filter(u => proibido.test(u))).toEqual([]);
});

test('todos os arquivos da página respondem 200; os da loja com cache e gzip', async ({ page, request }) => {
  const falhas = [];
  page.on('response', r => { if (r.status() >= 400) falhas.push(`${r.status()} ${r.url()}`); });
  await page.goto('/');
  await page.waitForSelector('.produto-card');
  await page.waitForLoadState('networkidle');
  expect(falhas).toEqual([]);

  const html = await (await request.get('/')).text();
  const locais = [...html.matchAll(/(?:href|src)="(\/(?:css|js)\/[^"]+)"/g)].map(m => m[1]);
  expect(locais.length).toBeGreaterThan(3);
  for (const url of locais) {
    expect(url, 'link versionado').toMatch(/\?v=[0-9a-f]{10}$/);
    const r = await request.get(url, { headers: { 'Accept-Encoding': 'gzip' } });
    expect(r.status(), url).toBe(200);
    expect(r.headers()['cache-control'], url).toContain('max-age=31536000');
  }
});

test('depoimentos reais aparecem no site publicado, sem nenhum exemplo', async ({ page, baseURL }) => {
  // Simula o site publicado: o mesmo HTML servido com outro nome de host.
  await page.route('http://pafanny-teste.local/**', async r => {
    const res = await r.fetch({ url: r.request().url().replace('http://pafanny-teste.local', baseURL) });
    await r.fulfill({ response: res });
  });
  await page.goto('http://pafanny-teste.local/');
  await page.waitForSelector('.produto-card');
  await expect(page.locator('#depoimentos')).toBeVisible();
  await expect(page.locator('.fx-depoimento')).toHaveCount(3);
  await expect(page.locator('.fx-depoimento--exemplo')).toHaveCount(0);
  await expect(page.locator('#depoimentos')).not.toContainText(/EXEMPLO|\[Nome/);
});

test('sem os arquivos de efeitos e da intro, a página volta ao visual original (nada sobra)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route(/\/(css\/(efeitos|intro)\.css|js\/(efeitos|rolagem|secoes|intro)\.js)/, r => r.abort());
  await page.goto('/');
  await page.waitForSelector('.produto-card');
  const sobrando = await page.evaluate(() => [...document.querySelectorAll('[class*="fx-"]')]
    .filter(el => el.getClientRects().length && el.getBoundingClientRect().width > 0)
    .map(el => String(el.className.baseVal ?? el.className)));
  // O invólucro da foto do hero é um <div> neutro: sem o CSS de efeitos ele não muda nada.
  expect(sobrando.filter(c => !/^fx-hero-foto$/.test(c))).toEqual([]);
  const foto = await page.locator('#hero-img').boundingBox();
  const titulo = await page.locator('#hero-title').boundingBox();
  expect(foto.y, 'foto ao lado do título, como no original').toBeLessThan(titulo.y + titulo.height);
});
