// Trägt in sw.js die Liste aller App-Dateien und eine Version (Prüfsumme) ein
// und in index.html die Vorab-Ladeliste der Module. Vor jeder Veröffentlichung ausführen:
//   node werkzeuge/version.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const wurzel = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const liste = (ordner, endung) => fs.readdirSync(path.join(wurzel, ordner), { recursive: true })
  .filter((f) => endung.some((e) => f.endsWith(e))).map((f) => `${ordner}/${f}`.replace(/\\/g, '/')).sort();
const module = [...liste('js', ['.js']), 'vendor/preact-htm.js'];
const dateien = ['index.html', 'app.css', 'manifest.webmanifest', ...module, 'vendor/qrcode.js',
  ...liste('icons', ['.png', '.svg'])];
// Offline-Speicher: alles außer den großen App-Symbolen. Die holt der Browser beim Installieren selbst,
// die Seite braucht sie nicht. Das spart beim ersten Start gut 400 KB.
const vorhalten = dateien.filter((d) => !/^icons\/(icon-512|maskable-.*|shortcut-.*)\.png$/.test(d));

// index.html: Module vorab laden (kein Wasserfall beim ersten Start)
let index = fs.readFileSync(path.join(wurzel, 'index.html'), 'utf8');
const vorab = module.map((m) => `<link rel="modulepreload" href="${m}">`).join('\n');
index = index.replace(/<!--MODULE-->[\s\S]*?<!--\/MODULE-->|<!--MODULE-->/, `<!--MODULE-->\n${vorab}\n<!--/MODULE-->`);
fs.writeFileSync(path.join(wurzel, 'index.html'), index);

const hash = crypto.createHash('sha256');
for (const d of dateien) hash.update(d).update(fs.readFileSync(path.join(wurzel, d)));
const version = 'fz-' + hash.digest('hex').slice(0, 12);

let sw = fs.readFileSync(path.join(wurzel, 'sw.js'), 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
sw = sw.replace(/const DATEIEN = \[[^\]]*\];/, `const DATEIEN = [${['./', ...vorhalten.map((d) => './' + d)].map((d) => `'${d}'`).join(', ')}];`);
fs.writeFileSync(path.join(wurzel, 'sw.js'), sw);
const groesse = vorhalten.reduce((s, d) => s + fs.statSync(path.join(wurzel, d)).size, 0);
console.log(version, dateien.length, 'Dateien,', vorhalten.length, 'offline vorgehalten,', Math.round(groesse / 1024), 'KB');
