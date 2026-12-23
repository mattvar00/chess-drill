// Contrôle d'écran : rien de coupé, rien sous la barre du haut, rien qui déborde, sur les tailles de vrais téléphones.

exports.SIZES = [[360, 640, 'petit Android'], [360, 720, 'ton téléphone (Chrome, barre visible)'], [390, 760, 'iPhone, barre visible'], [412, 840, 'grand Android'], [768, 1024, 'tablette'], [1280, 800, 'ordinateur']];
/** Les défauts visibles de l'écran courant. */
exports.check = page => page.evaluate(() => {
  const out = [], vw = innerWidth, vh = innerHeight, vis = e => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && e.getClientRects().length; };
  const top = document.querySelector('.top:not([hidden])'), topB = top ? top.getBoundingClientRect().bottom : 0;
  const label = e => (e.id ? '#' + e.id : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()) + ' « ' + (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 34) + ' »';
  if (document.documentElement.scrollWidth > vw + 1) out.push('la page déborde en largeur (' + document.documentElement.scrollWidth + ' > ' + vw + ')');
  const els = [...document.querySelectorAll('main p, main b, main h1, main h2, main h3, main button, main a.btn, main small, main li, main span.chip, .top b, .top small, .top a, .top button')].filter(e => vis(e) && (e.innerText || e.getAttribute('aria-label') || '').trim());
  for (const e of els) { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    // coupé par un parent qui ne défile pas jusqu'à lui
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (!/hidden|auto|scroll|clip/.test(s.overflowY + s.overflowX)) continue; const q = p.getBoundingClientRect();
      const up = q.top - r.top, down = r.bottom - q.bottom, side = Math.max(q.left - r.left, r.right - q.right);
      if (up > 3 && p.scrollTop < up - 3) { out.push('COUPÉ EN HAUT (' + Math.round(up) + 'px) : ' + label(e)); break; }
      if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 2 && down > 0) break;   // plus bas dans une zone qui défile : on y arrive en défilant
      if (down > 3 && /hidden|clip/.test(s.overflowY) && !e.closest('[style*="line-clamp"], .htitle')) { out.push('coupé en bas (' + Math.round(down) + 'px) : ' + label(e)); break; }
      if (e.closest('.mstrip')) break;   // la bande des coups défile exprès
      if (side > 3 && /hidden|clip/.test(s.overflowX) && getComputedStyle(e).textOverflow !== 'ellipsis' && !p.classList.contains('feed')) { out.push('coupé sur le côté (' + Math.round(side) + 'px) : ' + label(e)); break; } }
    // caché sous la barre du haut alors que la page n'a pas défilé
    if (top && !top.contains(e) && r.top < topB - 3 && r.bottom > topB && scrollY === 0 && !e.closest('.tside,.feed')) out.push('sous la barre du haut : ' + label(e));
    // texte tronqué par des points de suspension
    if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow === 'ellipsis') out.push('tronqué (…) : ' + label(e)); }
  // la barre du haut ne déborde pas : titre et sous-titre tiennent dans sa hauteur
  { const ht = document.querySelector('.top:not([hidden]) .htitle'); if (ht && ht.getBoundingClientRect().height > top.clientHeight + 1) out.push('barre du haut trop pleine (' + Math.round(ht.getBoundingClientRect().height) + ' > ' + top.clientHeight + ') : ' + label(ht)); }
  // un bouton doit montrer quelque chose : un texte ou une icône
  for (const a of document.querySelectorAll('.top button, .top a, main button, main a.btn, main a.iconbtn')) { if (!vis(a) || a.matches('.vs-hit')) continue;   /* les axes du radar : leur texte est dans le dessin */ const r = a.getBoundingClientRect(); if (r.width < 8) continue;
    const txt = [...a.childNodes].some(n => (n.nodeType === 3 && n.textContent.trim()) || (n.nodeType === 1 && vis(n) && n.getBoundingClientRect().width > 4 && (n.tagName === 'svg' || n.tagName === 'IMG' || n.innerText?.trim() || n.querySelector?.('svg, img'))));
    if (!txt) out.push('bouton vide : ' + label(a)); }
  // l'échiquier entier dans l'écran, et les boutons de l'exercice aussi
  const b = document.querySelector('#board'); if (b && b.offsetWidth) { const r = b.getBoundingClientRect(); if (r.top < topB - 1 || r.bottom > vh + 1 || r.left < -1 || r.right > vw + 1) out.push('l\'échiquier sort de l\'écran (' + Math.round(r.top) + '→' + Math.round(r.bottom) + ' / ' + vh + ')'); }
  for (const a of document.querySelectorAll('#actions button, #actions a')) { if (!vis(a)) continue; const r = a.getBoundingClientRect(); if (r.bottom > vh + 1 && document.body.classList.contains('fit')) out.push('bouton hors écran : ' + label(a)); if (r.height < 40) out.push('bouton trop petit (' + Math.round(r.height) + 'px) : ' + label(a)); }
  // la bulle du coach, quand elle a une hauteur fixe : son texte doit y tenir sans défiler
  // (sous 700 px de haut l'échiquier garde la priorité : une note très longue défile dans la bulle)
  if (innerHeight >= 700) for (const b of document.querySelectorAll('.trainer>.coach.under .cbub, .review .coachb')) { const o = b.scrollHeight - b.clientHeight; if (b.offsetParent && o > 2) out.push('bulle du coach : le texte dépasse de ' + o + ' px'); }
  // exercice ou revue sur téléphone : rien ne se cache sous une zone à faire défiler (un bilan de fin, lui, peut être long)
  if (innerHeight >= 700 && document.body.classList.contains('fit')) for (const z of document.querySelectorAll('.trainer:not(.fin) .tside')) { const o = z.scrollHeight - z.clientHeight; if (/auto|scroll|hidden/.test(getComputedStyle(z).overflowY) && o > 3) out.push('contenu caché, à faire défiler : ' + o + ' px'); }
  return [...new Set(out)]; });
