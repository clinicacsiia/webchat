// FLUXOGRAMA: entrada (integracao-simulada.js do teste do web chat num Chromium, rede SIMULADA) -> validação (convênios e consultas da API vêm da função teste-opcoes-klingo, com cache de 30 s)
//   -> lógica (falha de rede: só "Outro convênio", sem lista inventada; consultas não são bloqueadas, o servidor decide) -> saída (PASS/FAIL)
// Versão 1.0 — 29/11/2026 / Mudança: Implementação inicial (a lista deixou de ser a foto fixa agenda-real.js). Nenhuma chamada de rede real.
import fs from 'node:fs';
import { chromium } from './mock-chat.mjs';
const JS = fs.readFileSync(new URL('../painel/testedowebchat/integracao-simulada.js', import.meta.url), 'utf8');
const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {}) });
let falhas = 0; const t = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) falhas++; };
async function rodar(modo) {
  const pg = await (await b.newContext()).newPage(); let chamadas = 0;
  await pg.route('https://nrvuynjwcgwpjdptkiay.supabase.co/**', (r) => {
    if (!r.request().url().includes('teste-opcoes-klingo')) return r.fulfill({ status: 200, body: '[]', contentType: 'application/json' });
    chamadas++;
    if (modo === 'falha') return r.abort();
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, convenios: ['AMIL', 'UNIMED SEGUROS SAÚDE S/A'], consultasNaApi: [1132] }) });
  });
  await pg.route('http://x.test/', (r) => r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }));
  await pg.goto('http://x.test/'); await pg.addScriptTag({ content: JS });
  const conv = await pg.evaluate(() => window.CSI_SIM.convenios());
  const cat = await pg.evaluate(() => window.CSI_SIM.catalogo());
  await pg.evaluate(() => window.CSI_SIM.convenios());
  return { conv, cat, chamadas };
}
const ok = await rodar('ok');
t('lista vem da função: Amil e Unimed Seguros + Outro', JSON.stringify(ok.conv.map((c) => c.nome)) === JSON.stringify(['Amil', 'Unimed Seguros Saúde S/A', 'Outro convênio']));
t('cache de 30 s: uma só chamada para 3 usos', ok.chamadas === 1);
const c1132 = ok.cat.find((p) => p.id === 'c-1132'), outra = ok.cat.find((p) => p.tipo === 'consulta' && p.id !== 'c-1132');
t('catálogo: 1132 está na API', c1132 && c1132.naApi === true);
t('catálogo: outra consulta fora da API = pré-marcação', outra && outra.naApi === false);
const f = await rodar('falha');
t('falha de rede: só "Outro convênio" (não inventa lista)', f.conv.length === 1 && f.conv[0].id === 'OUTRO');
t('falha de rede: consultas não são bloqueadas (servidor decide)', f.cat.filter((p) => p.tipo === 'consulta').every((p) => p.naApi === true));
await b.close(); console.log(falhas ? falhas + ' falha(s)' : 'tudo certo'); process.exit(falhas ? 1 : 0);
