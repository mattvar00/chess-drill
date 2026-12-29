// Les données du contrôle d'écran : tes vraies parties, fautes et progression, lues sur la branche `donnees` du dépôt (copie locale, rien n'est écrit en ligne).
const { execSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, '.donnees.json');
/** La copie locale est refaite quand elle a plus de 12 heures : l'export change chaque nuit. */
exports.load = () => {
  if (!fs.existsSync(OUT) || Date.now() - fs.statSync(OUT).mtimeMs > 12 * 3600e3) exports.build();
  return JSON.parse(fs.readFileSync(OUT, 'utf8'));
};
exports.build = () => {
  const show = f => JSON.parse(execSync(`git show origin/donnees:${f}`, { maxBuffer: 256 * 1024 * 1024 }).toString());
  // le « + » est nécessaire : la branche est réécrite chaque nuit (un seul commit), sans lui la référence locale ne bouge plus
  try { execSync('git fetch --depth 3 origin +donnees:refs/remotes/origin/donnees', { stdio: 'ignore' }); } catch { /* hors ligne : la copie déjà là suffit */ }
  const R = { gagnée: 'W', perdue: 'L', nulle: 'D' };
  const games = show('parties.json').map(x => { const a = x.analyse, ph = x.phases || {}, sans = x.coups.split(' ');
    const g = { id: x.id, url: x.url, t: Math.floor(Date.parse(x.date + ':00Z') / 1000), tc: x.cadence, tcs: String(x.cadenceExacte || '600'), rr: x.fin || '', color: x.couleur === 'blancs' ? 'w' : 'b', opp: x.adversaire, oppElo: x.eloAdv, myElo: x.elo,
      res: R[x.resultat] || 'D', eco: 'https://www.chess.com/openings/' + String(x.ouverture).replace(/ /g, '-'), sans, clocks: x.pendules || [], nply: sans.length, a: {}, wp: x.chances, cls: x.classes };
    if (a) g.st = { acc: a.precision, loss: 0, blunder: a.gaffes || 0, mistake: a.erreurs || 0, inacc: a.imprecisions || 0, depth: a.profondeur || 16, ph: [ph.milieu, ph.finale] };
    return g; });
  const gfaults = {}; for (const f of show('fautes.json')) (gfaults[f.game] ??= []).push(f);
  let neuf = {}; try { neuf = JSON.parse(fs.readFileSync(path.join(__dirname, 'neuf.json'), 'utf8')); } catch { /* pas d'exemple */ }
  const state = { neuf, br: {}, fault: {}, trunk: {}, ignored: {}, pref: {}, fixed: {}, settings: { user: 'matt_chess00', depth: 12, movetime: 350 } };
  for (const [k, v] of Object.entries(show('progression.json'))) { const i = k.indexOf(':'); if (i > 0 && state[k.slice(0, i)]) state[k.slice(0, i)][k.slice(i + 1)] = v.value; else if (i < 0) state[k] = v.value; }
  fs.writeFileSync(OUT, JSON.stringify({ games, gfaults, state })); return OUT;
};
if (require.main === module) console.log(exports.build());
