// Optional QA using a separately installed Playwright. All browser requests
// remain on loopback or use this test's in-memory route to the checked build.
const { strict: assert } = require('node:assert');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const pw = require('playwright');

async function exercise(browser,width,base,archive) {
  const page = await browser.newPage({
    viewport:{width,height:844}, timezoneId:'Asia/Tokyo', reducedMotion:'reduce'
  });
  const errors = [];
  const calls = [];
  page.on('pageerror',err => errors.push(err.message));
  page.on('console',msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.route('**/*',async route => {
    const url = route.request().url();
    if (!url.startsWith(base)) {
      errors.push('Unexpected external request');
      return route.abort();
    }
    const path = url.slice(base.length);
    if (path.startsWith('api/')) calls.push(path);
    if (!archive) return route.continue();
    if (!['','app.js','icon.svg','solar.js','daymark.css','api/daylight/2026-12.json'].includes(path)) {
      throw new Error('Unexpected asset path');
    }
    return route.fulfill({path:'dist/' + (path || 'index.html')});
  });
  await page.clock.setFixedTime(new Date('2026-12-23T07:20:00Z'));
  await page.goto(base);
  const field = id => page.locator('#' + id);
  await field('morning').click();
  assert.equal(await field('day').inputValue(),'2026-12-23');
  assert.deepEqual(calls,[]);
  await field('compare').press('Enter');
  await field('comparison').waitFor({state:'visible'});
  assert.deepEqual(calls,archive ? ['api/daylight/2026-12.json'] : ['api/daylight?date=2026-12-23']);
  assert.match(await field('report-status').textContent(),archive ? /monthly almanac/ : /Daymark API/);
  assert.equal(await page.locator('#spots tr').count(),7);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width);
  await page.locator('#spots button').first().click();
  assert.equal(await field('spot').inputValue(),'AAWGD');
  await field('day').fill('2026-11-01');
  await field('day').blur();
  assert.equal(await field('rise').textContent(),'6:49 am');
  if (archive) {
    await field('compare').click();
    await field('comparison').waitFor({state:'visible'});
    assert.match(await field('report-status').textContent(),/this device/);
    assert.equal(calls.length,1);
  }
  await field('today').click();
  await field('spot').selectOption('AATEW');
  const [download] = await Promise.all([page.waitForEvent('download'),field('save').click()]);
  assert.equal(download.suggestedFilename(),'daymark-2027-02-20.ics');
  assert.match(await readFile(await download.path(),'utf8'),/DTSTART:20270220T203000Z/);
  await field('jump').click();
  assert.equal(await field('day').inputValue(),'2027-02-20');
  await field('after').fill('18:00');
  assert.match(await field('match-label').textContent(),/NDT/);
  await field('theme').click();
  assert.deepEqual(errors,[]);
  await page.close();
}

(async () => {
  const { start } = await import('../server.mjs');
  const server = start(0);
  await once(server,'listening');
  try {
    for (const engine of ['chromium','webkit']) {
      const browser = await pw[engine].launch();
      try {
        for (const width of [320,390,829,1280]) {
          await exercise(browser,width,'http://127.0.0.1:' + server.address().port + '/',false);
          await exercise(browser,width,'https://example.invalid/daymark/',true);
          console.log(engine,width,'local server + release passed');
        }
      } finally { await browser.close(); }
    }
  } finally { server.close(); }
})();
