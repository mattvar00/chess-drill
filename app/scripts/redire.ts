/**
 * Les phrases des leçons de la nuit, redites par un modèle ouvert (gpt-oss-120b sur Cloudflare Workers AI, quota gratuit de chaque jour).
 * Rien n'en dépend : sans jeton, sans droit ou en cas d'erreur, la leçon part avec les phrases des règles. Une leçon déjà redite n'est pas
 * redemandée tant que ses faits n'ont pas changé : son texte ne bouge pas d'une nuit à l'autre.
 */
import type { Lesson } from '../src/core/lecons';
import { SYSTEM, merge, parse, phrases, withPhrases } from '../src/core/redire';

const MODEL = '@cf/openai/gpt-oss-120b', note = (t: string) => console.log(process.env.GITHUB_ACTIONS ? `::notice title=Phrases::${t}` : t);
/** Le texte d'une réponse, quelle que soit sa forme (Chat Completions, Responses ou Workers AI). */
const textOf = (r: any): string => { const x = r?.result ?? r; return x?.choices?.[0]?.message?.content ?? x?.response ?? x?.output_text ?? (x?.output ?? []).flatMap((o: any) => (o.type === 'message' ? o.content ?? [] : [])).map((c: any) => c.text ?? '').join('') ?? ''; };

async function ask(list: string[]): Promise<unknown> {
  const id = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_AI_TOKEN || process.env.CLOUDFLARE_API_TOKEN; if (!id || !token) throw new Error('pas de jeton Cloudflare');
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/${MODEL}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({ messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: JSON.stringify(list) }], max_tokens: 6000, temperature: .4 }) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'le jeton Cloudflare n’a pas le droit « Workers AI »' : `Workers AI : HTTP ${r.status}`);
  return parse(textOf(await r.json()));
}
/** `old` : les leçons envoyées la nuit d'avant. */
export async function retell(L: Record<string, Lesson>, old: Record<string, Lesson> = {}): Promise<Record<string, Lesson>> {
  const out: Record<string, Lesson> = {}; let stop = '', said = 0, all = 0; const why: string[] = [];
  for (const [k, l] of Object.entries(L)) { const from = phrases(l), src = from.join('|'), had = old[k]; all += from.length;
    if (had?.src === src) { out[k] = withPhrases({ ...l, src }, phrases(had)); said += from.length; continue; }
    out[k] = l; if (stop) continue;
    try { const m = merge(from, await ask(from)); why.push(...m.why); said += m.kept; if (m.kept) out[k] = { ...withPhrases(l, m.text), src }; } catch (e) { stop = (e as Error).message; } }
  note(stop ? `phrases des règles gardées (${stop})` : `${said} phrases redites sur ${all}${why.length ? `, refusées : ${[...new Set(why)].map(w => `${w} ${why.filter(x => x === w).length}`).join(', ')}` : ''}`);
  return out;
}
