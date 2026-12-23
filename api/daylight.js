import { compareSpots, validDate } from '../site/solar.js';

function json(res,status,data) {
  res.statusCode = status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.end(JSON.stringify(data));
}

// No request body, coordinates, callback, free-form strings or outbound I/O.
// Match the entire target so repeated parameters and encoded aliases fail closed.
export default function daylight(req,res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return json(res,405,{error:'Use GET.'});
  }
  const date = /^\/api\/daylight\?date=(\d{4}-\d{2}-\d{2})$/.exec(req.url)?.[1];
  if (!date || !validDate(date) || req.headers?.['transfer-encoding'] !== undefined ||
      ![undefined,'0'].includes(req.headers?.['content-length'])) {
    return json(res,400,{error:'Use one valid date from 2020-01-01 through 2099-12-31.'});
  }
  return json(res,200,compareSpots(date));
}
