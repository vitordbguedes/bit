/** The built site and the embedded window in a real browser. Run after `npm run build`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const DIST = join(import.meta.dirname, '..', 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const HOST = '<!doctype html><html lang="de"><meta charset="utf-8"><style>*{font-size:9px!important;color:red}</style><h1>Host</h1><button id="b">Bit</button><script src="/p/bit/embed.js"></script><script>b.onclick=()=>BitEmbed.open({lang:"en",origem:"portfolio"})</script></html>';
// Served from a folder, as on GitHub Pages: an absolute path in the build would break here.
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/host') return res.writeHead(200, { 'content-type': TYPES['.html'] }).end(HOST);
  try {
    const file = normalize(path.replace(/^\/p\/bit\//, '').replace(/^$/, 'index.html'));
    if (!path.startsWith('/p/bit/') || file.startsWith('..')) throw new Error(path);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(join(DIST, file)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;
const site = `${origin}/p/bit/`;
const browser = await chromium.launch();

async function check(name, options, run) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.location().url) && !/WebGL/.test(m.text()) && problems.push(m.text()));
  try {
    await run(page, context);
    assert.deepEqual(problems, []);
    console.log(`ok     ${name}`);
  } catch (e) {
    process.exitCode = 1;
    console.error(`FALHOU ${name}\n${e.message}`);
  }
  await context.close();
}
const ask = async (page, q) => {
  await page.locator('.ask input').fill(q);
  await page.locator('.ask input').press('Enter');
};
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

await check('o Bit abre a conversa com a fonte ao lado e o campo de pergunta na primeira tela', {}, async (page) => {
  await page.goto(site);
  await page.locator('.passage[data-active] mark').waitFor();
  assert.match(await page.locator('.said').innerText(), /Eu sou o Bit, assistente do Vitor/);
  const field = await page.locator('.ask').boundingBox();
  assert.ok(field.y + field.height <= 900, `campo termina em ${field.y + field.height}`);
  assert.ok((await page.locator('.thread path').getAttribute('d')).length > 10, 'linha entre frase e trecho');
});
await check('responde, marca a fonte e diz quando não sabe', {}, async (page) => {
  await page.goto(site);
  await page.locator('.said').first().waitFor();
  await page.waitForLoadState('networkidle');
  await ask(page, 'O que ele faz hoje?');
  await page.locator('.turn').nth(1).waitFor();
  assert.match(await page.locator('.turn').nth(1).innerText(), /20 projetos próprios/);
  assert.ok((await page.locator('.passage[data-kind="cited"]').count()) > 0);
  await ask(page, 'Qual a capital da França?');
  await page.locator('.turn').nth(2).waitFor();
  assert.equal(await page.locator('.passage[data-kind="cited"]').count(), 0);
});
await check('toda resposta traz perguntas para clicar e um case ou projeto para abrir', {}, async (page) => {
  await page.goto(site);
  await page.waitForLoadState('networkidle');
  await ask(page, 'sim');
  await page.locator('.turn').nth(1).waitFor();
  assert.equal(await page.locator('.passage[data-active] mark').count(), 1);
  for (let n = 2; n < 6; n++) {
    assert.equal(await page.locator('.asks button').count(), 3);
    assert.match(await page.locator('.asks .go').getAttribute('href'), /^https:\/\/vitordbguedes\.github\.io\/.+/);
    const question = await page.locator('.asks button').nth(1).innerText();
    await page.locator('.asks button').nth(1).click();
    await page.locator('.turn').nth(n).waitFor();
    assert.equal(await page.locator('.turn').nth(n).locator('h3').innerText(), question);
    assert.equal(await page.locator('.turn').nth(n).getAttribute('data-outcome'), 'answer', question);
  }
});
await check('o endereço #seu-texto abre a aba com o campo de colar', {}, async (page) => {
  await page.goto(`${site}#seu-texto`);
  await page.locator('#bit-paste').waitFor();
  await page.locator('.asks button').first().click();
  await page.locator('.turn').nth(1).waitFor();
  await page.goto(site);
  await page.locator('.said').first().waitFor();
  await page.evaluate(() => { location.hash = '#seu-texto'; });
  await page.locator('#bit-paste').waitFor();
});
for (const [name, width, height] of [['iPhone em pé', 390, 844], ['iPhone deitado', 844, 390], ['Android em pé', 360, 740], ['Android deitado', 740, 360], ['iPhone pequeno', 320, 568], ['tablet em pé', 820, 1180]]) {
  await check(`${name}: a conversa cabe na tela e a fonte está à mão`, { viewport: { width, height }, hasTouch: true, isMobile: true }, async (page) => {
    await page.goto(site);
    await page.waitForLoadState('networkidle');
    await page.locator('.asks button').nth(1).tap();
    await page.locator('.turn').nth(1).waitFor();
    await page.waitForTimeout(700);
    const box = (s) => page.locator(s).first().evaluate((e) => e.getBoundingClientRect().toJSON());
    const [log, field, paper] = [await box('.log'), await box('.ask'), await box('.paper')];
    assert.ok(log.top >= 0 && field.bottom <= height, `conversa de ${log.top} a ${field.bottom} em ${height}`);
    assert.ok((await wide(page)) <= 0, `sobra ${await wide(page)} px`);
    if (width > height) assert.ok(paper.left >= log.right - 30, 'deitado, a fonte fica ao lado');
    await page.locator('.turn').nth(1).locator('.claim').first().tap();
    await page.waitForTimeout(700);
    assert.ok((await box('.passage[data-active] mark')).top < height, 'o toque leva até a prova');
    await page.goto(`${site}#seu-texto`);
    await page.reload();
    await page.locator('#bit-paste').waitFor();
    const tab = await page.getByRole('button', { name: /Seu texto/ }).evaluate((e) => e.getBoundingClientRect().toJSON());
    assert.ok(tab.left >= 0 && tab.right <= width, 'a aba escolhida aparece inteira');
  });
}
await check('troca de base e lê um texto colado', {}, async (page) => {
  await page.goto(site);
  await page.getByRole('button', { name: /Casa Murici/ }).click();
  await page.locator('.paper .doc', { hasText: 'Central de ajuda' }).waitFor();
  await page.getByRole('button', { name: /Seu texto/ }).click();
  await page.locator('#bit-paste').fill('Biblioteca\n\nCada leitor pode levar até 5 livros por vez. O prazo de devolução é de 14 dias.');
  await page.getByRole('button', { name: 'Usar este texto' }).click();
  await page.waitForLoadState('networkidle');
  await ask(page, 'Qual o prazo de devolução?');
  await page.locator('.turn').first().waitFor();
  assert.match(await page.locator('.product').innerText(), /14 dias/);
});
await check('abre com o armazenamento do navegador bloqueado', {}, async (page) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await page.goto(site);
  await page.locator('.said').waitFor();
  await page.getByLabel('Idioma').selectOption('fr');
  await page.locator('h1', { hasText: 'Chaque' }).waitFor();
});
for (const [lang, word] of [['pt', 'Cada resposta'], ['en', 'Every answer'], ['es', 'Cada respuesta'], ['it', 'Ogni risposta'], ['fr', 'Chaque réponse']]) {
  for (const width of [1440, 360]) {
    await check(`${lang} em ${width} px, sem rolagem lateral`, { viewport: { width, height: 800 } }, async (page) => {
      await page.goto(`${site}?lang=${lang}`);
      await page.locator('h1', { hasText: word }).waitFor();
      await page.locator('.claim').first().waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.lang), lang);
      assert.ok((await wide(page)) <= 0, `sobra ${await wide(page)} px`);
      assert.doesNotMatch(await page.locator('body').innerText(), /\{\w+\}|undefined|NaN/);
    });
  }
}
await check('a cena acompanha a leitura', {}, async (page) => {
  await page.goto(site);
  await page.locator('.stage').scrollIntoViewIfNeeded();
  await page.locator('.stage[data-ready] canvas, .inside[data-plain]').first().waitFor({ timeout: 30000 });
});
await check('sem WebGL, as etapas continuam legíveis', {}, async (page) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(site);
  await page.locator('.inside h2').scrollIntoViewIfNeeded();
  await page.locator('.inside[data-plain] li').first().waitFor({ timeout: 30000 });
});
await check('janela embutida: não mexe na página, cabe na tela e fecha com Escape', {}, async (page) => {
  await page.goto(`${origin}/host`);
  await page.locator('#b').click();
  await page.locator('.claim').first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'de');
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  const box = await page.evaluate(() => {
    const d = document.querySelector('#bit-embed').shadowRoot.querySelector('dialog');
    return { over: d.scrollHeight - d.clientHeight, size: getComputedStyle(d.querySelector('.said')).fontSize };
  });
  assert.ok(box.over <= 0, `passa ${box.over} px da altura`);
  assert.notEqual(box.size, '9px');
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'b');
});

await browser.close();
server.close();
