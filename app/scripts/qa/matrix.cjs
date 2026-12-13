// Contrôle complet : tous les écrans et leurs états, sur 6 tailles d'écran. N'affiche que les défauts ; sort en erreur s'il en reste.
// Usage : `npm run qa` (toutes les tailles) ou `npm run qa -- 1` (une seule, par son rang).
const L = require('./lib.cjs'), Q = require('./checks.cjs');
const only = process.argv[2] ? +process.argv[2] : null;
(async () => { let total = 0, states = 0; const seen = new Map();
  for (const [w, h, name] of Q.SIZES.filter((s, i) => only == null || i === only)) {
    const note = async (page, where) => { states++; const d = await Q.check(page); for (const x of d) { total++; const k = where + ' → ' + x; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(w + '×' + h); } return d; };
    const tap = async (page, sel) => { const e = await page.$(sel); if (!e) return false; await e.click(); await page.waitForTimeout(700); return true; };
    const wrong = async (page, side) => { for (const [a, b] of side === 'w' ? [['a2', 'a3'], ['h2', 'h3']] : [['a7', 'a6'], ['h7', 'h6']]) { const bb = await (await page.$(`[data-sq="${a}"]`)).boundingBox(), cc = await (await page.$(`[data-sq="${b}"]`)).boundingBox(); const t = w < 800;
        for (const q of [bb, cc]) { if (t) await page.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); else await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(220); } await page.waitForTimeout(500);
        if (await page.evaluate(() => /Pas ce coup|Erreur classique|Joue /.test(document.querySelector('#coach').innerText))) return true; } return false; };
    // ---- rien d'appris : les leçons, coup par coup, sur les lignes aux textes les plus longs
    { const { browser, page, errs } = await L.open(w, h); await L.inject(page, { fresh: true });
      // une leçon, coup après coup : la bulle, l'échiquier et la zone des boutons ne bougent pas
      { await L.go(page, '#/seance?a=B12&v=0', 1200); const f0 = await Q.frame(page); let moved = '';
        for (let i = 0; i < 7 && !moved; i++) { if (!await Q.follow(page).catch(() => false)) break; await page.waitForTimeout(900); const f = await Q.frame(page); if (f !== f0) moved = f0 + ' → ' + f; }
        states++; if (moved) { total++; const k = 'leçon, coup après coup → l\'écran bouge : ' + moved; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(w + '×' + h); } }
      for (const [id, side] of [['D3b', 'w'], ['B1j', 'b'], ['B1i', 'b']]) { await L.go(page, '#/seance?l=' + id, 1300); let n = 0; while (n < 30) { await note(page, 'leçon ' + id); if (n === 3 && await tap(page, '#xtool')) { await note(page, 'leçon ' + id + ', explorateur ouvert'); await tap(page, '#xtool'); await note(page, 'leçon ' + id + ', explorateur refermé'); } if (!await Q.follow(page)) break; n++; }
        await note(page, 'leçon ' + id + ' fin'); if (await tap(page, '#bMem')) { await note(page, 'mémoire ' + id + ' départ'); if (await wrong(page, side)) await note(page, 'mémoire ' + id + ' 1 faute'); if (await tap(page, '#bHint')) await note(page, 'mémoire ' + id + ' indice');
          if (await tap(page, '#bShow')) await note(page, 'mémoire ' + id + ' réponse'); let k = 0; while (k < 30) { if (!await Q.follow(page)) { if (!await tap(page, '#bShow')) break; } await note(page, 'mémoire ' + id + ' suite'); k++; } await note(page, 'mémoire ' + id + ' bilan'); } }
      for (const id of ['D3b', 'B1j']) { await L.go(page, '#/l/' + id, 1000); for (let i = 0; i < 40; i++) { await note(page, 'voir la ligne ' + id); const nx = await page.$('#bFwd:not([disabled])'); if (!nx) break; await nx.click(); await page.waitForTimeout(160); } }
      if (errs.length) { total += errs.length; seen.set('erreurs JS (leçons) ' + errs[0], [w + '×' + h]); } await browser.close(); }
    // ---- avec ta progression : tous les écrans
    { const { browser, page, errs } = await L.open(w, h); await L.inject(page);
      const gid = await page.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('chess-drill'); q.onsuccess = () => r(q.result); }); const all = await new Promise(r => { const q = db.transaction('games').objectStore('games').getAll(); q.onsuccess = () => r(q.result); }); all.sort((a, b) => b.t - a.t); return all[2].id; });
      for (const r of ['#/', '#/rep', '#/o/B11', '#/o/B2', '#/o/C5', '#/o/C5?v=parties', '#/seance?rv=all', '#/seance?a=B12', '#/l/B12s2', '#/rep/chercher', '#/rep/chercher?m=e4,c5,Nf3,Nc6,d4,cxd4', '#/explorer', '#/wood', '#/progres', '#/parties', '#/partie/' + gid, '#/finales', '#/arena/B2', '#/reglages']) { await L.go(page, r, 1300); await note(page, r.replace(gid, '<partie>')); }
      // la liste des ouvertures : les deux camps, « Plus rares » replié puis ouvert, et chaque page d'ouverture qu'elle liste
      await L.go(page, '#/rep', 1200); for (const side of ['w', 'b']) { if (!await tap(page, '#rpSide [data-side="' + side + '"]')) continue; await note(page, 'ouvertures, ' + (side === 'w' ? 'Blancs' : 'Noirs'));
        if (await tap(page, '.rp-rare summary')) await note(page, 'ouvertures, ' + (side === 'w' ? 'Blancs' : 'Noirs') + ', plus rares'); }
      const pages = [...new Set(await page.$$eval('.rp a[href^="#/o/"]', e => e.map(a => a.getAttribute('href'))))];
      for (const r of pages) { await L.go(page, r, 700); await note(page, 'page ' + r); }
      // la page d'accueil, carte par carte
      await L.go(page, '#/', 1200); const cards = await page.$$eval('.fcard', e => e.length); for (let i = 0; i < cards; i++) { await page.evaluate(i => document.querySelectorAll('.fcard')[i].scrollIntoView(), i); await page.waitForTimeout(350); await note(page, 'accueil, carte ' + (i + 1)); }
      // les fautes : la question, l'indice, la solution, l'explication
      await L.go(page, '#/wood', 1200); if (await tap(page, '#bPrio')) { await page.waitForTimeout(900); await note(page, 'fautes, question'); if (await tap(page, '#bHint')) await note(page, 'fautes, indice'); if (await tap(page, '#bSol')) await note(page, 'fautes, solution'); for (let i = 0; i < 6 && await Q.follow(page); i++); await note(page, 'fautes, explication'); }
      // les finales : la première position proposée
      await L.go(page, '#/finales', 1200); const fl = await page.$('main a[href^="#/finale"], main a[href^="#/fin/"], main a.btn.pri'); if (fl) { await fl.click(); await page.waitForTimeout(1500); await note(page, 'finales, exercice'); }
      if (errs.length) { total += errs.length; seen.set('erreurs JS ' + errs[0], [w + '×' + h]); } await browser.close(); }
    console.error('  ' + w + '×' + h + ' fait'); }
  console.log(states + ' états contrôlés ; ' + seen.size + ' défauts distincts'); for (const [k, v] of seen) console.log('- ' + k + '   [' + [...new Set(v)].join(', ') + ']');
  process.exit(seen.size ? 1 : 0); })();   // un défaut : le contrôle échoue, on ne met pas en ligne
