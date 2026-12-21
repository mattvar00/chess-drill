// Ouvre l'app locale (http://localhost:8787, `npx wrangler dev --local --port 8787`) dans un vrai navigateur, à la taille d'un appareil.
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/npm-tools/node_modules/playwright')); }
const fs = require('fs'); const D = require('./data.cjs'); const BASE = process.env.QA_URL || 'http://localhost:8787/';
const CHROME = process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
exports.open = async (w = 390, h = 844) => { const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 800, isMobile: w < 800 });
  const page = await ctx.newPage(); const errs = []; page.touch = w < 800;
  page.on('pageerror', e => errs.push(String(e).slice(0, 200))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|api\.chess|lichess|tablebase/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.route(/api\.chess\.com|lichess|tablebase/, r => r.abort()); return { browser, page, errs }; };
exports.go = async (page, hash, ms = 1200) => { await page.goto(BASE + hash); await page.waitForTimeout(ms); };
/** Écrit les données dans le navigateur. `fresh` : rien d'appris, la leçon montre chaque coup. */
exports.inject = async (page, o = {}) => { const d = D.load(); if (o.fresh) { d.state.trunk = {}; d.state.br = {}; }
  // une journée de six parties avec leurs évaluations complètes, posée après la dernière partie exportée : l'accueil, le débrief et la revue ont de quoi s'afficher sans serveur
  { const J = JSON.parse(fs.readFileSync(__dirname + '/journee.json', 'utf8')), t0 = (Math.floor(Math.max(...d.games.map(g => g.t)) / 86400) + 1) * 86400 + 36000; d.games = [...d.games.filter(g => !J.some(j => j.id === g.id)), ...J.sort((a, b) => a.t - b.t).map((g, i) => ({ ...g, t: t0 + i * 1200 }))]; }
  await page.goto(BASE + '#/'); await page.waitForTimeout(1500);
  await page.evaluate(async d => { const db = await new Promise((res, rej) => { const r = indexedDB.open('chess-drill'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const t = db.transaction(['games', 'gfaults', 'kv'], 'readwrite'); for (const g of d.games) t.objectStore('games').put(g); for (const k in d.gfaults) t.objectStore('gfaults').put(d.gfaults[k], k); t.objectStore('kv').put(d.state, 'state');
    await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); }); db.close(); }, d);
  await page.goto(BASE + '#/rep'); await page.reload(); await page.waitForTimeout(1500); };
