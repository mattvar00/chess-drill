// Contrôle complet : tous les écrans et leurs états, sur 6 tailles d'écran. N'affiche que les défauts ; sort en erreur s'il en reste.
// Usage : `npm run qa` (toutes les tailles) ou `npm run qa -- 1` (une seule, par son rang).
const L = require('./lib.cjs'), Q = require('./checks.cjs'), { Chess } = require('chess.js'), REP = require('../../src/data/repertoire.json');
// la réponse de chaque position des lignes jouées ici : sa carte → ton coup
const ANS = {}; { const T = require('../../src/data/trunk.json'), L0 = new Map(T.lines.map(l => [l.id, l])); for (const c of T.cards) ANS[c.id] = c.uci; for (const b of REP.blocs) for (const s of b.systemes) for (const x of s.branches) (L0.get(x.id)?.ids ?? []).forEach((id, i) => { ANS[id] ??= x.moves[i * 2 + (b.side === 'w' ? 0 : 1)]?.uci; }); }
const only = process.argv[2] ? +process.argv[2] : null;
(async () => { let total = 0, states = 0; const seen = new Map(), T0 = Date.now();   // QA_TRACE=1 : chaque état est annoncé avec l'heure, pour voir où un contrôle s'attarde
  for (const [w, h, name] of Q.SIZES.filter((s, i) => only == null || i === only)) {
    const flag = k => { total++; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(w + '×' + h); };
    const note = async (page, where) => { states++; if (process.env.QA_TRACE) console.error('    ' + Math.round((Date.now() - T0) / 1000) + ' s  ' + where); const d = await Q.check(page); for (const x of d) flag(where + ' → ' + x); return d; };
    const tap = async (page, sel, ms = 700) => { const e = await page.$(sel); if (!e) return false; await e.click(); await page.waitForTimeout(ms); return true; };
    /** Joue un coup en touchant ses deux cases. */
    const play = async (page, a, b) => { for (const s of [a, b]) { const q = await (await page.$(`[data-sq="${s}"]`)).boundingBox(); if (w < 800) await page.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); else await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(220); } };
    const wrong = async (page, side) => { for (const [a, b] of side === 'w' ? [['a2', 'a3'], ['h2', 'h3']] : [['a7', 'a6'], ['h7', 'h6']]) { await play(page, a, b); await page.waitForTimeout(500);
        if (await page.evaluate(() => /Pas ce coup|Erreur classique|Joue /.test(document.querySelector('#coach').innerText))) return true; } return false; };
    /** Attend qu'une condition soit vraie dans la page ; faux si elle n'arrive pas à temps. */
    const until = (page, fn, ms = 20000, arg) => page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
    /** Pendant un exercice, la bulle, l'échiquier et la zone des boutons ne bougent pas d'un état à l'autre. */
    const still = (where, f0, f) => { states++; if (f !== f0) flag(where + ' → l\'écran bouge : ' + f0 + ' → ' + f); };
    const ARROW = '#board[data-demo]';
    /** Avance d'un coup dans une ligne : celui que la flèche montre, sinon le bon coup d'une position déjà sue. */
    const step = async page => { if (await Q.follow(page)) return true; if (await page.$('#bPlan')) { await page.click('#bPlan'); await page.waitForTimeout(1300); return true; } if (!await page.$('#bHint')) return false; const u = ANS[await page.$eval('.tsess', e => e.dataset.card)]; if (!u) return false; await play(page, u.slice(0, 2), u.slice(2, 4)); await page.waitForTimeout(650); return true; };
    const coachText = page => page.evaluate(() => document.querySelector('#coach')?.innerText || '');
    // ---- rien d'appris : les leçons, coup par coup, sur les lignes aux textes les plus longs
    { const { browser, page, errs } = await L.open(w, h); await L.inject(page, { fresh: true });
      // une leçon, coup après coup : la bulle, l'échiquier et la zone des boutons ne bougent pas
      { await L.go(page, '#/seance?a=B12&v=0', 1200); const f0 = await Q.frame(page); let f = f0;
        for (let i = 0; i < 7 && f === f0; i++) { if (!await Q.follow(page).catch(() => false)) break; await page.waitForTimeout(900); f = await Q.frame(page); }
        still('leçon, coup après coup', f0, f); }
      for (const [id, side] of [['D3b', 'w'], ['B1j', 'b'], ['B1i', 'b'], ['C5n14', 'w'], ['C5n6', 'w'], ['C1g32', 'w'], ['C1g70', 'w'], ['C1g64', 'w']]) { await L.go(page, '#/seance?l=' + id, 1300); let n = 0; while (n < 30) { await note(page, 'leçon ' + id); if (n === 3 && await tap(page, '#xtool')) { await note(page, 'leçon ' + id + ', explorateur ouvert'); await tap(page, '#xtool'); await note(page, 'leçon ' + id + ', explorateur refermé'); } if (!await step(page)) break; n++; }
        await note(page, 'leçon ' + id + ' fin'); if (await tap(page, '#bMem')) { await note(page, 'mémoire ' + id + ' départ'); if (await wrong(page, side)) await note(page, 'mémoire ' + id + ' 1 faute'); if (await tap(page, '#bHint')) await note(page, 'mémoire ' + id + ' indice');
          if (await tap(page, '#bShow')) await note(page, 'mémoire ' + id + ' réponse'); let k = 0; while (k < 30) { if (!await step(page)) { if (!await tap(page, '#bShow')) break; } await note(page, 'mémoire ' + id + ' suite'); k++; } await note(page, 'mémoire ' + id + ' bilan'); } }
      for (const id of ['D3b', 'B1j']) { await L.go(page, '#/l/' + id, 1000); for (let i = 0; i < 40; i++) { await note(page, 'voir la ligne ' + id); const nx = await page.$('#bFwd:not([disabled])'); if (!nx) break; await nx.click(); await page.waitForTimeout(160); } }
      if (errs.length) { total += errs.length; seen.set('erreurs JS (leçons) ' + errs[0], [w + '×' + h]); } await browser.close(); }
    // ---- avec ta progression : tous les écrans
    { const { browser, page, errs } = await L.open(w, h); await L.inject(page);
      const gid = await page.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('chess-drill'); q.onsuccess = () => r(q.result); }); const all = await new Promise(r => { const q = db.transaction('games').objectStore('games').getAll(); q.onsuccess = () => r(q.result); }); all.sort((a, b) => b.t - a.t); return all[2].id; });
      for (const r of ['#/', '#/entrainement', '#/lecons', '#/nemesis', '#/rep', '#/o/B11', '#/o/B2', '#/o/C5', '#/o/C5?v=parties', '#/o/C5?v=lignes', '#/o/C1', '#/o/C1?v=lignes', '#/o/B2?v=lignes', '#/accrocs?o=B2', '#/seance?rv=all', '#/seance?a=B12', '#/l/B12s2', '#/rep/chercher', '#/rep/chercher?m=e4,c5,Nf3,Nc6,d4,cxd4', '#/explorer', '#/progres', '#/face', '#/comprendre/Londres%7C1', '#/parties', '#/partie/' + gid, '#/finales', '#/finales?v=jouees', '#/reglages']) { await L.go(page, r, 1300); await note(page, r.replace(gid, '<partie>')); }
      // la liste des ouvertures : les deux camps, « Plus rares » replié puis ouvert, et chaque page d'ouverture qu'elle liste
      await L.go(page, '#/rep', 1200); for (const side of ['w', 'b']) { if (!await tap(page, '#rpSide [data-side="' + side + '"]')) continue; await note(page, 'ouvertures, ' + (side === 'w' ? 'Blancs' : 'Noirs'));
        if (await tap(page, '.rp-rare summary')) await note(page, 'ouvertures, ' + (side === 'w' ? 'Blancs' : 'Noirs') + ', plus rares'); }
      const pages = [...new Set(await page.$$eval('.rp a[href^="#/o/"]', e => e.map(a => a.getAttribute('href'))))];
      for (const r of pages) { await L.go(page, r, 700); await note(page, 'page ' + r); }
      // le film s'arrête et devient jouable : un mauvais coup, puis le bon, et le film se referme dessus
      { await L.go(page, '#/reglages', 200); await L.go(page, '#/film/9000017', 1000); if (!await until(page, () => !!document.querySelector('.fl-play .sq'), 20000)) flag('film → la question n\'arrive pas'); else { await page.waitForTimeout(300); await note(page, 'film, question');
        await play(page, 'g1', 'f1'); await page.waitForTimeout(400); await note(page, 'film, mauvais essai'); if (!/Pas|encore/.test(await page.$eval('#cue', e => e.innerText))) flag('film → un mauvais coup n\'est pas dit'); await play(page, 'g1', 'h2'); await page.waitForTimeout(500); await note(page, 'film, trouvé'); if (!/Trouvé/.test(await page.$eval('#cue', e => e.innerText))) flag('film → le bon coup n\'est pas reconnu');
        await L.go(page, '#/', 1500); await note(page, 'accueil, question trouvée'); } }
      // revenir au bon endroit : la croix ne laisse pas la séance derrière elle, la partie ramène à la réponse, le débrief à sa carte, la page à sa hauteur
      { const at = () => page.evaluate(() => location.hash), back = async () => { await page.goBack().catch(() => 0); await page.waitForTimeout(900); };
        await L.go(page, '#/reglages', 200); await L.go(page, '#/', 900); await page.evaluate(() => scrollTo(0, 9999)); await page.waitForTimeout(200); await tap(page, '.dcard .btn, .today .btn', 900); const y0 = await page.evaluate(() => scrollY); if (y0) flag('retour → une page neuve ne commence pas en haut'); await tap(page, '#back', 900); const y = await page.evaluate(() => scrollY); if (!y && await page.evaluate(() => document.documentElement.scrollHeight - innerHeight > 300)) flag('retour → la page a perdu sa hauteur'); await back(); if (await at() !== '#/reglages') flag('retour → la séance quittée revient : ' + await at());
        await L.go(page, '#/', 900); await tap(page, '.dcard .btn, .today .btn', 900); await tap(page, '#bSol', 500); const said = await page.$eval('#coach .lead', e => e.textContent).catch(() => ''); if (await tap(page, '.togame', 1200)) { await back(); if (!await page.$('#bNext') || await page.$eval('#coach .lead', e => e.textContent) !== said) flag('retour → la partie ne ramène pas à la réponse'); } else flag('séance → pas de lien vers la partie');
        await L.go(page, '#/debrief', 900); if (await page.$eval('#feed', e => e.scrollHeight > e.clientHeight * 2)) { await page.evaluate(() => document.querySelector('#feed').children[2].scrollIntoView()); await page.waitForTimeout(700); const k = await at(); await page.evaluate(() => document.querySelector('#feed').children[2].querySelector('.actions a').click()); await page.waitForTimeout(1000); await tap(page, '#back', 1000); if (await at() !== k || await page.$eval('#feed', e => Math.round(e.scrollTop / e.clientHeight)) !== 2) flag('retour → le débrief a perdu sa carte'); } }
      // la carte joueur : chaque axe du radar, puis l'exercice qu'il ouvre
      { await L.go(page, '#/progres', 900); if (!await tap(page, '.ct [href="#/face?a=conclure"]', 900)) flag('Progrès → pas de ligne « Conclure »'); for (const a of ['ouverture', 'milieu', 'finale', 'conclure', 'defendre', 'punir']) { if (!await tap(page, `[data-ax=${a}]`)) { flag('carte joueur → axe absent : ' + a); continue; } await note(page, 'carte joueur, ' + a); }
        await tap(page, '[data-ax=conclure]'); if (await tap(page, '.vs-d .btn', 1200)) await note(page, 'carte joueur → finir une partie'); else flag('carte joueur → pas de bouton'); }
      // la page d'accueil, carte par carte
      await L.go(page, '#/', 1200); const cards = await page.$$eval('.fcard', e => e.length); for (let i = 0; i < cards; i++) { await page.evaluate(i => document.querySelectorAll('.fcard')[i].scrollIntoView(), i); await page.waitForTimeout(350); await note(page, 'accueil, carte ' + (i + 1)); }
      // la séance de cinq positions, la même partout : au choix de l'app, sur une ouverture, sur chaque axe du radar. L'écran ne bouge pas, puis le bilan
      for (const [name, url, n] of [['séance', '#/jouer', 5], ['séance, une ouverture', '#/jouer?o=B2&r=%23%2Fo%2FB2', 2], ...['ouverture', 'milieu', 'finale', 'conclure', 'defendre', 'punir'].map(a => ['séance, ' + a, '#/jouer?a=' + a + '&r=%23%2Fface%3Fa%3D' + a, 2])]) {
        await L.go(page, url, 1500); await note(page, name + ', question'); const f0 = await Q.frame(page), hs = await page.$$eval('.stm', e => e.map(x => x.className).join()), side = /stm w/.test(hs) ? 'w' : 'b'; if (!hs) { flag(name + ' → pas de question'); continue; }
        for (const [a, b] of side === 'w' ? [['a2', 'a3'], ['h2', 'h3'], ['g2', 'g3'], ['h3', 'h4']] : [['a7', 'a6'], ['h7', 'h6'], ['g7', 'g6'], ['a6', 'a5']]) { if (await page.$('#bNext')) break; await play(page, a, b); if (await page.$('#coach .bad')) break; } await page.waitForTimeout(400); await note(page, name + ', essai'); if (await tap(page, '#bHint')) await note(page, name + ', indice'); still(name + ', en cherchant', f0, await Q.frame(page));
        for (let i = 0; i < n && !await page.$('.endcard'); i++) { await tap(page, '#bSol', 700); await note(page, name + ', explication'); if (!i && await tap(page, '#bShow', 2600)) { await note(page, name + ', montre-moi'); await tap(page, '#bShow', 200); } if (!await tap(page, '#bNext', 900)) { flag(name + ' → pas de suite'); break; } if (i < n - 1) await note(page, name + ', question suivante'); }
        if (n === 5) { if (await page.$('.endcard')) await note(page, name + ', bilan'); else flag(name + ' → le bilan n\'arrive pas'); } }
      // la ligne qu'une de tes parties a jouée autrement que le cours (carte de l'accueil « vu dans tes parties »)
      await L.go(page, '#/seance?rv=slips&r=%23%2F', 1500); await note(page, 'révision, erreurs vues en partie');
      // l'accueil sur une journée plus ancienne, puis le débrief : une carte par partie
      { await L.go(page, '#/?j=1', 1200); if (!await page.$('.dy .cvt, .dy .kings')) flag('accueil → la journée manque'); await note(page, 'accueil, journée précédente'); await L.go(page, '#/debrief', 1500); await note(page, 'débrief, première partie');
        const n = await page.$$eval('.dbf .fcard', l => l.length); for (let i = 1; i < Math.min(n, 9); i++) { await page.evaluate(i => document.querySelector('#feed').children[i].scrollIntoView({ block: 'start', behavior: 'instant' }), i); await page.waitForTimeout(150); await note(page, 'débrief, une partie');
          const over = await page.evaluate(i => { const c = document.querySelector('#feed').children[i]; return c.scrollHeight - c.clientHeight; }, i); if (over > 1) flag('débrief, une partie → la carte déborde de ' + over + ' px'); } }
      // la revue d'une partie, coup par coup, puis « Le bon coup » : bon ou mauvais essai, solution
      // l'analyse d'une partie : elle tient dans l'écran, un moment mène au coup, l'onglet ramène, les erreurs s'enchaînent
      { await L.go(page, '#/partie/9000017', 1300); await note(page, 'analyse d\'une partie'); await page.click('.an-k button:nth-child(3)'); await page.waitForTimeout(500); if (!/i=\d+/.test(page.url()) || await page.$eval('#cbc', e => e.hidden)) flag('analyse → un moment ne mène pas au coup');
        await page.click('[data-tab="a"]'); await page.waitForTimeout(200); if (await page.$eval('#anl', e => e.hidden)) flag('analyse → l\'onglet ne revient pas'); await page.click('.an-go .btn'); await page.waitForTimeout(1000); await note(page, 'analyse, rejouer ses erreurs');
        if (!/1 sur/.test(await page.$eval('#hright', e => e.textContent + (e.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '')))) flag('analyse → les erreurs ne s\'enchaînent pas'); }
      { await L.go(page, '#/partie/9000017?i=0', 1300); await note(page, 'revue, le bilan'); const n = await page.$$eval('.mc', l => l.length); if (n < 10) flag('revue → la partie ne s\'affiche pas');
        for (let i = 1; i < n; i++) { await page.evaluate(i => document.querySelector(`.mc[data-i="${i}"]`).click(), i); await page.waitForTimeout(40); await note(page, 'revue, un coup'); }
        await L.go(page, '#/jouer?f=9000017:38&r=%23%2Fprogres', 1300); await note(page, 'le bon coup, question'); await play(page, 'g1', 'f1'); await page.waitForTimeout(900); await note(page, 'le bon coup, mauvais essai');
        const sol = await page.$$('main button'); for (const b of sol) if (/Solution/.test(await b.innerText())) { await b.click(); break; } await page.waitForTimeout(1200); await note(page, 'le bon coup, solution'); }
      // les finales : la première position proposée
      await L.go(page, '#/finales', 1200); const fl = await page.$('main a[href^="#/finale"], main a[href^="#/fin/"], main a.btn.pri'); if (fl) { await fl.click(); await page.waitForTimeout(1500); await note(page, 'finales, exercice'); }
      // ---- les exercices joués jusqu'au bout : rien ne bouge pendant qu'on joue, et à la fin le bilan et ses boutons sont à l'écran
      // une partie d'Arena arrêtée après un coup, puis son bilan
      // le bot : la carte, le départ, une erreur montrée, puis reprise
      { await L.go(page, '#/entrainement', 900); if (await page.$$eval('.mdc', e => e.length) !== 4) flag('entraînement → il manque un mode'); if (await page.$$eval('.mdc .btn', e => e.length) !== 1) flag('entraînement → il faut un seul mode conseillé'); await L.go(page, '#/nemesis', 900); if (!await page.$('.bot .btn')) flag('némésis → la carte manque'); await tap(page, '.bot .btn', 2600); await note(page, 'le bot, départ'); if (!await page.$('.board')) flag('le bot → pas d\'échiquier');  await L.go(page, '#/nemesis', 1000); await note(page, 'ce qu\'il sait de moi'); if (!await page.$('.nem-t .rowi')) flag('némésis → aucun piège'); }
      { await L.go(page, '#/arena/C3', 1300); await note(page, 'Arena, départ'); const f0 = await Q.frame(page); await play(page, 'd2', 'd4');
        if (!await until(page, () => /Il joue/.test(document.querySelector('#coach')?.innerText || ''), 30000)) flag('Arena → l\'adversaire ne répond pas');
        await note(page, 'Arena, en partie'); still('Arena, coup après coup', f0, await Q.frame(page));
        await tap(page, '#aStop', 200); if (!await until(page, () => !!document.querySelector('#aAgain'), 60000)) flag('Arena → le bilan n\'arrive pas'); await page.waitForTimeout(400); await note(page, 'Arena, bilan'); }
      // le film d'une partie : au départ, sur le moment, à la fin (les boutons sont là)
      for (const id of ['9000017', '9000006']) { await L.go(page, '#/film/' + id, 1000); const T = await page.evaluate(() => { const f = document.querySelector('#film')?.film; return f ? [300, f.hit + 400, f.end] : null; }); if (!T) { flag('film → il ne démarre pas'); continue; }
        for (const [k, t] of T.entries()) { await page.evaluate(t => document.querySelector('#film').film.draw(t), t); await page.waitForTimeout(400); await note(page, 'film, ' + ['départ', 'moment', 'fin'][k]); } if (!await page.$('#acts .btn')) flag('film → la fin n\'a pas de bouton'); }
      // le fil : chaque idée dépliée, puis ses positions à reconnaître (un coup tentant, la réponse, le bilan)
      for (const O of ['C5', 'C1']) { const fil = REP.blocs.flatMap(b => b.systemes).find(s => s.id === O).fil;
        await L.go(page, '#/o/' + O + '?v=lignes', 1200); for (let i = 0; i < fil.length; i++) { await page.evaluate(i => document.querySelectorAll('details.fil').forEach((d, k) => { d.open = k === i; }), i); await page.waitForTimeout(250); await note(page, 'fil ' + O + ', idée ' + (i + 1)); }
        for (let v = 0; v < fil.length; v++) { await L.go(page, '#/reglages', 150); await L.go(page, '#/seance?e=' + O + '&v=' + v + '&r=%23%2Frep', 1200);
          for (let j = 0; j < fil[v].essais.length; j++) { if (!await until(page, () => !!document.querySelector('#bHint'), 6000)) { flag('reconnaître ' + O + ' ' + (v + 1) + ' → la question n\'arrive pas'); break; } await note(page, 'reconnaître ' + O + ' ' + (v + 1) + ', question');
            const bad = Object.keys(fil[v].essais[j].non || {})[0]; if (bad) { const c = new Chess(); for (const m of fil[v].essais[j].m.split(' ')) c.move(m); const m = c.move(bad); await play(page, m.from, m.to); await page.waitForTimeout(600); await note(page, 'reconnaître ' + O + ' ' + (v + 1) + ', coup tentant'); } else await wrong(page, 'w');
            await tap(page, '#bShow'); await Q.follow(page); await page.waitForTimeout(500); await note(page, 'reconnaître ' + O + ' ' + (v + 1) + ', réponse'); await tap(page, '#bIf', 300); }
          await page.waitForTimeout(300); await note(page, 'reconnaître ' + O + ' ' + (v + 1) + ', bilan'); if (!await page.$('#actions a.pri')) flag('reconnaître ' + O + ' ' + (v + 1) + ' → pas de suite'); } }
      // une ligne de mémoire, sans faute : les écarts qu'on te joue (une faute, la réponse, puis le bon coup), le bout de la ligne, et la suite contre ton niveau
      for (const [id, side] of [['C5a1', 'w'], ['B6r4', 'b']]) { await L.go(page, '#/reglages', 200); await L.go(page, '#/seance?l=' + id + '&r=%23%2Frep', 1300); while (await step(page)) await page.waitForTimeout(100); await tap(page, '#bMem');
        const br = REP.blocs.flatMap(b => b.systemes.flatMap(s => s.branches)).find(b => b.id === id); for (let k = side === 'w' ? 0 : 1; k < br.moves.length; k += 2) { await until(page, () => !!document.querySelector('#bHint'), 5000); await play(page, br.moves[k].uci.slice(0, 2), br.moves[k].uci.slice(2, 4)); await page.waitForTimeout(500); }
        await note(page, 'ligne sue ' + id); if (!await page.$('#bSkip')) { flag('ligne sue ' + id + ' → pas d\'écart proposé'); continue; }
        for (let j = 0; j < 3 && await tap(page, '#bIf', 300); j++) { if (await page.$('#actions a')) break; if (!await until(page, () => !!document.querySelector('#bHint') || !!document.querySelector('#actions a'), 5000)) flag('écart ' + id + ' → la question n\'arrive pas'); if (await page.$('#actions a')) break;
          await note(page, 'écart ' + id + ', question'); await wrong(page, side); await note(page, 'écart ' + id + ', une faute'); await tap(page, '#bShow'); await note(page, 'écart ' + id + ', réponse'); await Q.follow(page); for (let q = 0; q < 14 && !await page.$('#bIf, #actions a'); q++) { await page.waitForTimeout(500); if (await step(page)) await note(page, 'écart ' + id + ', la suite'); } await note(page, 'écart ' + id + ', fini'); }
        await page.waitForTimeout(500); await note(page, 'bout de la ligne ' + id); if (!await tap(page, '#actions a', 400)) { flag('bout de la ligne ' + id + ' → pas de suite'); continue; }
        await note(page, 'la suite ' + id + ', départ'); if (!await until(page, () => /Il joue/.test(document.querySelector('#coach')?.innerText || ''), 30000)) flag('la suite ' + id + ' → l\'adversaire ne répond pas'); await page.waitForTimeout(400); await note(page, 'la suite ' + id + ', en partie');
        const c = new Chess(); for (const m of br.moves) c.move(m.san); c.move(await page.evaluate(() => /Il joue (\S+?)\.(\s|$)/.exec(document.querySelector('#coach').innerText)[1])); const m = c.moves({ verbose: true }).find(m => !m.promotion); await play(page, m.from, m.to);
        await page.waitForTimeout(300); await until(page, () => /Il joue/.test(document.querySelector('#coach')?.innerText || ''), 30000); await tap(page, '#aStop', 200); if (!await until(page, () => !!document.querySelector('#aAgain'), 60000)) flag('la suite ' + id + ' → le bilan n\'arrive pas'); await page.waitForTimeout(400); await note(page, 'la suite ' + id + ', bilan'); }
      // la même ouverture que dans une vraie partie : l'adversaire en rejoue les coups, et la partie s'arrête d'elle-même au 12e coup avec un verdict
      { const sans = 'e4 c5 h3 Nc6 Nf3 e5 Bc4 Nf6 Ng5 d5 exd5 Nxd5'.split(' '), c = new Chess(); await L.go(page, '#/arena/B2?g=9000009', 1500); await note(page, 'refaire son ouverture, départ');
        for (let i = 0; i < 12; i++) { const m = c.move(sans[i]); if (i % 2) await play(page, m.from, m.to); else if (!await until(page, s => (document.querySelector('#coach')?.innerText || '').includes('Il joue ' + s + '.'), 15000, sans[i])) { flag('refaire son ouverture → il ne rejoue pas ' + sans[i]); break; } }
        await note(page, 'refaire son ouverture, en partie'); }
      // une position à convertir, jouée jusqu'au bout en suivant l'indice
      { await L.go(page, '#/conclure?g=9000013', 1500); await note(page, 'convertir, départ'); const f0 = await Q.frame(page);
        for (let k = 0; k < 40 && !(await page.$('#cAgain')); k++) { if (!(await page.$(ARROW))) await tap(page, '#cHint', 150);
          if (!await until(page, sel => !!document.querySelector(sel + ', #cAgain'), 30000, ARROW) || await page.$('#cAgain')) break;
          const c0 = await coachText(page); if (!await Q.follow(page)) break; await until(page, c0 => (document.querySelector('#coach')?.innerText || '') !== c0 || !!document.querySelector('#cAgain'), 30000, c0); await page.waitForTimeout(300);
          if (k === 1) { await note(page, 'convertir, en cours'); still('convertir, coup après coup', f0, await Q.frame(page)); } }
        if (await page.$('#cAgain')) { await page.waitForTimeout(500); await note(page, 'convertir, fin'); still('convertir, à la fin', f0, await Q.frame(page)); } else flag('convertir → la fin n\'arrive pas'); }
      // le cours d'une finale, écran après écran
      { await L.go(page, '#/finales/lucena', 1300); const f0 = await Q.frame(page); for (let i = 0; i < 12; i++) { await note(page, 'cours de finale'); still('cours de finale, écran après écran', f0, await Q.frame(page)); if (!await tap(page, '#cNext', 400)) break; } }
      // un exercice de finale jusqu'à la dame. La table de finales n'est pas joignable ici : une table d'essai la remplace, pour qui tout coup du joueur gagne.
      { let me = null, dtz = 300; const TB = /tablebase\.lichess\.ovh/;
        await page.route(TB, r => { const g = new Chess(new URL(r.request().url()).searchParams.get('fen')); me ??= g.turn(); const mine = g.turn() === me; dtz--;
          r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ category: mine ? 'win' : 'loss', dtz, checkmate: g.isCheckmate(), stalemate: g.isStalemate(), insufficient_material: g.isInsufficientMaterial(),
            moves: g.moves({ verbose: true }).map(m => ({ uci: m.from + m.to + (m.promotion || ''), san: m.san, category: mine ? 'loss' : 'win', dtz: dtz - 1 })) }) }); });
        await L.go(page, '#/finales/carre/1', 1500); await note(page, 'finale, exercice (règle du carré)'); const f0 = await Q.frame(page);
        for (let k = 0; k < 12 && !(await page.$('#bAgain')); k++) { await tap(page, '#bHint', 250); await tap(page, '#bHint', 150); if (!await until(page, sel => !!document.querySelector(sel), 15000, ARROW)) break;
          const c0 = await coachText(page); if (!await Q.follow(page)) break; await until(page, c0 => (document.querySelector('#coach')?.innerText || '') !== c0 || !!document.querySelector('#bAgain'), 15000, c0); await page.waitForTimeout(400);
          if (k === 0 && !(await page.$('#bAgain'))) still('finale, coup après coup', f0, await Q.frame(page)); }
        if (await page.$('#bAgain')) { await page.waitForTimeout(500); await note(page, 'finale, exercice réussi'); } else flag('finale → la fin de l\'exercice n\'arrive pas');
        await page.unroute(TB); }
      if (errs.length) { total += errs.length; seen.set('erreurs JS ' + errs[0], [w + '×' + h]); } await browser.close(); }
    console.error('  ' + w + '×' + h + ' fait'); }
  console.log(states + ' états contrôlés ; ' + seen.size + ' défauts distincts'); for (const [k, v] of seen) console.log('- ' + k + '   [' + [...new Set(v)].join(', ') + ']');
  process.exit(seen.size ? 1 : 0); })();   // un défaut : le contrôle échoue, on ne met pas en ligne
