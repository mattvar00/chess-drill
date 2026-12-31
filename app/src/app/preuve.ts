/**
 * « L'effet de l'entraînement » (Progrès) : mes mauvais réflexes, contre ceux de ma copie de décembre : la réponse en une phrase, puis trois nombres. Les réflexes de chaque nouvelle rapide viennent de la nuit
 * (.github/workflows/preuve.yml) ; ce que j'ai travaillé contre le Némésis, de l'app. Le calcul est dans core/preuve.ts.
 */
import base from '../data/preuve.json';
import { judge, OUVERTURE, type Depart, type Jeu, type Preuve } from '../core/preuve';
import { icon, plural } from '../ui/dom';
import { proofCard } from './results';
import { familySystems, openingOfGame } from './openings';
import { store } from './store';

const KEY = 'cd_preuve', B = base as Depart; let now: Jeu[] | null = null;
const ok = (x: unknown): x is { games: Jeu[] } => !!x && Array.isArray((x as { games: unknown }).games);
const games = (): Jeu[] => { if (!now) { now = []; try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (ok(x)) now = x.games; } catch { /* la prochaine fois */ } } return now; };
export async function refreshPreuve(): Promise<void> { const r = await fetch('/api/nemesis/preuve.json').catch(() => null); if (!r?.ok) return; const x = await r.json().catch(() => null); if (ok(x) && x.games.length >= games().length) { now = x.games; try { localStorage.setItem(KEY, JSON.stringify({ games: now })); } catch { /* repris la prochaine fois */ } } }

export function proofOfReflexes(): Preuve {
  const T = new Map((store.state.bot ?? []).map(r => [r.key, r.t] as const)), since = (k: string) => Math.min(store.state.nem?.[k] ?? Infinity, T.get(k) ?? Infinity), fam = new Map<string, number>();
  for (const g of store.games) { const s = openingOfGame(g.id), k = s && familySystems(s)[0]?.id; if (k) fam.set(g.id, since(k)); }
  return judge(B, games(), (id, date, ply) => ply < OUVERTURE && (fam.get(id) ?? Infinity) < Date.parse(date + 'Z'));
}
export function reflexCard(): string {
  const n = games().length; if (!n) return ''; const P = proofOfReflexes(), r = (v: number) => Math.round(v), early = P.verdict === 'tot', up = P.verdict === 'oui';
  const say = early ? `Trop tôt pour le dire : il faut environ ${P.need} rapides.` : up ? (P.grace ? 'Ils baissent, et c’est grâce au Némésis.' : `Ils baissent${P.fait ? ', avec ou sans le Némésis' : ''}.`) : P.verdict === 'peut' ? 'Ils ont l’air de baisser. Ça peut encore être le hasard.' : P.verdict === 'pire' ? 'Ils augmentent.' : 'Ils ne bougent pas encore.';
  const two = P.fait && P.reste;
  return `<div class="surf card padded pvs"><h3>Mauvais réflexes</h3><p>${say}</p>
    <div class="pv${early ? ' pv1' : ' pv2'}"><span><b>${r(P.avant)}</b><small>en décembre</small></span>${early ? `<span class="pv-n"><small>${plural(n, 'rapide')} depuis</small><i role="img" aria-label="${n} sur ${P.need}"><u style="width:${Math.min(100, 100 * n / P.need)}%"></u></i></span>` : `${icon('chev')}<span class="${up ? 'up' : ''}"><b>${r(two ? P.fait!.sur100 : P.all.sur100)}</b><small>${two ? 'ouvertures<br>du Némésis' : 'depuis'}</small></span>${two ? `<span class="off"><b>${r(P.reste!.sur100)}</b><small>le reste</small></span>` : ''}`}</div><p class="pv-u">fois sur 100 où tu joues le mauvais coup habituel</p></div>`;
}
/** Une seule section pour les deux mesures : ce que l'entraînement change dans mes vraies parties. */
export function effectSection(): string { const L = reflexCard() + proofCard(); return L ? `<section class="bil eff"><div class="bil-t"><h2>L’effet de l’entraînement</h2><p>Ce qui change dans tes vraies parties.</p></div>${L}</section>` : ''; }
