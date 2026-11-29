// FLUXOGRAMA: entrada (etapa "Foto da carteirinha" do teste, painel/testedowebchat, num Chromium de celular, integração simulada)
//   -> validação (dois botões: "Tirar foto agora" abre a CÂMERA direto (capture=environment) e "Escolher da galeria" não força a câmera)
//   -> lógica (foto vinda de qualquer um dos dois vira a carteirinha anexada e a tela mostra "Tirar outra foto" / "Escolher outra da galeria")
//   -> saída (casos PASS/FAIL)
// Versão 1.0 — 29/11/2026 / Mudança: Implementação inicial (o celular do dono abria só a galeria com um botão só).
// Dados: tudo inventado. A imagem de teste é um PNG de 1 pixel gerado aqui.
import http from 'node:http';
import fs from 'node:fs';
import { chromium } from './mock-chat.mjs';
import { REPO } from './banco-producao.mjs';

const fonte = fs.readFileSync(new URL('./marcacao-tela.navegador.mjs', import.meta.url), 'utf8');
const MOCK = fonte.slice(fonte.indexOf('const MOCK = `') + 'const MOCK = `'.length, fonte.indexOf('`;', fonte.indexOf('const MOCK = `')));
const dir = 'painel/testedowebchat/';
const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/${dir}marcacao.css"></head><body style="margin:0"><script>${MOCK}</script><script src="/${dir}marcacao.js"></script></body></html>`;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/__pagina') { r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(PAGINA); return; }
  const f = REPO + u; if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {});
const ok = [], falhas = [];
const t = (n, c) => { (c ? ok : falhas).push(n); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const ident = { tipo: 'proprio', nome: 'Resp Teste', telefone: '71999990000', email: 'a@b.c' };
const estado = { ident, passo: 'cart', hist: ['pagto'], tipo: 'consulta', procId: 'c-1132', procNome: 'Consulta com pediatra', procTipo: 'consulta', procAtivo: true, medico: '', medicoNome: '', preco: null, preparo: '', pagto: 'convenio', convId: 'GEAP', convNome: 'Geap', plano: 'Plano GEAP', planoId: '1', cart: { anexada: false, semAgora: false, foto: '' }, slot: null, semHorario: '', pre: { aceita: '', periodo: '', dias: [], ciencia: null }, regras: false, retorno: false, remarcando: '' };

for (const via of ['marcFoto', 'marcFotoGaleria']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'pt-BR' }), pg = await ctx.newPage(); const erros = [];
  pg.on('pageerror', (e) => erros.push(String(e)));
  await pg.addInitScript((e) => localStorage.setItem('teste_marc_estado_v1', JSON.stringify(e)), estado);
  await pg.goto(`${base}/__pagina`); await pg.evaluate((i) => window.CSI_MARCACAO.abrir(i), ident); await pg.waitForTimeout(400);
  if (via === 'marcFoto') {
    t('dois botões: câmera e galeria', await pg.locator('#marcFotoCamera').count() === 1 && await pg.locator('#marcFotoGal').count() === 1);
    t('texto do botão da câmera', (await pg.locator('#marcFotoCamera').innerText()).includes('Tirar foto agora'));
    t('texto do botão da galeria', (await pg.locator('#marcFotoGal').innerText()).includes('Escolher da galeria'));
    t('entrada da câmera tem capture=environment', await pg.locator('#marcFoto').getAttribute('capture') === 'environment');
    t('entrada da galeria NÃO tem capture (abre galeria/arquivos)', await pg.locator('#marcFotoGaleria').getAttribute('capture') === null);
    t('"Não tenho agora" continua', await pg.locator('text=Não tenho agora').count() === 1);
  }
  await pg.locator('#' + via).setInputFiles({ name: 'cart.png', mimeType: 'image/png', buffer: PNG }); await pg.waitForTimeout(500);
  t(`[${via}] a foto fica guardada como carteirinha anexada`, await pg.evaluate(() => { const e = JSON.parse(localStorage.getItem('teste_marc_estado_v1')); return !!(e.cart && e.cart.anexada && /^data:image\/jpeg/.test(e.cart.foto)); }));
  t(`[${via}] a tela mostra a prévia da foto`, await pg.locator('.marc-foto').count() === 1);
  t(`[${via}] os botões viram "outra" e continuam dois`, (await pg.locator('#marcFotoCamera').innerText()).includes('Tirar outra foto') && (await pg.locator('#marcFotoGal').innerText()).includes('Escolher outra da galeria'));
  t(`[${via}] sem erro de script`, erros.length === 0); if (erros.length) console.log(erros);
  await ctx.close();
}
await browser.close(); srv.close();
console.log(`\n${ok.length} de ${ok.length + falhas.length} passaram`); process.exit(falhas.length ? 1 : 0);
