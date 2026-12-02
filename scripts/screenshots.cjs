/**
 * Tira os prints do README com um save real.
 * Uso: npm run build && npm start (outro terminal) e depois
 *      node scripts/screenshots.cjs caminho/do/CmMgrC... [pasta-de-saida]
 * Precisa do pacote playwright (npx playwright ou instalado global). Em Windows usa o Edge instalado.
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const save = process.argv[2];
const out = process.argv[3] || 'docs/screenshots';
const URL = process.env.APP_URL || 'http://localhost:3000';
if (!save) throw new Error('Informe o caminho do save');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'pt-BR' });
  const p = await ctx.newPage();
  const shot = async (name, opts = {}) => { await p.waitForTimeout(opts.wait ?? 2500); await p.screenshot({ path: path.join(out, name + '.png'), fullPage: !!opts.full, clip: opts.clip }); console.log('ok', name); };
  const tab = async (label) => { await p.locator('#tabs button', { hasText: label }).click(); await p.mouse.move(0, 0); await p.evaluate(() => window.scrollTo(0, 0)); };

  await p.goto(URL);
  await p.setInputFiles('input[type=file]', save);
  await p.waitForSelector('#tabs', { timeout: 120000 });
  await p.waitForTimeout(12000); // nomes, fotos e escudos

  await shot('inicio', { full: true, wait: 500, clip: { x: 0, y: 0, width: 1440, height: 1900 } });

  // Gaveta "Ver tudo" do calendário
  const verTudo = p.getByText('Ver tudo', { exact: false }).first();
  if (await verTudo.count()) { await verTudo.click(); await shot('gaveta-ver-tudo'); await p.keyboard.press('Escape'); }

  await tab('Elenco'); await shot('elenco');
  // Página do jogador: primeiro jogador clicável do elenco
  await p.locator('main tbody tr').first().click().catch(() => {});
  await shot('jogador', { full: true, clip: { x: 0, y: 0, width: 1440, height: 1500 } });
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);

  await tab('Base'); await shot('base');
  await tab('Troféus'); await shot('trofeus');
  await tab('Scout'); await shot('scout');
  await tab('Auxiliar'); await shot('auxiliar');

  // Celular
  await p.setViewportSize({ width: 390, height: 844 });
  await tab('Início'); await shot('inicio-celular');
  await browser.close();
})();
