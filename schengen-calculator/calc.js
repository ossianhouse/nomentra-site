/* Schengen 90/180 calculator. Runs in the browser only: nothing is sent or stored.
   Rule counted (Regulation (EU) 2016/399, Article 6): no more than 90 days in any 180-day period,
   looking at the 180-day period preceding each day of stay; the day of entry and the day of exit
   both count as days of stay. Same definition as the app's Schengen 90/180 tracker. */
var Schengen = (function () {
  var DAY = 86400000;
  function toDay(text) {            // "2026-11-28" -> whole days since 1 Jan 1970 (UTC), or null
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || "");
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return Math.round(t / DAY);
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function label(day, withYear) {
    var d = new Date(day * DAY);
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + (withYear ? " " + d.getUTCFullYear() : "");
  }
  function year(day) { return new Date(day * DAY).getUTCFullYear(); }
  function presence(stays) {        // stays: [[entryDay, exitDay], ...] -> set of days, overlaps counted once
    var set = {};
    stays.forEach(function (s) { for (var d = s[0]; d <= s[1]; d++) set[d] = true; });
    return set;
  }
  function used(set, day) {         // days of stay in the 180 days ending on `day`, that day included
    var n = 0;
    for (var d = day - 179; d <= day; d++) if (set[d]) n++;
    return n;
  }
  function countSet(set, day) {   // set: { dayNumber: true, ... } of days of stay
    var n = used(set, day);
    var result = { used: n, left: Math.max(0, 90 - n), over: Math.max(0, n - 90), from: day - 179, to: day, day90: null };
    // Counting forward: in the Schengen area every day from `day` on. The last day that still keeps the count at 90 or under.
    var forward = {}; for (var k in set) if (set[k]) forward[k] = true;
    var last = null;
    for (var d = day; d <= day + 400; d++) {
      forward[d] = true;
      if (used(forward, d) > 90) break;
      last = d;
    }
    result.day90 = last;
    return result;
  }
  function count(stays, day) { return countSet(presence(stays), day); }
  function parts(day) { var d = new Date(day * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: (d.getUTCDay() + 6) % 7 }; }  // w: 0 = Monday
  function fromParts(y, m, d) { return Math.round(Date.UTC(y, m, d) / DAY); }
  return { toDay: toDay, label: label, year: year, count: count, countSet: countSet, parts: parts, fromParts: fromParts, MONTHS: MONTHS };
})();
if (typeof module !== "undefined") module.exports = Schengen;
