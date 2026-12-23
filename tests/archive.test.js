import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../build.mjs';
import { addDays, archiveStart, archiveMonths, comparisonFor, compareSpots } from '../site/solar.js';

test('every date in the deterministic Firebase release matches the live endpoint calculation', async t => {
  const dir = mkdtempSync(join(tmpdir(),'daymark-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const size = build(dir);
  assert.equal(size,365);
  const names = readdirSync(join(dir,'api/daylight'));
  assert.equal(names.length,archiveMonths);
  const files = new Map(names.map(n => [n,readFileSync(join(dir,'api/daylight',n),'utf8')]));
  const html = readFileSync(join(dir,'index.html'),'utf8');
  assert.match(html,/data-source="archive"/);
  assert.match(html,/rel="canonical" href="https:\/\/elliottbarnes.ca\/daymark\/"/);
  const paths = [];
  const request = url => {
    paths.push(url);
    return JSON.parse(files.get(url.slice('./api/daylight/'.length)));
  };
  for (let i = 0; i < size; i++) {
    const date = addDays(archiveStart + '-01',i);
    const result = await comparisonFor(date,{request});
    assert.equal(result.source,'archive');
    assert.equal(paths[i],'./api/daylight/' + date.slice(0,7) + '.json');
    assert.deepEqual(result.data,compareSpots(date));
  }
  for (const date of ['2026-11-30','2027-12-01','2099-12-31']) {
    assert.deepEqual(await comparisonFor(date,{request}),{ source:'local', data:compareSpots(date) });
  }
  assert.equal(paths.length,size);
  build(dir);
  for (const [name,body] of files) assert.equal(readFileSync(join(dir,'api/daylight',name),'utf8'),body);
  writeFileSync(join(dir,'unexpected.txt'),'preserve');
  assert.throws(() => build(dir),/Unrecognised/);
  assert.equal(readFileSync(join(dir,'unexpected.txt'),'utf8'),'preserve');
});

test('incomplete, wrong-month or invalid archive data is discarded', async () => {
  const date = archiveStart + '-01';
  for (const request of [() => null,() => ({}),() => ({month:archiveStart,ids:['oops'],days:[]}),
    () => ({month:'2023-01',days:[]}),() => { throw new Error('offline'); }]) {
    assert.deepEqual(await comparisonFor(date,{request}),{ source:'local', data:compareSpots(date) });
  }
});
