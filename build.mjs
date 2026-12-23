import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { asset, publicFiles } from './assets.mjs';
import { addDays, archiveStart, archiveMonths, compactDay, spots } from './site/solar.js';

const dist = fileURLToPath(new URL('./dist',import.meta.url));

// Only replace the build's own generated tree, never follow links.
function clearGenerated(target) {
  if (!existsSync(target)) return;
  if (!lstatSync(target).isDirectory()) throw new Error('Expected a build directory');
  for (const entry of readdirSync(target,{recursive:true,withFileTypes:true})) {
    const path = relative(target,join(entry.parentPath,entry.name)).replaceAll('\\','/');
    if (entry.isDirectory() && ['api','api/daylight'].includes(path)) continue;
    if (entry.isFile() && (Object.hasOwn(publicFiles,path) || /^api\/daylight\/20\d\d-\d\d\.json$/.test(path))) continue;
    throw new Error('Unrecognised entry in build output');
  }
  rmSync(target,{recursive:true});
}

export function build(target) {
  const files = Object.keys(publicFiles).map(name => [name,asset(name)]);
  clearGenerated(target);
  const folder = join(target,'api','daylight');
  mkdirSync(folder,{recursive:true});
  for (const [name,body] of files) writeFileSync(join(target,name),body,{flag:'wx'});
  const ids = spots.map(s => s.id);
  let date = archiveStart + '-01';
  let count = 0;
  for (let i = 0; i < archiveMonths; i++) {
    const month = date.slice(0,7);
    const days = [];
    while (date.startsWith(month)) {
      days.push(compactDay(date));
      count++;
      date = addDays(date,1);
    }
    writeFileSync(join(folder,month + '.json'),JSON.stringify({month,ids,days}) + '\n',{flag:'wx'});
  }
  return count;
}

if (import.meta.main) {
  console.log('Built 5 assets and ' + archiveMonths + ' months with ' + build(dist) + ' daily comparisons.');
}
