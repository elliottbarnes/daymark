import { lstatSync, readFileSync } from 'node:fs';

export const publicFiles = {
  'index.html':'text/html; charset=utf-8',
  'app.js':'text/javascript; charset=utf-8',
  'solar.js':'text/javascript; charset=utf-8',
  'daymark.css':'text/css; charset=utf-8',
  'icon.svg':'image/svg+xml'
};

export function asset(name) {
  if (!Object.hasOwn(publicFiles,name)) throw new Error('Unsupported file');
  const url = new URL('./site/' + name,import.meta.url);
  if (!lstatSync(new URL('./site/',import.meta.url)).isDirectory() || !lstatSync(url).isFile()) {
    throw new Error('Expected ordinary source files');
  }
  return readFileSync(url);
}
