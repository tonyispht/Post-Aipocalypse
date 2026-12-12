// Packs the game into one self-contained HTML file: node build.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const here = new URL('.', import.meta.url).pathname;
const bundle = async (entry, define = {}) => (await build({ entryPoints: [here + entry], bundle: true, minify: true, format: 'iife', write: false, define, legalComments: 'none' })).outputFiles[0].text;
const worker = await bundle('src/worker-entry.js');
const main = await bundle('src/main.js', { __WORKER__: JSON.stringify(worker) });
const version = JSON.parse(readFileSync(here + 'package.json', 'utf8')).version;
const html = readFileSync(here + 'page.html', 'utf8').replaceAll('<!--VERSION-->', version).replace('<!--SCRIPT-->', () => `<script>${main.replace(/<\/script/gi, '<\\/script')}</script>`);
writeFileSync(here + 'index.html', html);
console.log(`index.html v${version} ${(html.length / 1024).toFixed(0)} KB`);
