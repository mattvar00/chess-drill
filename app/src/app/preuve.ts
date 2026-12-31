/**
 * « Tes réflexes baissent-ils ? » (Progrès) : la réponse en une phrase, puis trois nombres. Les réflexes de chaque nouvelle rapide viennent de la nuit
 * (.github/workflows/preuve.yml) ; ce que j'ai travaillé contre le Némésis, de l'app. Le calcul est dans core/preuve.ts.
 */
import base from '../data/preuve.json';
import { judge, OUVERTURE, type Depart, type Jeu, type Preuve } from '../core/preuve';
import { icon, plural } from '../ui/dom';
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
  const say = early ? `Trop tôt pour le dire. Il faut environ ${P.need} rapides.` : up ? (P.grace ? 'Oui, et c’est le Némésis : ce que tu travailles contre lui baisse plus que le reste.' : `Oui, tu y tombes moins souvent.${P.fait ? ' Avec ou sans le Némésis : tu progresses partout.' : ''}`) : P.verdict === 'peut' ? 'On dirait, mais ça peut encore être le hasard.' : P.verdict === 'pire' ? 'Non, tu y tombes plus souvent.' : 'Pas encore : tu y tombes autant qu’avant.';
  const two = P.fait && P.reste;
  return `<section class="bil"><div class="bil-t"><h2>Tes réflexes baissent-ils ?</h2><p>${say}</p></div><div class="surf card padded pvs"><p>Sur 100 positions où un mauvais réflexe t’attend, tu le joues :</p>
    <div class="pv${early ? ' pv1' : ' pv2'}"><span><b>${r(P.avant)}</b><small>en décembre</small></span>${early ? `<span class="pv-n"><small>${plural(n, 'rapide')} depuis</small><i role="img" aria-label="${n} sur ${P.need}"><u style="width:${Math.min(100, 100 * n / P.need)}%"></u></i></span>` : `${icon('chev')}<span class="${up ? 'up' : ''}"><b>${r(two ? P.fait!.sur100 : P.all.sur100)}</b><small>${two ? 'ouvertures<br>du Némésis' : 'depuis'}</small></span>${two ? `<span class="off"><b>${r(P.reste!.sur100)}</b><small>le reste</small></span>` : ''}`}</div></div></section>`;
}
