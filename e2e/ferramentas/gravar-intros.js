// Grava um vídeo (.webm) e alguns quadros de cada intro, no celular e no desktop.
// Uso (na pasta e2e, com o site local no ar): node ferramentas/gravar-intros.js [pasta]
// Saída: screenshots/<pasta>/intro-<conceito>-<largura>.webm e ...-<ms>ms.png
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const URL_BASE = process.env.LOJA_URL || 'http://localhost:8080';
if (/pafanny\.com\.br|railway\.app/.test(URL_BASE)) throw new Error('Só no site local.');
const pasta = path.join(__dirname, '..', 'screenshots', process.argv[2] || 'intros');
fs.mkdirSync(pasta, { recursive: true });
const QUADROS = [250, 700, 1150, 1600, 1900, 2200, 2700];

(async () => {
  const navegador = await chromium.launch();
  for (const conceito of ['a', 'b', 'c']) {
    for (const [largura, altura] of [[375, 812], [1440, 900]]) {
      const contexto = await navegador.newContext({
        viewport: { width: largura, height: altura },
        recordVideo: { dir: pasta, size: { width: largura > 800 ? 960 : 375, height: largura > 800 ? 600 : 812 } }
      });
      const page = await contexto.newPage();
      const t0 = Date.now();
      await page.goto(`${URL_BASE}/?intro=${conceito}`, { waitUntil: 'domcontentloaded' });
      for (const ms of QUADROS) {
        const espera = ms - (Date.now() - t0);
        if (espera > 0) await page.waitForTimeout(espera);
        await page.screenshot({ path: path.join(pasta, `intro-${conceito}-${largura}-${ms}ms.png`) });
      }
      await page.waitForTimeout(1200);
      const video = page.video();
      await contexto.close();
      fs.renameSync(await video.path(), path.join(pasta, `intro-${conceito}-${largura}.webm`));
    }
  }
  await navegador.close();
  console.log('ok:', pasta);
})();
