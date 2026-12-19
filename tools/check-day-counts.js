// Run with node tools/check-day-counts.js. Synthetic trips only.
const assert = require('node:assert/strict');
const {day, iso, countYear, nextStay} = require('../calculators/day-counts.js');
const schengen = require('../schengen-calculator/calc.js');
const uk = require('../uk-ilr-citizenship-calculator/calc.js');
const pair = (a,b) => [day(a),day(b)];

// Athens to Larnaca and back. Each travel day includes time in Greece.
const saturdays = ['2026-12-05', '2026-12-12'].map(date => pair(date, date));
assert.equal(saturdays[1][0] - saturdays[0][0] - 1, 6);
assert.equal(schengen.count(saturdays, day('2026-12-12')).used, 2);

// Guide examples. A new year and a change of country both keep past days.
const autumn = [pair('2026-10-01','2026-11-30')];
assert.equal(schengen.count(autumn, day('2027-01-01')).left, 29);
for (const [end, total] of [['2027-01-29',90],['2027-01-30',91]]) {
  const visit = [...autumn, pair('2027-01-01',end)];
  assert.equal(schengen.count(visit, day(end)).used, total);
}
const spainFrance = [pair('2027-01-01','2027-03-01'), pair('2027-03-02','2027-03-31')];
assert.equal(schengen.count(spainFrance, day('2027-03-31')).used, 90);
assert.equal(schengen.count([spainFrance[0],pair('2027-03-01','2027-03-31')], day('2027-03-31')).used, 90);
const fullStay = [pair('2026-10-03','2026-12-31')];
assert.equal(schengen.count(fullStay, day('2026-12-31')).used, 90);
assert.equal(iso(nextStay(fullStay, day('2027-01-01'), 1)), '2027-04-01');
assert.equal(iso(nextStay(fullStay, day('2027-01-01'), 90)), '2027-04-01');

assert.equal(day('2026-02-29'), null);
assert.equal(iso(day('2024-02-29')), '2024-02-29');
const april = [pair('2026-04-03','2026-04-07')];
assert.equal(countYear('uk',2025,april),3);
assert.equal(countYear('uk',2026,april),2);
assert.equal(countYear('uk',2026,[...april,...april]),2);
assert.equal(countYear('uk',2023,[pair('2023-04-06','2024-04-05')]),366);
assert.equal(countYear('uk',2026,[pair('2026-04-06','2026-10-05')]),183);
assert.equal(countYear('cy',2026,[pair('2025-12-28','2026-01-05')]),4);
assert.equal(countYear('cy',2026,[pair('2026-03-01','2026-03-11')]),10);
assert.equal(countYear('cy',2026,[pair('2026-03-01','2026-03-01')]),1);
assert.equal(countYear('cy',2026,[pair('2026-01-01','2026-03-02')]),60);
assert.equal(countYear('cy',2026,[pair('2026-03-10','2026-03-15'),pair('2026-03-01','2026-03-10')]),13);
assert.throws(() => countYear('cy',2026,[pair('2026-03-01','2026-03-10'),pair('2026-03-08','2026-03-12')]));

const winter = [pair('2026-01-01','2026-03-31')];
assert.equal(iso(nextStay(winter,day('2026-06-01'),14)),'2026-06-30');
assert.equal(nextStay([pair('2026-01-01','2026-04-01')],day('2026-06-01'),14),null);
assert.throws(() => nextStay(winter,day('2026-03-31'),7));
assert.throws(() => nextStay(winter,day('2026-05-01'),91));
assert.equal(nextStay(winter,day('2027-07-01'),90),day('2027-07-01'));
assert.equal(schengen.count([pair('2026-04-01','2026-04-05'),pair('2026-05-10','2026-05-29'),
  pair('2026-06-01','2026-06-30')],day('2026-06-30')).left,35);
const away = {};
for (let d=day('2025-12-21'); d<day('2026-01-04'); d++) away[d]=1;
assert.equal(uk.citizenship(away,day('2026-02-01'),5).total,14);

// Compare the planner's first fitting start with the original calculator
// on split stays, overlapping stays, leap years and rolling edges.
let seed = 7;
const random = n => (seed = seed*16807 % 2147483647) % n;
for (let j=0;j<120;j++) {
  const after = day('2024-03-01')+random(900);
  const length = 1+random(90);
  const trips = Array.from({length:4}, () => {
    const start = after-25-random(170);
    return [start, start+random(22)];
  });
  let expected = after;
  // For a continuous stay the total grows or holds steady, so its last
  // day is the strictest. Count that date independently for each start.
  for (; expected <= after+180; expected++) {
    const end = expected+length-1;
    if (!schengen.count([...trips,[expected,end]],end).over) break;
  }
  assert.equal(nextStay(trips,after,length),expected);
}
console.log('Calendar examples, tax boundaries and 120 return-date comparisons passed.');

// Map each visible day to the actual dated contribution, including the
// split UK April and Cyprus's two different same-day scenarios.
const {yearDays, monthDays} = require('../calculators/day-counts.js');
function calendar(kind, year, y, m, stays) {
  return monthDays(y, m-1, stays, yearDays(kind, year, stays), null);
}
const state = cells => cells.map(cell => cell.state);
assert.deepEqual(state(calendar('uk',2025,2026,4,april)).slice(2,7),
  ['counted','counted','counted','outside','outside']);
assert.deepEqual(state(calendar('uk',2026,2026,4,april)).slice(2,7),
  ['outside','outside','outside','counted','counted']);
const cyTrips = [pair('2026-03-01','2026-03-10'),pair('2026-03-10','2026-03-13'),pair('2026-03-17','2026-03-17')];
const mar = calendar('cy',2026,2026,3,cyTrips);
assert.equal(mar[9].state,'exit');
assert.equal(mar[12].state,'exit');
assert.equal(mar[16].state,'counted');
assert.equal(mar.filter(d => d.state==='counted').length,countYear('cy',2026,cyTrips));
const leap = calendar('cy',2024,2024,2,[pair('2024-02-28','2024-03-01')]);
assert.equal(leap.length,29);
assert.equal(leap[28].state,'counted');
assert.equal(calendar('uk',2025,2026,2,[]).length,28);
const plan = [nextStay(winter,day('2026-06-01'),14),day('2026-07-13')];
assert.equal(monthDays(2026,0,winter,null,plan).filter(d=>d.state==='counted').length,31);
assert.equal(monthDays(2026,5,winter,null,plan)[29].state,'plan');
assert.equal(monthDays(2026,6,winter,null,plan).filter(d=>d.state==='plan').length,13);
assert.equal(monthDays(2026,6,[],null,null).filter(d=>d.state).length,0);
console.log('Calendar highlights, year splits, leap days and planned stays passed.');

require('./check-us-days.js');
