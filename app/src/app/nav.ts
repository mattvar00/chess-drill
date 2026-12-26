/**
 * Revenir au bon endroit, avec la croix, la flèche, « Terminer » ou le bouton retour du téléphone : c'est le même chemin.
 * L'app garde la pile des pages ouvertes. Un lien vers une page déjà derrière soi y remonte, au lieu d'en ouvrir une copie par-dessus
 * (sinon le retour du téléphone rentrait à nouveau dans la séance qu'on venait de quitter), et chaque page retrouve sa hauteur.
 */
import { arrived, listen, morph, touch } from './morph';

/** `via` : le lien touché pour partir de cette page ; c'est là que l'échiquier retourne quand on revient. */
interface Entry { h: string; y: number; via?: string }
const KEY = 'cd_nav', flat = (h: string) => { const x = h || '#/'; try { return decodeURIComponent(x); } catch { return x; } };
/** `wantY` : la hauteur à retrouver. Vide quand la page se redessine sur place (une partie vient d'arriver) : on ne bouge pas. */
let stack: Entry[] = [], at = 0, replacing = false, backward = false, wantY: number | null = 0;
/** Entre le changement d'adresse et le dessin, la page quittée est encore là : elle n'a plus le droit de toucher à l'adresse. */
let moving = false;
const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(stack)); } catch { /* stockage indisponible : la pile vit en mémoire */ } };
/** Le nombre de pages à remonter pour retrouver `h` derrière `at`, 0 si elle n'y est pas. */
export function stepsBack(pile: { h: string }[], i: number, h: string): number { for (let k = i - 1; k >= 0; k--) if (pile[k] && flat(pile[k].h) === flat(h)) return i - k; return 0; }
const leave = (via?: string) => { stack[at] = { h: location.hash, y: scrollY, via }; };

/** Aller à une page de l'app : y remonter si elle est déjà derrière, sinon l'ouvrir. `up` : c'est un retour, la page quittée ne reste pas derrière. */
export function go(h: string, up = false): void { leave(up ? undefined : h); const n = stepsBack(stack, at, h); if (n) history.go(-n); else if (up) { redirect(h); backward = true; } else location.hash = h; }
/** Remplacer la page en cours (anciennes adresses, page qui n'a plus lieu d'être). */
export function redirect(h: string): void { if (flat(h) === flat(location.hash)) return; replacing = true; location.replace(h); }
/** Noter où l'on en est dans la page (la carte du débrief, le coup de l'analyse) sans créer de page de plus. */
export function here(h: string): void { if (moving) return; try { history.replaceState(history.state, '', h); stack[at] = { ...stack[at], h, y: scrollY }; keep(); } catch { /* adresse inchangée */ } }

/** À appeler à chaque changement d'adresse, avant de dessiner la page. */
function arrive(): string | null {
  const n = (history.state as { n?: number } | null)?.n; let via: string | null = null; wantY = null;
  if (typeof n === 'number') { backward = n < at; if (n < at) via = stack[n]?.via ?? null; wantY = n < at ? stack[n]?.y ?? 0 : 0; at = n; }   // une page déjà connue : on y revient
  else { if (!replacing) at++; stack.length = at; history.replaceState({ n: at }, ''); }
  replacing = false; wantY ??= 0; stack[at] = { h: location.hash, y: wantY }; keep(); return via;
}
/** Après le dessin : la hauteur où l'on était. La page peut finir de se remplir juste après, on réessaie donc une fois. */
export function settle(): void { if (wantY == null) return; const y = wantY, n = at; wantY = null; window.scrollTo(0, y); if (y) for (const d of [60, 260]) setTimeout(() => { if (at === n && Math.abs(scrollY - y) > 4 && scrollY < y) window.scrollTo(0, y); }, d); }

export function startNav(route: () => void): void {
  try { history.scrollRestoration = 'manual'; stack = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Entry[]; } catch { stack = []; }
  const n = (history.state as { n?: number } | null)?.n; if (typeof n === 'number' && stack[n]) at = n; else { at = 0; stack = []; history.replaceState({ n: 0 }, ''); } stack[at] = { h: location.hash, y: 0 };
  listen(); let y = 0; window.addEventListener('scroll', () => { y = scrollY; }, { passive: true });
  window.addEventListener('popstate', () => { if (stack[at]) stack[at].y = y; });   // le bouton du téléphone : on note la hauteur de la page quittée
  // « encore 5 », « rejouer » redessinent la même adresse : la pile ne bouge pas
  window.addEventListener('hashchange', e => { if (e.oldURL === e.newURL) { wantY = 0; route(); return; } const from = at, via = arrive(), was = e.oldURL.slice(e.oldURL.indexOf('#')); moving = true; const up = backward; backward = false; morph(() => { moving = false; route(); }, via ? [was, via] : [], up, from, at); arrived(); });
  document.addEventListener('click', e => { const a = (e.target as HTMLElement).closest?.('a[href^="#/"]'); if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const h = a.getAttribute('href')!, back = document.querySelector<HTMLAnchorElement>('#back'), up = a === back || (!document.querySelector<HTMLElement>('#top')?.hidden && h === back?.getAttribute('href'));
    if (flat(h) === flat(location.hash)) return; e.preventDefault(); touch(a); go(h, up); });
}
