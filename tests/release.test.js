import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../site/',import.meta.url);
const read = name => readFileSync(new URL(name,root),'utf8');

test('site input is exactly the five static files, with no symlinks or hidden directories', () => {
  const files = readdirSync(root,{withFileTypes:true});
  assert.deepEqual(files.map(f => f.name).sort(),['app.js','daymark.css','icon.svg','index.html','solar.js']);
  for (const file of files) assert.ok(file.isFile());
});

test('only same-origin resources and opt-in comparison, no unsafe DOM insertion', () => {
  const html = read('index.html');
  assert.match(html,/default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'/);
  assert.match(html,/name="referrer" content="no-referrer"/);
  assert.doesNotMatch(html,/unsafe-inline|unsafe-eval|<iframe|<form|\son\w+=/i);
  for (const tag of html.matchAll(/<(script|img|link)\b[^>]*>/gi)) {
    if (tag[0].includes('rel="canonical"')) continue;
    assert.match(tag[0],/\b(src|href)="\.\/[\w.]+"/);
  }
  assert.doesNotMatch(read('daymark.css'),/@import|url\(/);
  const client = read('app.js');
  assert.equal(client.match(/\bfetch\(/g)?.length,1);
  assert.match(client,/credentials:'omit', mode:'same-origin', redirect:'error', referrerPolicy:'no-referrer'/);
  assert.doesNotMatch(read('app.js') + read('solar.js'),
    /\b(WebSocket|sendBeacon|XMLHttpRequest|localStorage|innerHTML|geolocation|eval)\b/);
});
