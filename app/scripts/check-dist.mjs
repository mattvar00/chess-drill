/** Cloudflare refuse tout fichier de plus de 25 Mio : mieux vaut l'apprendre ici qu'au déploiement. */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const MAX = 25 * 1024 * 1024, big = [];
const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f), s = statSync(p); if (s.isDirectory()) walk(p); else if (s.size > MAX) big.push(`${p} (${(s.size / 1048576).toFixed(1)} Mio)`); } };
walk('dist');
if (big.length) { console.error('Fichiers trop gros pour Cloudflare (25 Mio) :\n  ' + big.join('\n  ')); process.exit(1); }
console.log('dist : aucun fichier au-dessus de 25 Mio');
