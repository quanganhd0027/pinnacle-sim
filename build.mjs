// Gộp mọi thứ vào một tệp HTML chạy ngoại tuyến.
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'node:fs';
const o = { bundle: true, minify: true, write: false, target: 'es2022', legalComments: 'none', loader: { '.woff2': 'dataurl' }, logLevel: 'warning' };
const [js, css] = await Promise.all([build({ ...o, entryPoints: ['src/ui/main.js'], format: 'iife' }), build({ ...o, entryPoints: ['src/ui/style.css'] })]);
const J = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), C = css.outputFiles[0].text;
const h = readFileSync('src/ui/index.html', 'utf8').replace('/*CSS*/', () => C).replace('/*JS*/', () => J); writeFileSync('pinnacle-sim.html', h); console.log('pinnacle-sim.html', (h.length / 1e6).toFixed(2), 'MB');
