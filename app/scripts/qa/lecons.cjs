// Les leçons de Progrès : `node scripts/qa/lecons.cjs [largeur] [hauteur] [clair|sombre] [dossier de captures] [clés…]`. Parcourt chaque écran, joue une réponse fausse puis juste.
const L = require('./lib.cjs'), D = require('../../src/data/lecons.json');
(async () => { const [w = 360, h = 703, mode = 'sombre', dir = '', ...only] = process.argv.slice(2), { page, browser, errs } = await L.open(+w, +h); await L.inject(page); await page.evaluate(m => { localStorage.setItem('cd_mode', m); }, mode);
  let n = 0, bad = 0, scroll = 0; const F = (t, x) => { bad++; console.log('  !!', t, x); };
  await L.go(page, '#/progres', 1500); if (dir) { await page.screenshot({ path: dir + '/p_b.png', fullPage: true }); await page.click('.bil [data-side=w]'); await page.waitForTimeout(200); await page.screenshot({ path: dir + '/p_w.png', fullPage: true }); }
  for (const key of only.length ? only : Object.keys(D)) { await L.go(page, '#/comprendre/' + encodeURIComponent(key), 700); let k = 0; const t0 = n;
    for (; k < 80; k++) { await page.waitForFunction(() => !document.querySelector('.mc.cur') || true); let b = await page.locator('#ln').textContent();
      if (dir && k < 60) { await page.waitForTimeout(k ? 2900 : 3200); await page.screenshot({ path: `${dir}/s_${String(k).padStart(2, '0')}.png` }); }
      if (b === 'Voir la suite') { await page.click('#ln'); await page.locator('#ms .mc').last().click(); await page.waitForTimeout(60); if (dir) { await page.waitForTimeout(250); await page.screenshot({ path: `${dir}/s_${String(k).padStart(2, '0')}b.png` }); } }
      const o = await page.evaluate(() => { const x = document.querySelector('.lx'), b = document.querySelector('#board').getBoundingClientRect(), v = document.querySelector('.lnav').getBoundingClientRect(); return { s: x.scrollHeight - x.clientHeight, w: document.documentElement.scrollWidth - innerWidth, t: x.innerText.slice(0, 60).replace(/\n/g, ' '), bad: /undefined|NaN|\bnull\b/.test(x.innerText), nav: v.bottom > innerHeight + 1, sq: Math.round(b.width) - Math.round(b.height), sub: document.querySelector('#subtitle').textContent, cls: x.className }; });
      n++; if (o.w > 0 || o.bad || o.nav || Math.abs(o.sq) > 1) F(key + ' ' + k, JSON.stringify(o)); if (o.s > 6) { scroll++; if (process.env.V) console.log('   défile', key, k, o.s, o.cls, o.t); }
      b = await page.locator('#ln').textContent(); if (b === 'Terminer') break; await page.click('#ln'); await page.waitForTimeout(25); }
    console.log(key, n - t0, 'écrans'); }
  console.log(`${w}x${h} ${mode} : ${n} écrans, ${scroll} défilent, ${bad} défauts, ${errs.length} erreurs`, errs.slice(0, 3)); await browser.close(); })();
