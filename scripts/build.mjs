import {buildHostKit} from './build-host-kit.mjs';
import { readFile, cp, mkdir, rm, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {VERSION} from '../src/core.js';
import {ERA_END} from '../src/duel/catalog.js';
import {loadSoloCatalog} from '../src/duel/solo-catalog.js';

const text=path=>readFile(path,'utf8');
for(const file of ['package.json','package-lock.json']){
  const metadata=JSON.parse(await text(file));
  assert.equal(metadata.version,VERSION,file+' must match the app version');
  if(metadata.packages)assert.equal(metadata.packages[''].version,VERSION);
}
const rules=JSON.parse(await text('assets/rules/manifest.json'));
assert.equal(rules.eraEnd,ERA_END,'Native era mismatch');
const catalog=await loadSoloCatalog(async url=>new Response(await readFile(url)));
const readme=await text('README.md');
assert.ok(readme.startsWith('# Duel Atlas · v'+VERSION+'\n')&&readme.includes('--era-end '+ERA_END));
assert.ok((await text('CHANGELOG.md')).includes('## '+VERSION+' · '));
assert.ok((await text('index.html')).includes('class="release">v'+VERSION+' '));
assert.ok((await text('sw.js')).includes(':shell-v'+VERSION+'-'));
console.log('Verified',VERSION,ERA_END,catalog.cards.length,'Solo cards');
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const path of ['index.html', 'styles.css', 'duel.css', 'light.css', 'effects.css', 'battle.css', 'menus.css', 'workshop.css', 'theme.css', 'arena.css', 'interface.css', 'manifest.webmanifest', 'sw.js', 'src', 'assets', 'vendor']) await cp(path, `dist/${path}`, { recursive: true });
await writeFile('dist/.nojekyll', '');
await buildHostKit();
console.log('Static PWA ready in dist/. All paths are relative for GitHub Pages.');
