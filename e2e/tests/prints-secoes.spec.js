// Prints de comparação (antes/depois): hero, catálogo, Essência, Como comprar e rodapé,
// em 375px e 1440px. A intro é pulada (?intro=0) para fotografar o site em si.
// Uso: SHOTS=preview-depois npx playwright test prints-secoes --project=chromium
const { test } = require('@playwright/test');
const path = require('path');

const ROTULO = process.env.SHOTS || 'atual';
const destino = arquivo => path.join(__dirname, '..', 'screenshots', ROTULO, arquivo);

const TELAS = [
  ['hero', null, 0],
  ['catalogo', '#catalogo', 0],
  ['essencia', 'section[aria-labelledby="experiencia-title"]', 40],
  ['como-comprar', 'section[aria-labelledby="comprar-title"]', 40],
  ['rodape', '.footer', 360]
];

for (const [nome, largura, altura] of [['celular', 375, 812], ['desktop', 1440, 900]]) {
  test(`${nome} ${largura}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: largura, height: altura });
    await page.goto('/?intro=0');
    await page.waitForSelector('.produto-card');
    await page.waitForTimeout(2800);
    for (const [tela, seletor, margem] of TELAS) {
      if (seletor) {
        await page.evaluate(async ([sel, margem]) => {
          const alvo = document.querySelector(sel).getBoundingClientRect().top + scrollY - margem;
          for (let y = scrollY; y < alvo; y += innerHeight / 3) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
          scrollTo(0, alvo);
        }, [seletor, margem]);
        await page.waitForTimeout(1800);
      }
      await page.screenshot({ path: destino(`${largura}-${tela}.png`) });
    }
  });
}
