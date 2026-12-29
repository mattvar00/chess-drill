/** Écrit le passé de chaque idée (« o » réussi, « k » refait) dans src/data/suivi.json avec les règles, et compare les règles du suivi aux comptes écrits dans les leçons : BASE=… npx tsx scripts/lecons/essai.ts [détail] */
import { readFileSync, writeFileSync } from 'node:fs';
import { verdict, type Rule } from '../../src/core/suivi';
const B = JSON.parse(readFileSync(process.env.BASE!, 'utf8')) as any[], R = JSON.parse(readFileSync('scripts/lecons/regles.json', 'utf8')) as Record<string, Rule[][]>, L = JSON.parse(readFileSync('src/data/lecons.json', 'utf8')), D = process.argv[2], OUT: Record<string, { r: Rule[]; p: string }[]> = {};
for (const [k, I] of Object.entries(R)) { OUT[k] = []; const w = k.endsWith('|0'), o = k.slice(0, -2), G = B.filter(g => g.w === w && (o === 'Ton pion f' || g.o === o)).sort((a, b) => a.d < b.d ? -1 : 1);
  if (I.length !== L[k].i.length) console.log('!! nombre d\'idées', k);
  I.forEach((r, i) => { const V = G.flatMap(g => { const v = verdict(r, g.s, w, g.c); return v ? [{ g, ...v }] : []; }), ko = V.filter(v => v.v === 'ko'), x = L[k].i[i], P = new Set(x.p.map((p: any) => p[3])), hit = [...P].filter(id => ko.some(v => String(v.g.id) === id)).length, p = V.map(v => v.v === 'ok' ? 'o' : 'k').join(''); OUT[k].push({ r, p });
    console.log(`${k} ${i} ${x.h} : ${ko.length}/${V.length} (leçon ${x.n}) preuves retrouvées ${hit}/${P.size} | ${p.slice(-5)}`);
    if (D && k.startsWith(D)) for (const v of V) console.log('     ', v.g.d.slice(0, 10), v.v, `${Math.floor(v.ply / 2) + 1}${v.ply % 2 ? '…' : '.'}${v.g.s[v.ply]}`, P.has(String(v.g.id)) ? 'preuve' : '', v.g.r);
  }); }

writeFileSync('src/data/suivi.json', JSON.stringify(OUT));
