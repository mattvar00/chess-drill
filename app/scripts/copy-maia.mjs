/**
 * Maia-3 (le moteur qui joue comme un humain, pour Arena) : copie le modèle dans public/maia/, d'où le build le sert.
 * Le fichier porte sa version dans son nom : il est gardé en cache sans limite. Le moteur d'inférence, lui, est empaqueté par Vite.
 * Modèle : maia3-5m (CSSLab/maia3), converti en ONNX par le paquet maia3-js. Inférence : onnxruntime-web (WebAssembly).
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), nm = join(root, 'node_modules'), out = join(root, 'public', 'maia');
const ver = p => JSON.parse(readFileSync(join(nm, p, 'package.json'), 'utf8')).version;
const maia = ver('maia3-js');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
cpSync(join(nm, 'maia3-js/models/maia3_5m.onnx'), join(out, `maia3_5m-${maia}.onnx`));
writeFileSync(join(root, 'src/engine/maia-files.ts'), `/** Écrit par scripts/copy-maia.mjs : ne pas modifier à la main. */\nexport const MAIA_MODEL = 'maia/maia3_5m-${maia}.onnx';\n`);
console.log(`maia : modèle ${maia}`);
