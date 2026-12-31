// A shared trip travels whole after the # of the link. It is untrusted,
// forwardable text: no user ID, no lookup, nothing stored. Every field is
// bounded and checked, and the link must be in its one canonical form.
//
//   v1.<base64url of UTF-8 lines>
//   line 1  countries in trip order, two capital letters each (1 to 12)
//   line 2  first day: YYYYMM, or YYYYMMDD when the sender chose exact dates
//   line 3  days from the first to the last, 1 to 999. A trip with long holes says them after it: in "298~10:287"
//           nothing was recorded on the 287 days that follow the first 10. A hole is longer than 7 days and has
//           a recorded day before and after it; a second one follows after ";". The dates run across a hole;
//           no length and no day number counts it
//   line 4  the sender's first name, or empty
//   then    up to 24 stops in trip order: lat*100,lon*100,first,days,name
//           (first: the day of the trip the stay began, 1 for the first day; 0 when not shared)
// The whole link is at most 1400 characters after the #. A trip whose places do not
// fit is sent with fewer: the app leaves out the shortest stays, and never makes a
// link this reader refuses. A stored trip is not a link and has no such length.
const tripLink = (() => {
  // A stored trip may hold more places than a link has room for, and up to six photographs for each, forty in all.
  const limit = 1400, stopsLimit = 24, storedStops = 60, perPlace = 6, perTrip = 40, nameLimit = 24, labelLimit = 40;
  const words = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'’()&\/-]*$/u;
  const whole = (text, low, high) => {
    if (!/^-?(0|[1-9][0-9]*)$/.test(text) || text === '-0') return null;
    const value = Number(text);
    return value >= low && value <= high ? value : null;
  };
  const plain = (text, most) => text === text.trim() && !/ {2}/.test(text) &&
    [...text].length <= most && words.test(text);
  function region(code) {
    // ZZ is the standard's own code for no country at all.
    if (!/^[A-Z]{2}$/.test(code) || code === 'ZZ') return null;
    try {
      const name = new Intl.DisplayNames(['en'], {type: 'region', fallback: 'none'}).of(code);
      return name && name !== code ? name : null;
    } catch { return null; }
  }
  function lines(fragment) {
    if (typeof fragment !== 'string' || fragment.length > limit || !/^v1\.[A-Za-z0-9_-]+$/.test(fragment)) return null;
    try {
      const body = fragment.slice(3).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(body + '='.repeat((4 - body.length % 4) % 4));
      const text = new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(raw, c => c.charCodeAt(0)));
      return text.split('\n');
    } catch { return null; }
  }
  function decode(fragment) {
    const trip = parse(lines(fragment));
    if (!trip) return null;
    trip.fragment = fragment;
    // One spelling only: a link that does not rebuild to itself is refused.
    return encode(trip) === fragment ? trip : null;
  }
  // The trip's holes as line 3 says them, in order, or null.
  function gone(text, days) {
    const holes = [];
    let least = 1;
    for (const part of text.split(';')) {
      const [at, long, more] = part.split(':'), after = whole(at, least, days), size = whole(long, 8, days);
      if (after === null || size === null || more !== undefined || after + size >= days) return null;
      holes.push({after, days: size});
      least = after + size + 1;
    }
    return holes;
  }
  // How many of the trip's first `days` days count: those of its holes do not.
  const counted = (holes, days) => holes.reduce((sum, h) => sum - Math.min(h.days, Math.max(0, days - h.after)), days);
  // The trip's rows, from a link or from a stored record: the same bounds for both.
  function parse(rows, most = stopsLimit) {
    if (!rows || rows.length < 4 || rows.length > 4 + most) return null;
    const [codes, when, run, name, ...rest] = rows, [calendar, away, more] = run.split('~');
    if (!/^([A-Z]{2}){1,12}$/.test(codes)) return null;
    const countries = codes.match(/../g).map(code => ({code, name: region(code)}));
    if (countries.some(c => !c.name) || new Set(countries.map(c => c.code)).size !== countries.length) return null;
    if (!/^[0-9]{6}([0-9]{2})?$/.test(when)) return null;
    const year = Number(when.slice(0, 4)), month = Number(when.slice(4, 6)), day = when.length === 8 ? Number(when.slice(6)) : null;
    if (year < 1970 || year > 2100 || month < 1 || month > 12) return null;
    if (day !== null && (day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate())) return null;
    // `days` runs from the first to the last day, for the trip and for a stay; `length` leaves the holes out.
    const days = whole(calendar, 1, 999), holes = away === undefined ? [] : gone(away, days);
    if (days === null || holes === null || more !== undefined || (name !== '' && !plain(name, nameLimit))) return null;
    const length = counted(holes, days);
    const stops = [];
    let known = 0;
    for (const row of rest) {
      const parts = row.split(',');
      if (parts.length < 5) return null;
      const lat = whole(parts[0], -9000, 9000), lon = whole(parts[1], -18000, 18000), from = whole(parts[2], 0, 999), stay = whole(parts[3], 0, 999);
      const label = parts.slice(4).join(',');
      if (lat === null || lon === null || from === null || stay === null || !plain(label, labelLimit)) return null;
      // A stay that says when it began lies inside the trip. On a trip with a hole a stay's length depends on where it lies.
      if (from > 0 ? stay < 1 || from + stay - 1 > days : stay > (holes.length ? 0 : days)) return null;
      // Places come in the order of the trip: a stay never begins before the one named before it.
      if (from > 0 && from < known) return null;
      if (from > 0) known = from;
      stops.push({lat: lat / 100, lon: lon / 100, from, days: stay,
        length: from > 0 ? counted(holes, from + stay - 1) - counted(holes, from - 1) : stay, name: label});
    }
    return {countries, year, month, day, days, holes, length, name, stops, fragment: null};
  }
  function encode(trip) {
    const two = n => String(n).padStart(2, '0');
    const rows = [trip.countries.map(c => c.code).join(''),
      String(trip.year) + two(trip.month) + (trip.day ? two(trip.day) : ''),
      trip.days + (trip.holes.length ? '~' + trip.holes.map(h => h.after + ':' + h.days).join(';') : ''), trip.name || '',
      ...trip.stops.map(s => [Math.round(s.lat * 100), Math.round(s.lon * 100), s.from || 0, s.days, s.name].join(','))];
    const bytes = new TextEncoder().encode(rows.join('\n'));
    let raw = '';
    for (const b of bytes) raw += String.fromCharCode(b);
    return 'v1.' + btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const list = names => names.length < 2 ? names.join('') :
    names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  // The month alone, or the first to the last day when the sender chose dates.
  function dates(trip) {
    if (!trip.day) return months[trip.month - 1] + ' ' + trip.year;
    const first = new Date(Date.UTC(trip.year, trip.month - 1, trip.day)), last = new Date(first.getTime() + (trip.days - 1) * 86400000);
    const day = d => d.getUTCDate(), month = d => months[d.getUTCMonth()], year = d => d.getUTCFullYear();
    if (trip.days === 1) return day(first) + ' ' + month(first) + ' ' + year(first);
    if (year(first) !== year(last)) return day(first) + ' ' + month(first) + ' ' + year(first) + ' – ' + day(last) + ' ' + month(last) + ' ' + year(last);
    if (month(first) !== month(last)) return day(first) + ' ' + month(first) + ' – ' + day(last) + ' ' + month(last) + ' ' + year(last);
    return day(first) + '–' + day(last) + ' ' + month(first) + ' ' + year(first);
  }
  // The length of the line through the places, in kilometres.
  function distance(trip) {
    const rad = Math.PI / 180;
    let total = 0;
    for (let i = 1; i < trip.stops.length; i++) {
      const a = trip.stops[i - 1], b = trip.stops[i];
      const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
      total += 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
    }
    return total < 10 ? 0 : total < 100 ? Math.round(total / 5) * 5 : Math.round(total / 10) * 10;
  }
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const spelled = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  // When a stay was, as the sender shared it: "12–15 April", "Days 1–4", or nothing.
  // Never worked out from the lengths of the stays.
  function span(trip, stop) {
    if (!stop.from || !stop.days) return '';
    if (!trip.day) {
      // The day numbers leave the holes out, as the lengths do. A stay inside a hole has none.
      const before = counted(trip.holes, stop.from - 1), last = counted(trip.holes, stop.from + stop.days - 1);
      return last === before ? '' : last === before + 1 ? 'Day ' + last : 'Days ' + (before + 1) + '–' + last;
    }
    const first = new Date(Date.UTC(trip.year, trip.month - 1, trip.day + stop.from - 1)), last = new Date(first.getTime() + (stop.days - 1) * 86400000);
    const day = d => d.getUTCDate(), month = d => months[d.getUTCMonth()], year = d => d.getUTCFullYear();
    // A trip over a new year says which year each stay was in.
    const end = new Date(Date.UTC(trip.year, trip.month - 1, trip.day + trip.days - 1));
    const tail = trip.year !== year(end) ? ' ' + year(last) : '';
    if (stop.days === 1) return day(first) + ' ' + month(first) + tail;
    if (year(first) !== year(last)) return day(first) + ' ' + month(first) + ' ' + year(first) + ' – ' + day(last) + ' ' + month(last) + ' ' + year(last);
    return month(first) === month(last) ? day(first) + '–' + day(last) + ' ' + month(first) + tail
      : day(first) + ' ' + month(first) + ' – ' + day(last) + ' ' + month(last) + tail;
  }
  // "12–15 April · 4 days". A trip shared by its month says the days once: "Day 9", "Days 9–11".
  const stay = (trip, stop) => {
    const when = span(trip, stop);
    return when && !trip.day ? when : [when, stop.length ? count(stop.length, 'day', 'days') : ''].filter(Boolean).join(' · ');
  };
  // Runs of days that no shared place covers, in trip order. Known only when every place says when it was.
  // A hole is none of them: it is no part of the trip's length.
  function gaps(trip) {
    if (!trip.stops.length || trip.stops.some(s => !s.from || !s.days)) return [];
    const covered = new Set(), runs = [];
    for (const s of trip.stops) for (let d = s.from; d < s.from + s.days; d++) covered.add(d);
    for (const h of trip.holes) for (let d = h.after + 1; d <= h.after + h.days; d++) covered.add(d);
    for (let d = 1; d <= trip.days; d++) {
      if (covered.has(d)) continue;
      const last = runs[runs.length - 1];
      if (last && last.from + last.days === d) last.days++; else runs.push({from: d, days: 1});
    }
    return runs;
  }
  const placeKey = stop => stop.name + '|' + stop.lat + '|' + stop.lon;
  function words_(trip) {
    const names = trip.countries.map(c => c.name), many = names.length > 3;
    const where = many ? names.length + ' countries' : list(names), far = distance(trip);
    // A town visited twice is one place.
    const places = new Set(trip.stops.map(placeKey)).size;
    const way = trip.stops.map(s => s.name).filter((name, i, all) => name !== all[i - 1]);
    const made = {
      where,
      title: many ? (trip.name ? trip.name + '’s trip through ' + where : 'A trip through ' + where)
        : trip.name ? trip.name + '’s ' + where : 'A trip to ' + where,
      when: dates(trip),
      who: trip.name || 'your friend',
      flags: trip.countries.map(c => String.fromCodePoint(...[...c.code].map(l => 0x1F1E6 + l.charCodeAt(0) - 65))).join(' '),
      places,
      // Only for one country: "Maya’s third time in Portugal."
      visit: trip.visit && trip.countries.length === 1
        ? (trip.name ? trip.name + '’s ' : 'The sender’s ') + (spelled[trip.visit] || ordinal(trip.visit)) + ' time in ' + where + '.' : '',
      firsts: (trip.stops || []).some(s => s.first)
        ? 'First time in ' + list([...new Set(trip.stops.filter(s => s.first).map(s => s.name))]) + '.' : '',
      // "Lisbon → Sintra → Porto → Guimarães"
      route: way.length < 2 ? '' : way.length <= 4 ? way.join(' → ') : way.slice(0, 3).join(' → ') + ' → +' + (way.length - 3) + ' more'
    };
    made.history = [made.visit, made.firsts].filter(Boolean).join(' ');
    // On the card over the map there is room for a few names only.
    const fresh = [...new Set(trip.stops.filter(s => s.first).map(s => s.name))];
    made.brief = [made.visit, fresh.length > 3 ? 'First time in ' + fresh.length + ' places.' : made.firsts].filter(Boolean).join(' ');
    // A title that counts the countries leaves their names to be written out.
    made.countries = many ? list(names) : '';
    // The distance is only ever said with what it measures.
    made.km = far;
    made.far = far ? 'About ' + far.toLocaleString('en-GB') + ' km in a straight line between stops.' : '';
    made.line = [count(trip.length, 'day', 'days'), places ? count(places, 'place', 'places') : ''].filter(Boolean).join(' · ');
    return made;
  }
  // A stored trip (one with photos and the sender's words) is untrusted too:
  // the same limits, words shown as plain text only, and photographs only
  // from the address the caller allows.
  const said = (text, most) => typeof text === 'string' && text.length <= most && !/[\u0000-\u001f\u007f]/.test(text) && text === text.trim();
  function stored(record, allowed) {
    try {
      // Every field is looked at as what it is before it is used: no text where a number belongs,
      // and nothing but text where words belong. A field that may be left out is left out or is right.
      const text = v => typeof v === 'string', count = v => Number.isInteger(v) && v >= 0 && v <= 999;
      const maybe = (v, most) => v === undefined || (text(v) && said(v, most));
      // A photograph may have a small copy of itself, for the map and the cards. A small copy that is the
      // photograph itself is no small copy. Every photograph has a name of its own (`id`) that stays the same
      // when its address changes: the name its file was given, or else its address. Its small copy has one too (`smallId`).
      // Three things the app may say of a photograph, for the film. One that is not there, or is not right, is left out,
      // and the trip is read as if it had never been said: `k`, 0 to 3, how much time it deserves; `f`, [x, y] in
      // hundredths of its width and height, the point that is kept in view; `m`, which photograph it is cut next to, by
      // its place among all photographs of the trip, counted from 0.
      const within = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
      const hints = p => ({...(within(p.k, 3) ? {k: p.k} : {}), ...(Array.isArray(p.f) && p.f.length === 2 && p.f.every(v => Number.isFinite(v) && v >= 0 && v <= 100) ? {f: [p.f[0], p.f[1]]} : {}),
        ...(within(p.m, 999) ? {m: p.m} : {})});
      const picture = p => p && typeof p === 'object' && text(p.src) && allowed(p.src) && Number.isInteger(p.w) && Number.isInteger(p.h) &&
        p.w > 0 && p.h > 0 && p.w <= 4096 && p.h <= 4096 && maybe(p.line, 140) && (p.small === undefined || (text(p.small) && allowed(p.small))) &&
        (p.id === undefined || (text(p.id) && p.id.length > 0 && p.id.length <= 128)) &&
        (p.smallId === undefined || (text(p.smallId) && p.smallId.length > 0 && p.smallId.length <= 128))
        ? {id: p.id || p.src, src: p.src, w: p.w, h: p.h, line: p.line || '', ...hints(p), ...(p.small && p.small !== p.src ? {small: p.small, smallId: p.smallId || p.small} : {})} : null;
      if (!Array.isArray(record.countries) || !record.countries.every(c => text(c) && /^[A-Z]{2}$/.test(c)) || !text(record.when) || !count(record.days) ||
          !(record.holes === undefined || text(record.holes)) || !(record.name === undefined || text(record.name)) || !Array.isArray(record.stops)) return null;
      if (!maybe(record.line, 280) || !(record.cover === undefined || record.cover === null || (typeof record.cover === 'object' && text(record.cover.src)))) return null;
      for (const s of record.stops) {
        // Where a place is, is checked as it was written, before it is rounded.
        if (!s || typeof s !== 'object' || !Number.isFinite(s.lat) || !Number.isFinite(s.lon) || Math.abs(s.lat) > 90 || Math.abs(s.lon) > 180 ||
            !text(s.name) || !count(s.days) || !(s.from === undefined || count(s.from)) || !plain(s.name, labelLimit) ||
            !maybe(s.line, 280) || !(s.photos === undefined || Array.isArray(s.photos)) || !(s.first === undefined || typeof s.first === 'boolean')) return null;
      }
      // The trip's holes, when it has any, are said as in a link, in a field of their own.
      const trip = parse([record.countries.join(''), record.when, record.days + (record.holes === undefined ? '' : '~' + record.holes), record.name || '',
        ...record.stops.map(s => [Math.round(s.lat * 100), Math.round(s.lon * 100), s.from || 0, s.days, s.name].join(','))], storedStops);
      if (!trip || record.stops.length !== trip.stops.length) return null;
      trip.kept = true;
      trip.line = record.line || '';
      if (!said(trip.line, 280)) return null;
      const all = [];
      for (const [i, stop] of record.stops.entries()) {
        const line = stop.line || '', photos = (stop.photos || []).map(picture);
        if (!said(line, 280) || photos.includes(null)) return null;
        all.push(...photos);
        Object.assign(trip.stops[i], {line, photos, first: stop.first === true});
      }
      // Each address once.
      if (new Set(all.map(p => p.src)).size !== all.length) return null;
      // Reserve the chosen cover first, then take one per stay per round.
      // Return visits draw from the same allowance without merging their dates.
      const chosen = record.cover ? all.find(p => p.src === record.cover.src) : all[0];
      if (record.cover && !chosen) return null;
      const kept = new Set(), used = new Map();
      const take = (stop, photo) => {
        if (!photo || kept.has(photo) || kept.size >= perTrip) return;
        const key = placeKey(stop), count = used.get(key) || 0;
        if (count >= perPlace) return;
        kept.add(photo);
        used.set(key, count + 1);
      };
      if (chosen) take(trip.stops.find(stop => stop.photos.includes(chosen)), chosen);
      for (let round = 0; round < perPlace; round++) {
        for (const stop of trip.stops) take(stop, stop.photos[round]);
      }
      for (const photo of all) {
        const other = photo.m === undefined ? null : all[photo.m];
        delete photo.m;
        if (other && other !== photo && kept.has(other)) photo.beside = other.id;
      }
      for (const stop of trip.stops) stop.photos = stop.photos.filter(photo => kept.has(photo));
      trip.cover = trip.stops.flatMap(stop => stop.photos).find(photo => photo === chosen) || null;
      trip.chosenCover = Boolean(record.cover);
      trip.photos = kept.size;
      trip.trimmed = kept.size < all.length;
      // What only the sender's own history knows: which visit this was.
      if (record.visit !== undefined && !(Number.isInteger(record.visit) && record.visit >= 1 && record.visit <= 99)) return null;
      trip.visit = record.visit || 0;
      // A reference for a report: it names the record without being its address. Every stored trip has one.
      if (!(typeof record.ref === 'string' && /^[A-Z0-9]{6,12}$/.test(record.ref))) return null;
      trip.ref = record.ref;
      // The sender's own figures: the same text as after "#v2." in a comparison invitation. The comparison's own reader
      // checks it; here it is only kept when it can be one.
      trip.compare = typeof record.compare === 'string' && /^[A-Za-z0-9_-]{1,1397}$/.test(record.compare) ? record.compare : '';
      // What a change of the photographs' addresses goes by: the record's own version, and whether every
      // photograph is named by the mark of its contents. Both are the reader's word, never the sender's text.
      trip.version = typeof record.version === 'string' && record.version.length <= 128 ? record.version : '';
      trip.sure = record.sure !== false;
      return trip;
    } catch { return null; }
  }
  // ---- A stored trip as iCloud gives it (CloudKit Web Services, records/lookup): one record named by the link,
  // with the trip as text and its photographs as files. Gives the record for stored() to check, null when the
  // trip was withdrawn, and throws when the answer is not about this trip (the page then offers to try again).
  function cloud(answer, id) {
    const entry = answer && Array.isArray(answer.records) ? answer.records[0] : null;
    if (!entry || entry.recordName !== id) throw new Error('not this trip');
    if (entry.serverErrorCode === 'NOT_FOUND' || entry.deleted === true) return null;
    if (entry.serverErrorCode || !entry.fields) throw new Error(entry.serverErrorCode || 'no fields');
    const text = entry.fields.trip && entry.fields.trip.value, field = entry.fields.photos;
    const files = field && field.value !== undefined ? field.value : [];
    if (typeof text !== 'string' || text.length > 60000 || !Array.isArray(files)) return {};
    let record;
    try { record = JSON.parse(text); } catch { return {}; }
    if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
    // A photograph is named by its place among the files, never by an address written in the text.
    const address = n => Number.isInteger(n) && files[n] && typeof files[n].downloadURL === 'string' ? files[n].downloadURL.replace('${f}', 'photo.jpg') : '';
    // Only what a photograph may say is taken over, and both of its addresses come from the files and nowhere else.
    // A photograph's own name is the mark iCloud keeps of its file's contents, which a new address does not
    // change; a file without one is named by its place among the files.
    // A place among the files says nothing of what the file holds: `sure` is false once any photograph has no mark.
    let sure = true;
    const named = n => {
      const mark = Number.isInteger(n) && files[n] && typeof files[n].fileChecksum === 'string' && files[n].fileChecksum.length <= 120 && files[n].fileChecksum;
      if (!mark) sure = false;
      return mark || 'file ' + n;
    };
    const picture = p => {
      if (!p || typeof p !== 'object' || Array.isArray(p)) return p;
      const made = {id: named(p.at), src: address(p.at), w: p.w, h: p.h};
      for (const key of ['line', 'k', 'f', 'm']) if (p[key] !== undefined) made[key] = p[key];
      // A small copy is another file than the photograph, with a name of its own: it can change, or go, while the
      // photograph stays.
      if (p.st !== undefined && p.st !== p.at) { made.small = address(p.st); made.smallId = named(p.st); }
      return made;
    };
    if (Array.isArray(record.stops)) record.stops = record.stops.map(s => s && typeof s === 'object' && Array.isArray(s.photos) ? {...s, photos: s.photos.map(picture)} : s);
    if (record.cover) record.cover = picture(record.cover);
    // The record's version as iCloud keeps it: it changes whenever the sender's trip is stored again.
    record.version = typeof entry.recordChangeTag === 'string' ? entry.recordChangeTag : '';
    record.sure = sure;
    return record;
  }
  // The photographs of a stored trip come from iCloud's file servers and from nowhere else.
  const held = src => {
    try {
      const u = new URL(src);
      // One of iCloud's file servers, by name, on the usual port: what the page's own rules allow, and no more.
      return u.protocol === 'https:' && !u.username && !u.password && !u.port && /^([a-z0-9-]+\.)+icloud-content\.com$/.test(u.hostname);
    } catch { return false; }
  };
  return {decode, encode, stored, cloud, held, words: words_, list, span, stay, gaps};
})();
if (typeof module !== 'undefined') module.exports = tripLink;