/** Joue le coup montré par la flèche (leçon, réponse). */
exports.follow = async page => { const pts = await page.evaluate(() => { const svg = document.querySelector('#board svg.arrows'); const el = svg && svg.querySelector('line, path, polyline, polygon'); if (!el) return null; const r = svg.getBoundingClientRect();
    let n; if (el.tagName === 'line') n = ['x1', 'y1', 'x2', 'y2'].map(a => +el.getAttribute(a)); else { n = (el.getAttribute('d') || el.getAttribute('points')).match(/-?\d+(\.\d+)?/g).map(Number); }
    const all = [...svg.querySelectorAll('line, path, polyline, polygon')].flatMap(x => x.tagName === 'line' ? ['x1', 'y1', 'x2', 'y2'].map(a => +x.getAttribute(a)) : (x.getAttribute('d') || x.getAttribute('points')).match(/-?\d+(\.\d+)?/g).map(Number));
    const s = r.width / 800, sq = v => (Math.floor(Math.min(799, Math.max(0, v)) / 100) + 0.5) * 100; return [[r.left + sq(n[0]) * s, r.top + sq(n[1]) * s], [r.left + sq(all[all.length - 2]) * s, r.top + sq(all[all.length - 1]) * s]]; });
  if (!pts) return false; const t = page.touch; for (const p of pts) { if (t) await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1]); await page.waitForTimeout(220); } await page.waitForTimeout(650); return true; };

/** Où sont les repères de l'écran d'exercice (bulle, échiquier, zone des boutons) : pour vérifier que rien ne bouge d'un coup à l'autre. */
exports.frame = page => page.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return '-'; const b = e.getBoundingClientRect(); return Math.round(b.top) + '+' + Math.round(b.height); };
  // la bulle prend la hauteur de son texte : seul son haut compte
  return [r('.trainer>.coach.under .cbub').split('+')[0], r('.tboard .board'), r('.tside'), Math.round(scrollY)].join(' '); });
