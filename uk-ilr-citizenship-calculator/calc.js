/* UK settlement (ILR) and British citizenship absence counts. Runs in the browser only: nothing is sent or stored.
   Same definitions as the app's trackers (Nomentra 1.0.3, RulePresetCatalog.ukSettlementAbsences and .ukCitizenship):
   - a counted day is a whole day outside the UK: the day you leave and the day you come back are not counted;
   - "N years ending on the application date" runs from the day after the application date, moved N years
     earlier, to the application date, both included. When that day is 29 February and N years earlier is
     a common year, the period starts on 1 March;
   - settlement (ILR): the most whole days away in any 12 months that lie inside the 5 years, at most 180.
     For each end day E inside the 5 years, the 12 months are the 1-year period ending on E (as above); when
     that period starts on a 1 March that follows a 29 February, the 12 months from that 29 February to E are
     read too. A tie keeps the earlier 12 months;
   - citizenship: whole days away in the 5 years (spouse or civil partner: 3) at most 450 (270), in the last
     12 months at most 90, and in the UK on the first day of the 5 (3) years. */
var UK = (function () {
  var DAY = 86400000;
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function toDay(text) {            // "2026-11-28" -> whole days since 1 Jan 1970 (UTC), or null
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return Math.round(t / DAY);
  }
  function parts(day) { var d = new Date(day * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: (d.getUTCDay() + 6) % 7 }; }  // w: 0 = Monday
  function fromParts(y, m, d) { return Math.round(Date.UTC(y, m, d) / DAY); }   // Date.UTC turns 29 Feb of a common year into 1 Mar
  function label(day, withYear) { var p = parts(day); return p.d + " " + MONTHS[p.m] + (withYear ? " " + p.y : ""); }
  function yearsThrough(n, anchor) { var p = parts(anchor + 1); return [fromParts(p.y - n, p.m, p.d), anchor]; }
  function countIn(away, lo, hi) { var n = 0; for (var d = lo; d <= hi; d++) if (away[d] === 1) n++; return n; }

  // away: { dayNumber: 1 } for a whole day outside the UK (other values are travel days and are not counted)
  function settlement(away, anchor) {
    var period = yearsThrough(5, anchor), lo = period[0], pre = {}, run = 0, best = null;
    pre[lo - 1] = 0;
    for (var d = lo; d <= anchor; d++) { if (away[d] === 1) run++; pre[d] = run; }
    for (var e = lo; e <= anchor; e++) {
      var s = yearsThrough(1, e)[0];
      if (s < lo) continue;
      var starts = [s], ps = parts(s);
      if (ps.m === 2 && ps.d === 1) { var leap = s - 1, pl = parts(leap); if (pl.m === 1 && pl.d === 29 && leap >= lo) starts.push(leap); }
      for (var i = 0; i < starts.length; i++) {
        var n = pre[e] - pre[starts[i] - 1];
        if (!best || n > best.days) best = { days: n, from: starts[i], to: e };
      }
    }
    return { days: best.days, from: best.from, to: best.to, limit: 180, period: period };
  }
  function citizenship(away, anchor, years) {
    var period = yearsThrough(years, anchor), last = yearsThrough(1, anchor);
    return { total: countIn(away, period[0], anchor), limit: years === 5 ? 450 : 270,
             last12: countIn(away, last[0], anchor), startDay: period[0], inUKOnStart: away[period[0]] !== 1,
             period: period, lastPeriod: last };
  }
  function yearRows(anchor, years) {   // the 12-month periods of the 5 (3) years, the latest first
    var rows = [], end = anchor;
    for (var k = 0; k < years; k++) { var w = yearsThrough(1, end); rows.push(w); end = w[0] - 1; }
    return rows;
  }
  return { toDay: toDay, parts: parts, fromParts: fromParts, label: label, yearsThrough: yearsThrough, countIn: countIn,
           settlement: settlement, citizenship: citizenship, yearRows: yearRows, MONTHS: MONTHS };
})();
if (typeof module !== "undefined") module.exports = UK;
