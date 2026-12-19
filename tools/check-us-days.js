// Only synthetic examples. Run with node tools/check-us-days.js.
'use strict';
const assert = require('node:assert/strict');
const {day} = require('../calculators/day-counts.js');
const {years, taxPeriod, tax, fraction, admission, todayISO} = require('../calculators/us-days.js');

const dec = '2026-12-31';
assert.deepEqual(years(dec), [2026, 2025]);
assert.deepEqual(years('2027-01-01'), [2027, 2026]);
assert.deepEqual(years('2028-01-01'), [2028, 2027]);
assert.equal(tax(2026,['365','0','0'],false,'2027-01-01').sixths,2190);
assert.equal(tax(2027,['2','0','0'],false,'2027-01-01').sixths,null);
assert.equal(tax(2028,['366','0','0'],true,'2028-01-01').sixths,2196);
assert.throws(()=>tax(2025,['1','1','1'],false,'2027-01-01'));
const december=taxPeriod(dec,0);
assert.equal(december.year,2026);
assert.equal(taxPeriod(dec,2026,december).clear,false);
assert.equal(taxPeriod(dec,2025,december).clear,true);
const january=taxPeriod('2027-01-01',2026,december);
assert.equal(january.clear,true);
assert.equal(january.year,2027);
assert.equal(taxPeriod('2027-01-01',2026,january).clear,true);
assert.equal(taxPeriod('2027-01-02',2027,january).clear,false);
const cases = [
  [[120,120,120], 1080, true, false],
  [[123,120,119], 1097, true, false],
  [[123,120,120], 1098, true, true],
  [[30,300,318], 1098, false, true],
  [[31,300,312], 1098, true, true],
  // The same pair as LT08USFederalTaxPresenceTests.immediateExactCountsAndIndependentTargets.
  [[120,150,77], 1097, true, false],
  [[120,150,78], 1098, true, true],
  [[0,0,0], 0, false, false]
];
for (const [numbers, total, first, second] of cases) {
  const result = tax(2026, numbers.map(String), false, dec);
  assert.deepEqual(result.parts.map(p=>p.sixths), numbers.map((n,i)=>n*[6,2,1][i]));
  assert.deepEqual([result.sixths,result.minimum,result.weighted], [total,first,second]);
}
assert.equal(fraction(1097),'182⅚');
assert.equal(fraction(1098),'183');
assert.equal(fraction(2),'⅓');
const current = (input,estimate=false) => tax(2026,input,estimate,'2026-01-01');
assert.equal(current(['1','0','0']).sixths,6);
assert.equal(current(['2','0','0']).sixths,null);
assert.equal(current(['2','0','0'],true).estimate,true);
assert.equal(current(['365','0','366'],true).sixths,2556);
for (const bad of ['366','-1','0.5','1e2','+3','12 days','99999999999999']) {
  const result = current([bad,'0','0'],true);
  assert.equal(result.sixths,null);
  assert.ok(result.parts[0].error);
}
assert.equal(current(['','10','0']).minimum,null);
assert.equal(current(['0','','0']).weighted,null);
assert.equal(current(['0','0','0']).weighted,false);
assert.equal(current(['1','366','0']).sixths,null);
assert.equal(tax(2025,['365','366','365'],false,'2026-01-01').sixths,3287);
assert.equal(tax(2025,['365','366','366'],false,'2026-01-01').sixths,null);
assert.throws(()=>tax(2027,['0','0','0'],false,dec));
assert.deepEqual(tax(2025,['0','0','0'],true,'2026-01-01').parts.map(p=>p.year),[2025,2024,2023]);
assert.equal(tax(2025,['0','0','0'],true,'2026-01-01').estimate,false);
for(let a=0;a<=365;a++) {
  for(const b of [0,1,120,300,365]) {
    const c = Math.min(366, Math.max(0,1098-6*a-2*b));
    for (const d of [Math.max(0,c-1),c,Math.min(366,c+1)]) {
      const r=tax(2026,[a,b,d].map(String),false,dec);
      assert.equal(r.weighted, (183-a)*6 <= 2*b+d);
      assert.equal(r.minimum, a>=31);
    }
  }
}
const compare=(end,depart='',mode='date')=>admission(mode,end,depart,'2026-03-13');
assert.deepEqual(compare('2026-03-15','2026-03-17'),{remaining:2,offset:2});
assert.equal(compare('2026-03-15','2026-03-14').offset,-1);
assert.equal(compare('2026-03-15','2026-03-15').offset,0);
assert.equal(compare('2026-03-15','2026-03-16').offset,1);
assert.equal(compare('2026-03-13').remaining,0);
assert.equal(compare('2026-03-12').remaining,-1);
assert.equal(compare('2026-03-14').offset,null);
assert.equal(compare('2024-02-28','2024-03-01').offset,2);
assert.equal(compare('2026-03-15','2026-03-16','ds'),null);
assert.equal(compare('','2026-03-17'),null);
assert.equal(compare('2026-02-29'),null);
assert.equal(compare('2026-03-15','2026-02-29'),null);
for (const early of ['0000-01-01','0002-03-15','0020-03-15','0202-03-15','1999-12-31']) {
  assert.equal(compare(early),null);
  assert.equal(compare('2026-03-15',early),null);
}
assert.equal(compare('2000-01-01','2000-01-02').offset,1);
for(const zone of ['America/Los_Angeles','Pacific/Kiritimati','Europe/Berlin']) {
  const saved=process.env.TZ;
  try {
    process.env.TZ=zone;
    const before=todayISO(new Date(2025,11,31,23,59));
    const after=todayISO(new Date(2026,0,1,0,0));
    assert.equal(before,'2025-12-31');
    assert.equal(after,'2026-01-01');
    assert.equal(day(after)-day(before),1);
    assert.equal(admission('date',after,'',before).remaining,1);
    assert.equal(admission('date',after,'',after).remaining,0);
  } finally { if(saved===undefined) delete process.env.TZ; else process.env.TZ=saved; }
}
console.log('US checks passed: tax thresholds, iPhone parity, annual rollover, estimates, leap years, incomplete years, I-94 dates, D/S and local midnight.');
