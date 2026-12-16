// Local calendar arithmetic. One integer per civil date, independent of time zone and DST.
const DayCounts = (() => {
  const ms = 86400000;
  function iso(day) { return new Date(day * ms).toISOString().slice(0, 10); }
  function day(text) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const n = Date.parse(text + 'T00:00:00Z') / ms;
    return Number.isInteger(n) && iso(n) === text ? n : null;
  }

  // Ranges are inclusive. A pair of Cyprus stays which meet on a date
  // represents a departure and return that day, so the shared day is out.
  function yearDays(kind, year, stays) {
    const cy = kind === 'cy';
    const first = day(year + (cy ? '-01-01' : '-04-06'));
    const end = day((year + 1) + (cy ? '-01-01' : '-04-06'));
    const counted = new Set();
    const sorted = stays.slice().sort((a,b) => a[0] - b[0] || a[1] - b[1]);
    sorted.forEach(([start, finish], i) => {
      let lo = start;
      let hi = finish;
      if (cy) {
        const previous = sorted[i-1];
        if (previous && (start < previous[1] ||
            (start === previous[1] && (start === finish || previous[0] === previous[1])))) {
          throw new Error('These dates overlap or describe several moves on one day. Check the dates or combine duplicate stays.');
        }
        if (previous && start === previous[1]) lo++;
        if (start !== finish) hi--;
      }
      for (let d = Math.max(first, lo); d <= Math.min(end-1, hi); d++) counted.add(d);
    });
    return { first, end, counted };
  }

  function countYear(kind, year, stays) {
    return yearDays(kind, year, stays).counted.size;
  }

  // Project the same set used for the total. A marked Cyprus departure
  // and a stay outside the selected tax year must not look counted.
  function monthDays(year, month, stays, period, plan) {
    const start = Date.UTC(year,month,1) / ms;
    const end = Date.UTC(year,month+1,1) / ms;
    const cells = [];
    for (let date=start; date<end; date++) {
      const outside = period && (date < period.first || date >= period.end);
      const entered = stays.some(([a,b]) => a <= date && date <= b);
      let state = '';
      if (entered) {
        if (outside) state = 'outside';
        else if (period && !period.counted.has(date)) state = 'exit';
        else state = 'counted';
      } else if (plan && date >= plan[0] && date <= plan[1]) state = 'plan';
      cells.push({date, state, outside: Boolean(outside)});
    }
    return cells;
  }

  // Check every day of a proposed uninterrupted stay. Dates in the previous
  // 179 days can still count. Earlier stays are also checked for past excesses.
  function nextStay(stays, earliest, length) {
    const last = Math.max(...stays.map(pair => pair[1]));
    if (earliest <= last) throw new Error('Choose a return date after the end of your last stay.');
    if (!Number.isInteger(length) || length < 1 || length > 90) throw new Error('Enter a stay of 1 to 90 whole days.');
    const days = new Set();
    for (const [start, finish] of stays) {
      if (finish - start >= 90) return null;
      for (let d = start; d <= finish; d++) days.add(d);
    }
    const past = [...days].sort((a,b) => a-b);
    if (past.some((d,i) => i >= 90 && d - past[i-90] < 180)) return null;
    for (let start = earliest; start <= Math.max(earliest, last + 180); start++) {
      let old = past.filter(d => d >= start-179).length;
      let fits = true;
      for (let i=0; i<length; i++) {
        if (old + i + 1 > 90) { fits = false; break; }
        if (days.has(start + i - 179)) old--;
      }
      if (fits) return start;
    }
  }
  return { day, iso, countYear, yearDays, monthDays, nextStay };
})();
if (typeof module !== 'undefined') module.exports = DayCounts;
