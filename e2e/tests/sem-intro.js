// Fixture dos testes que verificam o site em si (não a intro de abertura):
// marca a intro como já vista na sessão antes de cada página carregar.
// Os testes da intro ficam em intro.spec.js e usam o @playwright/test direto.
const base = require('@playwright/test');

const test = base.test.extend({
  page: async ({ page }, usar) => {
    await page.addInitScript(() => {
      try { sessionStorage.setItem('pafanny-intro-vista', '1'); } catch (e) { /* about:blank */ }
    });
    await usar(page);
  }
});

module.exports = { ...base, test };
