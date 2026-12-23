import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, almanac, calendar, clockMinute, findSession, isoDay, maxDate, minute,
  searchSpan, session, spots, validDate
} from '../site/solar.js';

// USNO one-day rise/set data, 2026-12-23. Reproduction URL format in README.
// Local times include the Newfoundland offset applicable on each date.
const examples = [
  ['AATEW','2026-12-23','07:11 07:47 12:00 16:13 16:49'],
  ['AAYZY','2026-06-21','04:22 05:03 13:02 21:02 21:42'],
  ['AARVY','2026-03-08','06:58 07:29 13:13 18:58 19:28'],
  ['AAWGD','2026-11-01','06:17 06:49 11:50 16:51 17:23'],
  ['ABAUE','2028-02-29','06:14 06:45 12:16 17:47 18:18'],
  ['AATEW','2027-02-20','06:27 06:58 12:14 17:32 18:03'],
  ['AAXRG','2026-10-18','06:53 07:24 12:46 18:08 18:39']
];
for (const [id,date,expected] of examples) {
  test('USNO reference at ' + id + ' on ' + date, () => {
    const events = almanac(date, spots.find(place => place.id === id));
    const times = expected.split(' ');
    for (const [i,field] of ['dawn','rise','noon','set','dusk'].entries()) {
      const [h,m] = times[i].split(':').map(Number);
      assert.equal(isoDay(events[field]),date);
      assert.ok(Math.abs(clockMinute(events[field]) - (h * 60 + m)) <= 1, field);
    }
  });
}

const here = spots[0];
const winter = '2026-12-23';
const then = Date.parse('2026-12-23T12:00Z');
const afterWork = { after: 17 * 60, duration: 30, mode:'daylight' };

test('NL calendar date follows local midnight and both offset changes', () => {
  assert.equal(isoDay(Date.parse('2026-01-01T03:29Z')),'2025-12-31');
  assert.equal(isoDay(Date.parse('2026-01-01T03:30Z')),'2026-01-01');
  assert.equal(isoDay(Date.parse('2026-06-01T02:30Z')),'2026-06-01');
  assert.equal(addDays('2028-02-28',1),'2028-02-29');
  assert.equal(addDays('2026-11-01',-1),'2026-10-31');
  for (const key of ['2026-02-29','2025-13-04','2100-01-01','20260816','']) {
    assert.equal(validDate(key),false);
  }
  assert.throws(() => almanac(winter,{lat:88,lon:0}), RangeError);
});

test('every location has ordered crossings and plausible duration through the year', () => {
  for (const spot of spots) {
    for (let i = 0; i < 366; i++) {
      const d = almanac(addDays('2028-01-01',i),spot);
      const points = [d.dawn,d.rise,d.morningEnd,d.noon,d.eveningStart,d.set,d.dusk];
      assert.ok(points.every((x,j) => j === 0 || x > points[j-1]));
      assert.ok(d.length > 8 * 60 && d.length < 16.5 * 60);
      assert.ok(d.riseAz > 45 && d.riseAz < 135 && d.setAz > 225 && d.setAz < 315);
    }
  }
});

test('partial first and last minutes are excluded even if the display rounds up', () => {
  const noon = Date.parse('2026-12-23T15:30Z');
  const base = noon - 720 * minute;
  const rise = noon + 10_000;
  const set = noon + 31 * minute - 10_000;
  const request = { ...afterWork, after:0 };
  assert.equal(session({base,exact:{rise,set}},request,then),null);
  const fit = session({base,exact:{rise,set:set+10_000}},request,then);
  assert.equal(fit.from,noon + minute);
  assert.equal(fit.until,noon + 31 * minute);
});

test('first 30-minute daylight window after 5pm crosses winter into February', () => {
  const fit = findSession(winter,here,afterWork,then);
  assert.equal(fit.sun.date,'2027-02-20');
  assert.equal(fit.from,Date.parse('2027-02-20T20:30Z'));
  assert.equal(fit.until,Date.parse('2027-02-20T21:00Z'));
  assert.equal(findSession(winter,here,{...afterWork,mode:'am'},then),null);
});

test('elapsed minutes, DST and the end of the supported range bound searches', () => {
  const fit = findSession('2020-01-01',here,{...afterWork,after:0},then + 25_000);
  assert.equal(fit.from,then + minute);
  const sunday = findSession('2026-03-07',here,{...afterWork,after:18*60},Date.parse('2026-03-06T12:00Z'));
  assert.equal(sunday.from,Date.parse('2026-03-08T20:30Z'));
  assert.equal(searchSpan('2099-12-30',then).last,maxDate);
  assert.equal(findSession(maxDate,here,afterWork,then),null);
  assert.equal(findSession(winter,here,afterWork,Date.parse('2100-01-02T12:00Z')),null);
  assert.throws(() => findSession(winter,here,{...afterWork,duration:-1},then),RangeError);
});

test('morning and evening exports use whole minutes inside the golden interval', () => {
  for (const mode of ['am','pm']) {
    const fit = findSession('2027-06-21',here,{ ...afterWork,mode,after:0 },then);
    const raw = fit.sun.exact;
    assert.ok(fit.from >= (mode === 'am' ? raw.rise : raw.eveningStart));
    assert.ok(fit.until <= (mode === 'am' ? raw.morningEnd : raw.set));
    assert.equal(fit.until - fit.from,30 * minute);
    assert.equal(fit.from % minute,0);
  }
});

test('calendar event uses unambiguous UTC, CRLF, a stable UID and short UTF-8 lines', () => {
  const fit = findSession(winter,here,afterWork,then);
  const ics = calendar(fit,then);
  assert.match(ics,/^BEGIN:VCALENDAR\r\nVERSION:2.0\r\n/);
  assert.match(ics,/DTSTART:20270220T203000Z\r\nDTEND:20270220T210000Z/);
  assert.match(ics,/END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  assert.equal(ics.match(/UID:[^\r]+/)[0],calendar(fit,then+minute).match(/UID:[^\r]+/)[0]);
  for (const spot of spots) {
    const entry = calendar(findSession('2027-07-01',spot,afterWork,then),then);
    assert.ok(entry.includes('LOCATION:' + spot.name + '\\, Newfoundland and Labrador'));
    assert.doesNotMatch(entry,/ATTENDEE|ORGANIZER|VALARM|URL:/);
    for (const line of entry.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  }
});
