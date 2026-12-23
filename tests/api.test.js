import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { once } from 'node:events';
import { start } from '../server.mjs';
import { compareSpots, comparisonFor } from '../site/solar.js';

let server;
before(async () => {
  server = start(0);
  await once(server,'listening');
});
after(() => { server.close(); });

function get(path,method = 'GET',headers = {},body = '') {
  return new Promise((resolve,reject) => {
    const req = httpRequest({
      host:'127.0.0.1', port:server.address().port, path, headers, method
    }, res => {
      let result = '';
      res.setEncoding('utf8');
      res.on('data',chunk => { result += chunk; });
      res.on('end',() => resolve({code:res.statusCode,headers:res.headers,body:result}));
    });
    req.on('error',reject);
    req.end(body);
  });
}

const date = '2026-12-23';
const path = '/api/daylight?date=' + date;

test('local server binds only to loopback and explicitly serves browser files', async () => {
  assert.equal(server.address().address,'127.0.0.1');
  const root = await get('/');
  assert.equal(root.code,200);
  assert.match(root.body,/data-source="server"/);
  assert.match(root.headers['content-security-policy'],/frame-ancestors 'none'/);
  assert.equal(root.headers['referrer-policy'],'no-referrer');
  for (const [url,type] of [['/daymark.css','text/css'],['/app.js','text/javascript'],
    ['/solar.js','text/javascript'],['/icon.svg','image/svg+xml'],['/index.html','text/html']]) {
    const r = await get(url);
    assert.equal(r.headers['content-type'].split(';')[0],type);
    assert.equal((await get(url,'HEAD')).body,'');
  }
  for (const route of ['/site/index.html','/../README.md','/%2e%2e/README.md','//server.mjs',
    '/api/daylight.js','/.git/config','/package.json','/constructor','/app.js?next=foo']) {
    assert.equal((await get(route)).code,404);
  }
  assert.equal((await get('/','POST')).code,405);
  assert.equal((await get('/','GET',{host:'example.com'})).code,404);
});

test('GET returns exactly seven fixed locations with latest sunset first', async () => {
  const r = await get(path);
  assert.equal(r.code,200);
  assert.equal(r.headers['cache-control'],'no-store');
  assert.equal(r.headers['x-content-type-options'],'nosniff');
  assert.equal(r.headers['content-type'],'application/json; charset=utf-8');
  assert.equal(r.headers['access-control-allow-origin'],undefined);
  const data = JSON.parse(r.body);
  assert.equal(data.timeZone,'America/St_Johns');
  assert.equal(new Set(data.spots.map(s => s.id)).size,7);
  assert.deepEqual(data.spots[0],{
    id:'AAWGD',name:'Cape St. Mary’s',sunrise:'07:50',sunset:'16:22',
    morningEnd:'08:42',eveningStart:'15:30',daylightMinutes:512
  });
  assert.ok(data.spots.every((s,i) => !i || data.spots[i-1].sunset >= s.sunset));
  assert.deepEqual(data,compareSpots(date));
});

test('API rejects unknown or duplicate parameters, malformed dates and non-GETs', async () => {
  for (const input of ['','?','?date=2025-02-29','?date=2024-02-30','?date=2026-2-3','?date=2019-11-21',
    '?date=2100-01-01','?date=%32%30%32%36-01-01','?date=2026-12-23&date=2026-12-23',
    '?date=2026-12-23&spot=AATEW','?date=2026-12-23&callback=test','?date=2026-12-23&']) {
    assert.equal((await get('/api/daylight' + input)).code,400);
  }
  for (const method of ['POST','PUT','HEAD','OPTIONS','DELETE']) {
    const r = await get(path,method);
    assert.equal(r.code,405);
    assert.equal(r.headers.allow,'GET');
  }
  assert.equal((await get(path,'GET',{'content-length':'1'},'x')).code,400);
  assert.equal((await get('/api/daylight?date=2028-02-29')).code,200);
});

test('only dates leave the preview and errors fall back to a full in-browser report', async () => {
  const paths = [];
  const ok = await comparisonFor(date,{dynamic:true,request:async url => {
    paths.push(url);
    return JSON.parse((await get(url)).body);
  }});
  assert.deepEqual(paths,[path]);
  assert.equal(ok.source,'server');
  const changed = structuredClone(ok.data);
  changed.spots[0].name = 'unexpected';
  for (const request of [undefined, () => { throw new Error('offline'); }, () => null,
    () => changed, () => compareSpots('2025-01-01'), () => ({...ok.data,spots:[]})]) {
    const result = await comparisonFor(date,{dynamic:true,request});
    assert.deepEqual(result,{source:'local',data:ok.data});
  }
  await assert.rejects(comparisonFor('2026-12-33',{dynamic:true,request:() => paths.push('bad')}),RangeError);
  assert.deepEqual(paths,[path]);
});
