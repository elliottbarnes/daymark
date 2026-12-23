// Local preview only. Production runs the same handler as a serverless function.
import { createServer } from 'node:http';
import { asset, publicFiles } from './assets.mjs';
import daylight from './api/daylight.js';

// Read an explicit allowlist once. A request URL never becomes a file path.
const assets = new Map();
for (const [name,type] of Object.entries(publicFiles)) {
  const raw = asset(name);
  const body = name === 'index.html'
    ? Buffer.from(raw.toString().replace('data-source="archive"','data-source="server"')) : raw;
  assets.set('/' + name,{ type, body });
}
assets.set('/',assets.get('/index.html'));

function fail(res,status) {
  res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});
  res.end(status === 405 ? 'Use GET or HEAD.' : 'Not found.');
}

function serve(req,res) {
  res.setHeader('Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; " +
    "base-uri 'none'; object-src 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'; frame-ancestors 'none'");
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cache-Control','no-store');
  if (!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(req.headers.host || '')) return fail(res,404);
  if (req.url.split('?',1)[0] === '/api/daylight') return daylight(req,res);
  const asset = assets.get(req.url);
  if (!asset) return fail(res,404);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow','GET, HEAD');
    return fail(res,405);
  }
  res.writeHead(200,{'Content-Type':asset.type,'Content-Length':asset.body.length});
  res.end(req.method === 'HEAD' ? undefined : asset.body);
}

export function start(port = 4173) {
  const server = createServer({ requestTimeout:10_000, headersTimeout:5_000, maxHeaderSize:8192 },serve);
  return server.listen(port,'127.0.0.1');
}
if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  start(port).once('listening',() => console.log('Daymark at http://127.0.0.1:' + port + '/'));
}
