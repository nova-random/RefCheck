// Folds dist-single/ into one HTML file. A browser blocks module scripts loaded from file://, so the script and the
// stylesheet go inline.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const dir = 'dist-single';
const assets = readdirSync(`${dir}/assets`);
const left = assets.filter((f) => !/\.(js|css)$/.test(f));
const js = assets.filter((f) => f.endsWith('.js'));
const css = assets.filter((f) => f.endsWith('.css'));
if (left.length || js.length !== 1 || css.length !== 1) {
  throw new Error(`not fully inlined: ${[...left, ...js, ...css].join(', ')}`);
}
const read = (f) => readFileSync(`${dir}/assets/${f}`, 'utf8');
let html = readFileSync(`${dir}/index.html`, 'utf8');
html = html.replace(/<script type="module"[^>]*><\/script>\s*/, '').replace(/<link rel="stylesheet"[^>]*>\s*/, '');
html = html.replace('</head>', () => `<style>${read(css[0])}</style>\n  </head>`);
html = html.replace('</body>', () => `<script type="module">${read(js[0]).replaceAll('</script', '<\\/script')}</script>\n  </body>`);
if (/(src|href)="\.\/assets\//.test(html)) throw new Error('a reference to ./assets is left');
writeFileSync('RefCheck-pitch.html', html);
console.log(`✓ RefCheck-pitch.html · ${(html.length / 1024).toFixed(0)} kB`);
