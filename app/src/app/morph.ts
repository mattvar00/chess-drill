/**
 * Passer d'un écran à l'autre sans coupure : l'échiquier que tu touches grandit jusqu'à celui de l'écran suivant, et retourne à sa place
 * quand tu reviens. La courbe et le nombre font pareil. Rien d'autre ne bouge : le reste se fond. Sans prise en charge par le navigateur,
 * ou si le téléphone demande moins d'animations, l'écran change d'un coup, comme avant.
 */
type Part = 'board' | 'curve' | 'pct';
const PARTS: Part[] = ['board', 'curve', 'pct'];
/** Où trouver chaque objet sur un écran qui en a un grand, puis dans une vignette. */
const MAIN: Record<Part, string> = { board: '.film .fl-view, .dbf .fl-view, #board.board', curve: '.film .fl-cv, .dbf .fl-cv, .read .fl-cv', pct: '.film .fl-n, .dbf .fl-n, .read .fl-n' };
const THUMB: Record<Part, string> = { board: '.fl-view, .mini, .cthumb', curve: '.fl-cv, .cv', pct: '.fl-n' };
const page = () => document.querySelector<HTMLElement>('#view')!;
const seen = (e: Element | null): HTMLElement | null => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height && r.top >= 0 && r.bottom <= innerHeight + 1 ? e as HTMLElement : null; };
/** La vignette d'un lien : dedans, ou dans la carte qui le porte. */
const near = (a: Element, p: Part) => a.querySelector(THUMB[p]) ?? a.closest('.surf.today')?.querySelector(THUMB[p]) ?? null;
const links = (h: string) => [...page().querySelectorAll<HTMLAnchorElement>('a[href^="#/"]')].filter(a => a.getAttribute('href') === h);
type Found = Partial<Record<Part, HTMLElement>>;
const find = (via: string[], tapped: Element | null): Found => { const out: Found = {}; for (const p of PARTS) { const e = [...page().querySelectorAll(MAIN[p])].map(seen).find(Boolean) ?? (tapped?.isConnected ? seen(near(tapped, p)) : null) ?? via.flatMap(links).map(a => seen(near(a, p))).find(Boolean); if (e) out[p] = e; } return out; };

let tapped: Element | null = null, native = false;
/** Le lien touché : c'est lui qui dit quelle vignette grandit. */
export function touch(a: Element | null): void { tapped = a; }
/** Le retour par geste du téléphone a parfois sa propre animation : on ne met pas la nôtre par-dessus. */
export const listen = () => window.addEventListener('popstate', e => { native = !!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition; });

interface VT { finished: Promise<void>; ready: Promise<void> }
/** Dessine l'écran suivant avec `draw`. `via` : les liens qui mènent à l'écran qu'on quitte, quand on revient (la partie affichée, puis celle qu'on avait touchée). */
export function morph(draw: () => void, via: string[]): void {
  const d = document as Document & { startViewTransition?: (f: () => Promise<void>) => VT }, by = tapped, skip = native; tapped = null; native = false;
  if (!d.startViewTransition || skip || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) { draw(); return; }
  const a = find([], by), name = (f: Found, on: Found, clear = false) => { for (const p of PARTS) f[p]?.style.setProperty('view-transition-name', !clear && on[p] ? `m-${p}` : ''); };
  let b: Found = {}; name(a, a); document.documentElement.classList.add('vt');
  const t = d.startViewTransition(async () => {
    name(a, {}, true); draw(); b = find(via, null);
    // un film se prépare en quelques dizaines de millisecondes : on l'attend un peu, jamais plus
    for (let k = 0; k < 8 && a.board && !b.board; k++) { await new Promise(r => setTimeout(r, 20)); b = find(via, null); }
    name(b, a);   // un objet absent de l'écran d'avant n'arrive pas de nulle part : il se fond avec le reste
  });
  t.ready.catch(() => 0); void t.finished.catch(() => 0).then(() => { name(b, {}, true); document.documentElement.classList.remove('vt'); });
}
