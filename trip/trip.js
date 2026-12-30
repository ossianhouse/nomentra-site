(() => {
  const $ = id => document.getElementById(id);
  const make = (name, className, text) => {
    const made = document.createElement(name);
    if (className) made.className = className;
    if (text !== undefined) made.textContent = text;
    return made;
  };
  // The trip stays in the address, so Share and a bookmark keep it.
  // Another link opened in this tab is another trip.
  const hash = location.hash.slice(1);
  addEventListener('hashchange', () => location.reload());
  // A stored trip brought back from the browser's memory is asked for again: it may have been withdrawn.
  addEventListener('pageshow', event => { if (event.persisted && /^t1\./.test(hash)) location.reload(); });
  const notice = id => { for (const name of ['none', 'invalid', 'loading', 'failed', 'gone']) $(name).hidden = name !== id; };

  // A link either carries the whole trip (v1.) or names a stored one (t1.),
  // which holds the photographs and the sender's words. In a preview the
  // stored trips are the samples; on the website they are read from the
  // sender's shared record in iCloud (cloud-token.js says where). A record
  // that is not there was withdrawn; a reader that fails says so and can be
  // tried again.
  const record = async id => {
    const samples = typeof tripSamples === 'undefined' ? null : tripSamples;
    if (samples && Object.hasOwn(samples, id)) return samples[id];
    // The sender's shared record: one lookup by its name in the app's public iCloud database. It is asked for
    // without cookies and without this page's address; nothing but the record's name is sent.
    const cloud = typeof tripCloud === 'undefined' ? null : tripCloud;
    // With nowhere to ask, the trip cannot be read: that is not the same as a trip withdrawn.
    if (!cloud || !cloud.container || !cloud.environment || !cloud.token) throw new Error('no reader');
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 15000);
    try {
      const answer = await fetch('https://api.apple-cloudkit.com/database/1/' + encodeURIComponent(cloud.container) + '/' + encodeURIComponent(cloud.environment) +
        '/public/records/lookup?ckAPIToken=' + encodeURIComponent(cloud.token),
        {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: JSON.stringify({records: [{recordName: id}]}),
          credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: stop.signal});
      // Only a full answer is read as the trip: anything else is a reader that failed, and can be tried again.
      if (answer.status !== 200) throw new Error('lookup ' + answer.status);
      const body = await answer.json();
      if (!body || !Array.isArray(body.records)) throw new Error('lookup without records');
      return tripLink.cloud(body, id);
    } finally { clearTimeout(late); }
  };
  const ours = src => /^photos\/[a-z0-9-]+\.jpg$/.test(src) || tripLink.held(src);
  let shown = false, opening = false, gone = false, renewFrom = null, halt = null, checked = Date.now();
  const storedId = /^t1\.[A-Za-z0-9_-]{6,64}$/.test(hash) ? hash.slice(3) : '', plainTitle = document.title;
  // Every later look at a stored trip goes through here, whoever asks: the tab come back to, a photograph tried
  // again, the print. A trip that was withdrawn is taken off the page at once, with whatever was open over it,
  // and the page says so. A reader that fails changes nothing: the trip on the page stays.
  // The answer says which it is: the trip as it stands now ('here'), a trip withdrawn ('gone'), or a reader that
  // could not say ('failed').
  const recheck = async () => {
    if (!storedId) return {state: 'here', found: null};
    if (gone) return {state: 'gone', found: null};
    let found;
    try { found = await record(storedId); } catch { return {state: 'failed', found: null}; }
    checked = Date.now();
    if (gone) return {state: 'gone', found: null};
    if (found) return {state: 'here', found};
    gone = true;
    if (halt) halt();
    document.documentElement.classList.add('withdrawn');
    for (const id of ['trip', 'discover', 'footnote']) $(id).hidden = true;
    document.title = plainTitle;
    notice('gone');
    scrollTo(0, 0);
    return {state: 'gone', found: null};
  };
  // A stored trip left open and come back to is asked for again.
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !shown || !storedId || Date.now() - checked < 300000) return;
    const {found} = await recheck();
    if (found && renewFrom) renewFrom(found);
  });
  // One opening at a time: a second press of "Try again" waits for the first answer.
  async function open() {
    if (shown || opening) return;
    opening = true;
    $('retry').disabled = true;
    try { await read(); } finally { opening = false; $('retry').disabled = false; }
  }
  async function read() {
    if (!hash) return notice('none');
    // A part of the page that did not arrive: say so, and let the reader try again.
    if (typeof tripLink === 'undefined') return notice('failed');
    if (/^v1\./.test(hash)) {
      const trip = tripLink.decode(hash);
      return trip ? draw(trip) : notice('invalid');
    }
    if (!/^t1\.[A-Za-z0-9_-]{6,64}$/.test(hash)) return notice('invalid');
    const slow = setTimeout(() => notice('loading'), 300);
    let found;
    try { found = await record(hash.slice(3)); } catch { clearTimeout(slow); return notice('failed'); }
    clearTimeout(slow);
    if (!found) return notice('gone');
    const trip = tripLink.stored(found, ours);
    return trip ? draw(trip) : notice('invalid');
  }
  $('retry').onclick = () => (typeof tripLink === 'undefined' ? location.reload() : open());
  open();

  function draw(trip) {
    if (shown) return;
    shown = true;
    notice('');
    const words = tripLink.words(trip), who = trip.name || 'your friend';
    const motion = matchMedia('(prefers-reduced-motion: reduce)'), still = () => motion.matches;
    // The trip without its addresses: what must be the same for fresh addresses to be taken in place. Every
    // photograph keeps a name of its own through a change of address, so two that changed places, or another
    // one chosen to open the trip, are noticed.
    const told = one => JSON.stringify(one, (key, value) => (key === 'src' || key === 'small' || key === 'version' || key === 'sure' ? undefined : value));
    const first = told(trip);
    // Whatever shows one of the trip's photographs says here what it does when fresh addresses have come.
    const uses = [];
    // A small picture, on a card or on a pin. One that cannot be had leaves what `without` puts in its place;
    // when a fresh address has come it is asked for again, once for that address.
    const little = (photo, show, without) => {
      let failedAt = '', image = null;
      const mount = () => {
        const made = make('img');
        made.decoding = 'async';
        made.alt = '';
        // What failed is the address that was asked for, not one that came since.
        made.onerror = () => { failedAt = made.getAttribute('src') || ''; made.remove(); without(); };
        made.src = photo.small;
        image = made;
        show(made);
      };
      mount();
      uses.push(() => {
        if (!photo.small) return;
        if (image.isConnected) { if (!image.naturalWidth && image.getAttribute('src') !== photo.small) image.src = photo.small; return; }
        if (failedAt && failedAt !== photo.small) { failedAt = ''; mount(); }
      });
    };
    // The addresses of a stored trip's photographs do not last for ever: a fresh answer gives fresh ones. They
    // are taken in place only when the trip is otherwise the very same, photograph for photograph and word for
    // word. A trip the sender has changed since is another page: it is drawn again from the start.
    // And only when it is certain that the fresh addresses are of the same photographs: every photograph named
    // by the mark of its contents, or the record not stored again since it was read. A photograph named only by
    // its place among the files could be another one under the same words; that trip is drawn again from what
    // was just read, once, and not over and over.
    renewFrom = found => {
      const next = tripLink.stored(found, ours);
      if (!next) return false;
      if (told(next) !== first) { location.reload(); return false; }
      if (!(trip.sure && next.sure) && !(trip.version && next.version === trip.version)) {
        let last = 0;
        try { last = Number(sessionStorage.getItem('trip-drawn-again')) || 0; } catch { /* not kept: drawn again */ }
        if (Date.now() - last < 60000) return false;
        try { sessionStorage.setItem('trip-drawn-again', String(Date.now())); } catch { /* not kept */ }
        location.reload();
        return false;
      }
      trip.stops.forEach((stop, i) => (stop.photos || []).forEach((photo, k) => {
        const other = next.stops[i].photos[k];
        photo.src = other.src;
        if (other.small) photo.small = other.small; else delete photo.small;
      }));
      for (const take of uses) take();
      return true;
    };
    let renewing = null;
    // Asked once however many photographs ask at the same moment.
    const renew = () => {
      if (!storedId || gone) return Promise.resolve();
      if (!renewing) renewing = recheck().then(({found}) => { if (found) renewFrom(found); }).finally(() => { renewing = null; });
      return renewing;
    };
    // ---- One way to get a photograph, for the journal, the viewer, the player and the print. It is decoded
    // before anything shows it. The whole of it has one wait: the first try, the fresh address of a stored trip
    // and the second try together take no longer than `total`. A photograph the reader asks for again is asked
    // for at a fresh address first; `asIs` says the addresses were renewed a moment ago. What arrives after it
    // was given up is ignored.
    const once = (src, limit) => new Promise((resolve, reject) => {
      if (!(limit > 0)) { reject(new Error('late')); return; }
      const probe = new Image(), late = setTimeout(() => reject(new Error('late')), limit);
      probe.decoding = 'async';
      probe.src = src;
      probe.decode().then(() => { clearTimeout(late); resolve(probe); }, error => { clearTimeout(late); reject(error); });
    });
    const bounded = (work, limit) => new Promise((resolve, reject) => {
      const late = setTimeout(() => reject(new Error('late')), Math.max(0, limit));
      work.then(value => { clearTimeout(late); resolve(value); }, error => { clearTimeout(late); reject(error); });
    });
    // A try that fails says which address it asked for (`at`) and whether the photograph failed or only ran out
    // of time (`late`). An address that came while a try was on its way is tried too, within what is left of
    // the wait: no address is called failed that was never asked for.
    const fetched = async (photo, {total = 14000, fresh = false, asIs = false} = {}) => {
      const until = performance.now() + total, remains = () => until - performance.now();
      const attempt = async limit => {
        const at = photo.src;
        try { return await once(at, limit); }
        catch (failed) { throw Object.assign(new Error('photo'), {at, late: Boolean(failed && failed.message === 'late')}); }
      };
      const follow = async failed => {
        while (!gone && photo.src !== failed.at && remains() > 1500) {
          try { return await attempt(remains()); } catch (next) { failed = next; }
        }
        throw failed;
      };
      if (!storedId || asIs) return attempt(remains()).catch(follow);
      if (!fresh) {
        try { return await attempt(Math.min(7000, remains())); } catch (failed) { if (remains() < 2000) return follow(failed); }
      }
      try { await bounded(renew(), remains() - 1000); } catch { /* the address it has is tried */ }
      if (gone) throw Object.assign(new Error('gone'), {at: photo.src, late: false});
      return attempt(remains()).catch(follow);
    };
    const stage = $('stage'), rail = $('rail'), story = $('story'), viewer = $('viewer');
    document.title = words.title + ' | Nomentra';
    $('context').textContent = (trip.name ? 'From ' + trip.name + ' · ' : '') + words.when;
    $('title').textContent = words.title;
    $('facts').textContent = words.flags + '  ' + words.line;
    // A title that only counts the countries has their names under it.
    $('lands').textContent = words.countries;
    $('lands').hidden = !words.countries;
    for (const id of ['trip', 'discover', 'footnote']) $(id).hidden = false;

    // ---- What opens over the page (the full-screen map, a photograph, the
    // player) closes with the browser's Back as well as with its own button.
    // Each layer gives back only what it silenced itself.
    const layers = [];
    // An entry kept from an earlier showing of this page (a reload, a tab brought back) is no layer of this one.
    if (history.state && history.state.layer) history.replaceState(null, '');
    const enter = (close, behind) => {
      const quiet = [...document.querySelectorAll(behind)].filter(part => !part.inert);
      for (const part of quiet) part.inert = true;
      const layer = {close, quiet};
      layers.push(layer);
      document.body.classList.add('viewing');
      history.pushState({layer: layers.length}, '');
      return layer;
    };
    const leave = () => { if (layers.length) history.back(); };
    // A trip withdrawn while it is on screen: whatever is open over the page closes with it.
    halt = () => {
      while (layers.length) { const top = layers.pop(); for (const part of top.quiet) part.inert = false; top.close(); }
      document.body.classList.remove('viewing');
    };
    addEventListener('popstate', event => {
      const wanted = (event.state && event.state.layer) || 0;
      // Forward to a layer that was closed: there is nothing to show there.
      if (wanted > layers.length) { history.back(); return; }
      while (layers.length > wanted) {
        const top = layers.pop();
        for (const part of top.quiet) part.inert = false;
        top.close();
      }
      if (!layers.length) document.body.classList.remove('viewing');
      // A layer emptied while another stood over it (a map that could no longer be had) is passed on the way back.
      else if (layers[layers.length - 1].hollow) history.back();
    });

    // ---- The drawn map: the site's country shapes, cut to the trip. It is
    // on screen at once, stays when Apple's map cannot load, and is the map
    // on paper. The route always runs through the places themselves; only a
    // marker that would cover another is moved aside, on a short line.
    const atlas = typeof countryAtlas === 'undefined' ? null : countryAtlas, ns = 'http://www.w3.org/2000/svg';
    const project = (lat, lon) => [(lon + 180) * atlas.width / 360,
      (84 - Math.min(84, Math.max(-58, lat))) * atlas.height / 142];
    const here = new Set(trip.countries.map(c => c.code));
    // A trip across the date line is drawn the short way: each place within half a turn of the one before.
    const lons = [];
    trip.stops.forEach((s, i) => {
      let lon = s.lon;
      if (i) { while (lon - lons[i - 1] > 180) lon -= 360; while (lon - lons[i - 1] < -180) lon += 360; }
      lons.push(lon);
    });
    const wraps = lons.some((lon, i) => lon !== trip.stops[i].lon);
    const points = atlas ? trip.stops.map((s, i) => project(s.lat, lons[i])) : [];
    // A trip with no named place is framed by its countries.
    const bounds = points.slice();
    if (atlas && !bounds.length) {
      for (const code of here) {
        for (const pair of (atlas.paths[code] || '').match(/-?[0-9.]+,-?[0-9.]+/g) || []) bounds.push(pair.split(',').map(Number));
        if (atlas.dots[code]) bounds.push(atlas.dots[code]);
      }
    }
    const node = (name, attributes, parent) => {
      const made = document.createElementNS(ns, name);
      for (const key in attributes) made.setAttribute(key, attributes[key]);
      parent.appendChild(made);
      return made;
    };
    // The trip fits the part of the frame that nothing covers: top and
    // bottom are the covered shares of its height, side of its width.
    const frame = (ratio, top, bottom, side, left = 0, right = 0) => {
      if (!bounds.length) return null;
      const xs = bounds.map(p => p[0]), ys = bounds.map(p => p[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const free = Math.max(0.12, 1 - top - bottom), across = Math.max(0.2, 1 - left - right - 2 * side);
      const width = Math.max((maxX - minX) / across, (maxY - minY) / free * ratio, 14), height = width / ratio;
      return {left: (minX + maxX) / 2 - width * (left + side + across / 2), top: (minY + maxY) / 2 - height * (top + free / 2), width, height};
    };
    const spread = radius => {
      const placed = points.map(p => p.slice());
      for (let pass = 0; pass < 16; pass++) {
        for (let a = 0; a < placed.length; a++) for (let b = a + 1; b < placed.length; b++) {
          let dx = placed[b][0] - placed[a][0], dy = placed[b][1] - placed[a][1], apart = Math.hypot(dx, dy);
          const need = radius * 2.25;
          if (apart >= need) continue;
          if (apart < 1e-6) { dx = 1; dy = 0; apart = 1; }
          const push = (need - apart) / 2;
          placed[a][0] -= dx / apart * push; placed[a][1] -= dy / apart * push;
          placed[b][0] += dx / apart * push; placed[b][1] += dy / apart * push;
        }
      }
      return placed;
    };
    const base = (parent, view, label, quiet, only) => {
      const svg = node('svg', {viewBox: [view.left, view.top, view.width, view.height].join(' '), role: label ? 'img' : 'presentation',
        preserveAspectRatio: 'xMidYMid slice'}, parent);
      if (label) svg.setAttribute('aria-label', label);
      node('rect', {class: 'sea', x: view.left - view.width, y: view.top - view.height, width: view.width * 3, height: view.height * 3}, svg);
      // Across the date line the land is drawn again on each side.
      for (const shift of wraps ? [-atlas.width, 0, atlas.width] : [0]) {
        const lands = shift ? node('g', {transform: 'translate(' + shift + ' 0)'}, svg) : svg;
        if (!only) for (const code in atlas.paths) if (!here.has(code)) node('path', {class: quiet ? 'land quiet' : 'land', d: atlas.paths[code]}, lands);
        for (const code of here) if (atlas.paths[code]) node('path', {class: 'land here', d: atlas.paths[code]}, lands);
      }
      return svg;
    };
    const line = upto => points.slice(0, upto + 1).map(p => p.join(',')).join(' ');
    let made = 0;
    // The drawn map. On the screen it is the land and the route, under the same pins as Apple's map (`bare`).
    // On paper it carries its own markers: each place with its first photograph or its number, and its name.
    const sketch = (parent, view, per, bare) => {
      parent.replaceChildren();
      const svg = base(parent, view, bare ? '' : 'Map of ' + words.where +
        (trip.stops.length ? ' with the route through ' + tripLink.list(trip.stops.map(s => s.name)) : ''));
      // On a wide, low map the pins follow its height, not its width. A long trip is small numbered dots: the pages under it name them.
      const many = trip.stops.length > 10, radius = Math.min(view.width, view.height * 1.2) / per * (many ? 0.5 : 1);
      const placed = spread(radius * (many ? 0.62 : 1)), size = radius * 0.6, spots = [], written = [], key = 'pin' + (++made) + '-';
      if (trip.stops.length > 1) {
        node('polyline', {class: 'route case', points: line(points.length - 1)}, svg);
        node('polyline', {class: 'route', points: line(points.length - 1)}, svg);
      }
      if (!bare) trip.stops.forEach((stop, i) => {
        const [x, y] = placed[i], [tx, ty] = points[i], photo = (stop.photos || [])[0];
        if (Math.hypot(x - tx, y - ty) > radius * 0.3) {
          node('line', {class: 'tether', x1: tx, y1: ty, x2: x, y2: y}, svg);
          node('circle', {class: 'true', cx: tx, cy: ty, r: radius * 0.2}, svg);
        }
        const spot = node('g', {class: 'spot'}, svg);
        if (many) {
          node('circle', {class: 'stop', cx: x, cy: y, r: radius * 0.62}, spot);
          node('text', {class: 'number', x, y, 'font-size': radius * 0.66}, spot).textContent = String(i + 1);
          return;
        }
        // The name is measured as it is drawn, and stands where nothing else does: to the right of its marker,
        // to the left, under it or over it, clear of the other markers and of the names already written. It is
        // cut only when no side has room for it.
        const label = node('text', {class: 'label', y, 'font-size': size, 'stroke-width': size * 0.32}, spot);
        label.textContent = stop.name;
        const guess = () => [...label.textContent].length * size * 0.58;
        const drawn_ = () => { try { return label.getComputedTextLength() || guess(); } catch { return guess(); } };
        let long = drawn_();
        const out = radius * 1.35, high = size * 1.3;
        const boxes = {
          right: () => [x + out, y - high / 2, x + out + long, y + high / 2],
          left: () => [x - out - long, y - high / 2, x - out, y + high / 2],
          under: () => [x - long / 2, y + radius * 1.2, x + long / 2, y + radius * 1.2 + high],
          over: () => [x - long / 2, y - radius * 1.2 - high, x + long / 2, y - radius * 1.2]
        };
        const free = b => b[0] >= view.left + 1 && b[2] <= view.left + view.width - 1 && b[1] >= view.top + 1 && b[3] <= view.top + view.height - 1 &&
          !placed.some((other, k) => k !== i && b[0] < other[0] + radius * 1.1 && b[2] > other[0] - radius * 1.1 && b[1] < other[1] + radius * 1.1 && b[3] > other[1] - radius * 1.1) &&
          !written.some(other => b[0] < other[2] && b[2] > other[0] && b[1] < other[3] && b[3] > other[1]);
        const sides = ['right', 'left', 'under', 'over'];
        let side = sides.find(key => free(boxes[key]()));
        if (!side) {
          // No side has room for the whole name. It is shortened, and each shorter form is tried on every side
          // against everything that stands there. Where not even a short one fits, the place keeps its number
          // alone: the journal under the map names it.
          const cut = [...stop.name];
          while (!side && cut.length > 4) {
            cut.pop();
            label.textContent = cut.join('').trimEnd() + '…';
            long = drawn_();
            side = sides.find(key => free(boxes[key]()));
          }
        }
        if (!side) label.remove();
        else {
          const box = boxes[side]();
          written.push(box);
          if (side === 'right' || side === 'left') {
            label.setAttribute('x', side === 'right' ? box[0] : box[2]);
            label.setAttribute('text-anchor', side === 'right' ? 'start' : 'end');
          } else {
            label.setAttribute('x', x);
            label.setAttribute('y', (box[1] + box[3]) / 2);
            label.setAttribute('text-anchor', 'middle');
          }
        }
        const numbered = () => {
          node('circle', {class: 'stop', cx: x, cy: y, r: radius * 0.62}, spot);
          node('text', {class: 'number', x, y, 'font-size': radius * 0.7}, spot).textContent = String(i + 1);
        };
        if (photo && photo.small) {
          const group = node('g', {}, spot), clip = node('clipPath', {id: key + i}, group);
          node('circle', {cx: x, cy: y, r: radius}, clip);
          const picture = node('image', {href: photo.small, x: x - radius, y: y - radius, width: radius * 2, height: radius * 2,
            preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#' + key + i + ')'}, group);
          node('circle', {class: 'ring', cx: x, cy: y, r: radius}, group);
          const bx = x - radius * 0.72, by = y - radius * 0.72;
          node('circle', {class: 'badge-dot', cx: bx, cy: by, r: radius * 0.44}, group);
          node('text', {class: 'number light', x: bx, y: by, 'font-size': radius * 0.52}, group).textContent = String(i + 1);
          // A small copy that cannot be had leaves the place its number.
          picture.addEventListener('error', () => { group.remove(); numbered(); });
        } else numbered();
        spots[i] = spot;
      });
      return view;
    };
    // The route with the place reached: one clear marker, and its name when there is room.
    // The small map beside a photograph: the whole route, well inside its frame.
    const plain = atlas && trip.stops.length ? frame(1.5, 0.2, 0.2, 0.2) : null;
    const tracker = (parent, per, {named = false, lone = false} = {}, view = plain) => {
      parent.replaceChildren();
      // The small map is only the trip's own land, its coast, the route and the places.
      const svg = base(parent, view, '', true, lone), radius = Math.min(view.width, view.height * 1.2) / per;
      const whole = node('polyline', {class: 'route faint', points: line(points.length - 1)}, svg);
      const done = node('polyline', {class: 'route', points: ''}, svg);
      whole.setAttribute('visibility', trip.stops.length > 1 ? 'visible' : 'hidden');
      const dots = points.map(([x, y]) => node('circle', {class: 'stop small', cx: x, cy: y, r: radius * (lone ? 0.34 : 0.42)}, svg));
      const now = node('circle', {class: 'stop now', r: radius * (lone ? 0.8 : 1), visibility: 'hidden'}, svg);
      const name = named ? node('text', {class: 'label', 'font-size': radius * 1.7, 'stroke-width': radius * 0.55}, svg) : null;
      const go = reached => {
        done.setAttribute('points', reached < 0 ? line(points.length - 1) : line(reached));
        dots.forEach((dot, i) => dot.setAttribute('class', reached < 0 || i < reached ? 'stop small passed' : 'stop small'));
        now.setAttribute('visibility', reached < 0 ? 'hidden' : 'visible');
        if (name) name.textContent = '';
        if (reached < 0) return;
        const [x, y] = points[reached];
        now.setAttribute('cx', x); now.setAttribute('cy', y);
        if (!name) return;
        // The name is measured as it is drawn: it goes to the side with room for it, and is cut only
        // when neither side has.
        const full = trip.stops[reached].name, long = () => { try { return name.getComputedTextLength(); } catch { return 0; } };
        name.textContent = full;
        const before = x - radius * 2.6 - view.left, after = view.left + view.width - x - radius * 2.6;
        let left = x > view.left + view.width * 0.6;
        if (long() > (left ? before : after)) left = before > after;
        const cut = [...full];
        while (cut.length > 4 && long() > (left ? before : after)) { cut.pop(); name.textContent = cut.join('').trimEnd() + '…'; }
        name.setAttribute('x', x + (left ? -1 : 1) * radius * 1.9); name.setAttribute('y', y);
        name.setAttribute('text-anchor', left ? 'end' : 'start');
      };
      return {pad() {}, go, settle: go};
    };

    // ---- The journey, place by place: the sender's words and photographs,
    // and the days no place was shared for, in their order. The same order
    // makes the player's screens: the place on the map, then its photographs.
    const slides = [{kind: 'title'}], entry = [], shots = [], places = [];
    const gaps = tripLink.gaps(trip), missing = gaps.map(run => tripLink.span(trip, run) + ' · No named place shared');
    const unnamed = gaps.reduce((sum, run) => sum + run.days, 0);
    const gap = run => {
      const item = make('li', 'gap');
      item.appendChild(make('p', '', tripLink.span(trip, run) + ' · No named place shared'));
      $('journey').appendChild(item);
    };
    // A photograph in the journal is asked for when the reader comes near it.
    const coming = new Map();
    const nearby = new IntersectionObserver(seen => {
      for (const one of seen) {
        if (!one.isIntersecting) continue;
        nearby.unobserve(one.target);
        const load = coming.get(one.target);
        if (load) load();
      }
    }, {rootMargin: '700px 0px'});
    trip.stops.forEach((stop, i) => {
      while (gaps.length && gaps[0].from < stop.from) gap(gaps.shift());
      const place = make('li', 'place'), photos = stop.photos || [];
      place.id = 'place-' + (i + 1);
      place.append(make('span', 'n', String(i + 1)), make('h2', '', stop.name));
      const when = [tripLink.stay(trip, stop), stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');
      if (when) place.append(make('p', 'stay', when));
      if (stop.line) place.append(make('p', 'said', stop.line));
      entry[i] = slides.push({kind: 'place', stop: i}) - 1;
      // Every photograph is a button that opens it whole, with its own caption under it. Its place on the page
      // is kept in its own shape. The photograph is asked for as the reader comes near, by the one way every
      // photograph is fetched, and the decoded photograph itself is put on the page.
      const shot = (photo, k) => {
        const figure = make('figure'), button = make('button', 'shot');
        button.type = 'button';
        const alt = photo.line || 'Photo ' + (k + 1) + ' of ' + photos.length + ', ' + stop.name;
        button.setAttribute('aria-label', alt);
        const n = shots.push({photo, stop: i, k, of: photos.length, button, state: 'idle', lost: false, trying: null}) - 1;
        const shot_ = shots[n];
        // The space of a photograph that is on its way is not left bare: its small copy stands in it where there
        // is one, and a wait that lasts says so.
        const settled = () => {
          clearTimeout(shot_.slow);
          button.classList.remove('coming');
          button.style.backgroundImage = '';
          delete button.dataset.wait;
        };
        const put = got => {
          settled();
          shot_.state = 'here';
          if (shot_.lost) { shot_.lost = false; button.classList.remove('lost'); button.style.aspectRatio = shot_.shape || ''; }
          button.setAttribute('aria-label', alt);
          got.width = photo.w; got.height = photo.h; got.alt = '';
          button.replaceChildren(got);
        };
        // A photograph that cannot be fetched says so, on the page and on paper. One that only ran out of time
        // is not called failed: a print says it was still loading.
        const fail = error => {
          settled();
          if (!shot_.lost) shot_.shape = button.style.aspectRatio;
          shot_.state = error && error.late ? 'late' : 'lost';
          shot_.lost = true;
          shot_.failedAt = (error && error.at) || photo.src;
          button.classList.add('lost');
          button.style.aspectRatio = '';
          button.setAttribute('aria-label', 'Photo unavailable. Try again. ' + alt);
          button.replaceChildren(make('span', '', 'Photo unavailable'), make('span', 'again', 'Try again'));
        };
        // Asked again while it is on its way, it is the same asking.
        const load = options => {
          if (shot_.state === 'here') return Promise.resolve();
          if (shot_.trying) return shot_.trying;
          if (shot_.lost && button.lastChild && button.lastChild.className === 'again') button.lastChild.textContent = 'Trying…';
          shot_.state = 'loading';
          if (!shot_.lost) {
            button.classList.add('coming');
            if (photo.small) button.style.backgroundImage = 'url("' + photo.small + '")';
            clearTimeout(shot_.slow);
            shot_.slow = setTimeout(() => { if (shot_.trying && !shot_.lost) button.dataset.wait = 'Loading photo…'; }, 900);
          }
          shot_.trying = fetched(photo, options).then(got => { shot_.trying = null; if (!gone) put(got); },
            error => { shot_.trying = null; if (!gone) fail(error); });
          return shot_.trying;
        };
        shot_.load = load;
        coming.set(button, load);
        nearby.observe(button);
        // Fresh addresses have come: one that failed at the old address is asked for once at the new one.
        uses.push(() => { if (shot_.lost && !shot_.trying && shot_.failedAt !== photo.src) load({asIs: true}); });
        shots[n].slide = slides.push({kind: 'photo', stop: i, photo, k, of: photos.length}) - 1;
        // Tried again by the reader, it is asked for at a fresh address when the trip is a stored one.
        button.onclick = () => shot_.lost ? load({fresh: true}) : look(n);
        figure.appendChild(button);
        if (photo.line) figure.appendChild(make('figcaption', '', photo.line));
        return figure;
      };
      if (photos.length) {
        // The first photograph is shown large, whole and in its own shape; the others follow in a grid.
        const first = shot(photos[0], 0);
        first.className = 'first';
        first.firstChild.style.aspectRatio = String(photos[0].w / photos[0].h);
        place.appendChild(first);
        if (photos.length > 1) {
          const grid = make('div', 'photos');
          photos.slice(1).forEach((photo, k) => grid.appendChild(shot(photo, k + 1)));
          if ((photos.length - 1) % 2) grid.lastChild.classList.add('wide');
          place.appendChild(grid);
        }
      }
      $('journey').appendChild(place);
      places[i] = place;
    });
    gaps.forEach(gap);
    slides.push({kind: 'end'});
    $('journey').hidden = !trip.stops.length;
    if (trip.line) { $('opening').textContent = trip.line; $('opening').hidden = false; }
    // What the sender's own history knows is part of the journal, so it is read and printed with it.
    const account = words.history;
    if (account) { $('history').textContent = account; $('history').hidden = false; }
    // The countries are named in the heading. Where it has no room for all of them, the journal names every one.
    const through = () => {
      if (stage.classList.contains('full')) return;
      const cut = !$('lands').hidden && $('lands').scrollHeight > $('lands').clientHeight + 1;
      $('through').textContent = cut ? 'Through ' + words.countries + '.' : '';
      $('through').hidden = !cut;
    };
    through();

    // ---- The trip in short: one row, as many figures as there are.
    const tiles = [[trip.days, trip.days === 1 ? 'day' : 'days'], [words.places, words.places === 1 ? 'place' : 'places'],
      [trip.photos || 0, trip.photos === 1 ? 'photo' : 'photos']].filter(tile => tile[0]);
    for (const [figure, label] of tiles) {
      const tile = make('div', 'tile');
      tile.append(make('strong', '', figure.toLocaleString('en-GB')), make('span', '', label));
      $('tiles').appendChild(tile);
    }
    if (words.far) { $('far').textContent = words.far; $('far').hidden = false; }
    $('short').hidden = false;

    // ---- The cards over the map: the whole trip first, then each place.
    const cards = [];
    // A place's card and its pin show the small copy of a photograph, and so does the card the page opens on.
    // A trip sent without small copies shows numbers there, and its opening card the play sign alone, so that
    // opening the page never asks for a photograph whole.
    const thumb = (photo, mark) => {
      const made = make('span', 'thumb');
      if (photo && photo.small) {
        little(photo, image => { made.replaceChildren(image); if (mark) made.appendChild(make('i', '', mark)); },
          () => { made.replaceChildren(); made.textContent = mark; });
      } else made.textContent = mark;
      return made;
    };
    const card = (className, picture, title, when, tags, act, read, kicker, spoken) => {
      const item = make('li', 'card' + className), button = make('button', 'main'), text = make('span');
      button.type = 'button';
      // Said whole: the triangle on the photograph is only drawn.
      if (spoken) button.setAttribute('aria-label', spoken);
      if (kicker) text.append(make('span', 'kick', kicker));
      text.append(make('strong', '', title));
      if (when) text.append(make('span', 'when', when));
      if (tags) text.append(make('span', 'tags', tags));
      button.append(picture, text);
      button.onclick = () => act(button);
      item.appendChild(button);
      if (read) {
        const more = make('button', 'read', read.label);
        more.type = 'button';
        more.onclick = read.act;
        item.appendChild(more);
      }
      rail.appendChild(item);
      cards.push(item);
    };
    // Where the reader is in the journal: the map comes back to that place.
    let reading = -1;
    if (trip.stops.length) {
      // A trip that ends where it began says so, and not the same name twice. Where it began and ended is said
      // only when it is known: its first and its last day are in a shared stay, and one name twice is one place
      // (its name and its position, as the places are counted). Else the card gives the figures.
      const a_ = trip.stops[0], z_ = trip.stops[trip.stops.length - 1];
      const known = !tripLink.gaps(trip).some(run => run.from === 1 || run.from + run.days - 1 === trip.days);
      const one = a_.name === z_.name && a_.lat === z_.lat && a_.lon === z_.lon;
      const where_ = !known || (a_.name === z_.name && !one) ? words.places + (words.places === 1 ? ' place' : ' places')
        : one ? 'Starts and ends in ' + a_.name : a_.name + ' → ' + z_.name;
      const ends = trip.stops.length > 4 ? trip.stops.length + ' stops · ' + where_ : words.route;
      // Beside a photograph the card says one thing; the whole history is in the journal.
      const pictured = Boolean(trip.cover && trip.cover.small);
      const about = (pictured && words.visit) || words.brief || ends || 'The route, place by place.';
      card(' whole' + (pictured ? ' pictured' : ''), thumb(trip.cover, ''), 'Play the trip', about, '', from => show(0, from), null, '', 'Play the trip. ' + about);
      const long = trip.stops.length > 10;
      trip.stops.forEach((stop, i) => {
        const photos = stop.photos || [], stay = tripLink.stay(trip, stop);
        const count = photos.length ? photos.length + (photos.length === 1 ? ' photo' : ' photos') : '';
        card('', thumb(photos[0], String(i + 1)), stop.name, stay,
          [stop.first ? 'First time here' : '', count].filter(Boolean).join(' · '),
          from => show(entry[i], from),
          {label: 'Read about ' + stop.name, act: () => {
            reading = i;
            places[i].scrollIntoView({behavior: still() ? 'auto' : 'smooth', block: 'start'});
            // The focus goes where the reading goes: to the place's own heading.
            const heading = places[i].querySelector('h2');
            heading.tabIndex = -1;
            heading.focus({preventScroll: true});
          }}, long ? 'Stop ' + (i + 1) + ' of ' + trip.stops.length : '',
          ['Play the trip from ' + (trip.stops.length > 1 ? 'stop ' + (i + 1) + ' of ' + trip.stops.length + ', ' : '') + stop.name, stay,
            stop.first ? 'first time here' : '', count].filter(Boolean).join(', ') + '.');
      });
      rail.hidden = false;
    }

    // ---- The place in view: its card, its pin, the map moved to it. -1 is the whole trip.
    let current = -1, apple = null;
    // `strayed`: the reader has moved the full-screen map since a place was last chosen. `inSight`: the places
    // that stand in the part of the map that can be seen, as the pins were last placed.
    let strayed = false, inSight = new Set();
    const focus = i => {
      if (i === current) return;
      current = i;
      strayed = false;
      cards.forEach((item, k) => item.classList.toggle('on', i >= 0 && k === i + 1));
      faces.forEach((face, k) => face.classList.toggle('on', k === i));
      if (apple) apple.go(i, false);
      aimDrawn(true);
    };
    // Where a card comes to rest: at the rail's own edge, which is further in beside a screen's cut-out.
    const edgeOf = () => parseFloat(getComputedStyle(rail).paddingLeft) || 16;
    // A pin pressed brings its card.
    const choose = i => {
      rail.scrollTo({left: cards[i + 1].offsetLeft - edgeOf(), behavior: still() ? 'auto' : 'smooth'});
      focus(i);
    };
    let settle = null;
    rail.addEventListener('scroll', () => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        const edge = rail.scrollLeft + edgeOf();
        let best = 0;
        cards.forEach((item, k) => { if (Math.abs(item.offsetLeft - edge) < Math.abs(cards[best].offsetLeft - edge)) best = k; });
        focus(best - 1);
      }, 120);
    }, {passive: true});
    // What lies over the map: the heading at the top, the cards at the bottom. On a wide, low
    // screen the clear part is beside the heading and not under it.
    const covered = () => {
      const tall = stage.clientHeight, across = stage.clientWidth, bottom = rail.hidden ? 0 : rail.offsetHeight;
      const under = tall - $('head').offsetHeight - bottom;
      // Beside a screen's cut-out the rail stands further in: the map's clear part does too.
      const style = getComputedStyle(rail), inL = Math.max(0, (parseFloat(style.paddingLeft) || 16) - 16), inR = Math.max(0, (parseFloat(style.paddingRight) || 16) - 16);
      if (under < 150) {
        const from = stage.getBoundingClientRect().left, words = document.createRange();
        const reach = Math.max(...['context', 'title', 'facts', 'lands'].filter(id => !$(id).hidden).map(id => { words.selectNodeContents($(id)); return words.getBoundingClientRect().right - from; }));
        // The round button, or Done, as wide as it is and where it is.
        const knob = stage.classList.contains('full') ? $('shrink') : $('expand');
        const right = knob.hidden ? 16 + inR : Math.max(16, across - (knob.getBoundingClientRect().left - from) + 8);
        if (across - reach - 16 - right >= 200) return {top: 4, bottom, left: reach + 16, right, low: true, beside: true};
      }
      return {top: $('head').offsetHeight, bottom, left: inL, right: inR, low: under < 260, beside: false};
    };
    // ---- The places on the map: one set of pins, placed by one rule, on whichever map is on screen.
    const lengthOf = stop => stop.days ? ' · ' + stop.days + (stop.days === 1 ? ' day' : ' days') : '';
    const faces = trip.stops.map((stop, i) => {
      const photo = (stop.photos || [])[0], pin = make('button', 'pin'), lift = make('span', 'lift'), face = make('span', 'face');
      pin.type = 'button';
      pin.setAttribute('aria-label', (i + 1) + '. ' + stop.name + (stop.days ? ', ' + stop.days + (stop.days === 1 ? ' day' : ' days') : ''));
      if (photo && photo.small) {
        const order = make('span', 'order', String(i + 1));
        lift.append(face, order);
        // A photograph that cannot be had leaves the place its number, until a fresh address brings it.
        little(photo, image => { face.replaceChildren(image); face.after(order); }, () => { order.remove(); face.textContent = String(i + 1); });
      } else {
        face.textContent = String(i + 1);
        lift.append(face);
      }
      const name = make('span', 'name', stop.name);
      // The chosen place also says how long the stay was.
      if (lengthOf(stop)) name.appendChild(make('i', '', lengthOf(stop)));
      lift.append(name);
      pin.append(make('span', 'tie'), make('span', 'mark'), lift);
      // Among crowded dots a press means the nearest face, whichever button it landed on. A key, or an
      // assistive activation, means this place.
      // A drag of the map that began on a pin was not a press.
      pin.onclick = event => { if (dragged) return; if (pin.classList.contains('dense') && event.detail > 0) near(event.pageX, event.pageY, i); else if (fresh()) choose(i); };
      return pin;
    });
    // The room each name takes, as an ordinary pin and as the chosen one: measured on the page itself,
    // and again whenever the size of the text changes.
    let sizes = [];
    const measure = () => {
      const rule = make('span', 'pin'), lift = rule.appendChild(make('span', 'lift'));
      rule.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0';
      stage.appendChild(rule);
      sizes = trip.stops.map(stop => {
        const name = lift.appendChild(make('span', 'name', stop.name)), guess = Math.min(168, [...stop.name].length * 8 + 18);
        const days = lengthOf(stop) ? name.appendChild(make('i', '', lengthOf(stop))) : null;
        const plain = {w: name.offsetWidth || guess, h: name.offsetHeight || 22};
        rule.classList.add('on');
        const on = {w: name.offsetWidth || guess + 56, h: name.offsetHeight || 24};
        // The chosen place's name alone, for where the whole of it has no room.
        let brief = null;
        if (days) { days.remove(); brief = {w: name.offsetWidth || guess + 12, h: name.offsetHeight || 24}; }
        rule.classList.remove('on');
        name.remove();
        return {plain, on, brief};
      });
      rule.remove();
    };
    measure();
    // `spots` are the places themselves on the page; `where` is where each marker stands after this.
    // Markers that would cover each other become smaller and part along the line between their two
    // places, so west stays west and north stays north; each keeps a line to its place. All stay in
    // the part of the map that nothing covers: under the heading, above the cards, clear of Apple's mark.
    let where = [];
    const arrange = (spots, logo) => {
      const box = stage.getBoundingClientRect(), {top, bottom, left, right} = covered();
      const safe = {left: box.left + scrollX + left + 6, right: box.right + scrollX - right - 6,
        top: box.top + scrollY + Math.max(top - 30, 8), bottom: box.bottom + scrollY - bottom - 4};
      // The way back to the trip, while it is offered, has room of its own: no marker, no name stands under it.
      const knob = $('recall').hidden ? null : (r => ({left: r.left + scrollX - 6, right: r.right + scrollX + 6, top: r.top + scrollY - 6, bottom: r.bottom + scrollY + 6}))($('recall').getBoundingClientRect());
      // The whole marker: its photograph or number, and its name on one or two lines under it.
      const room = (i, small) => {
        const on = i === current, face = on ? 52 : small ? 36 : 44, name = on ? sizes[i].on : sizes[i].plain;
        return {w: Math.max(face + 8, name.w) + 8, up: face / 2 + 4, down: (small && !on ? 20 : 27) + name.h + 4};
      };
      const place = (set, small, dots) => {
        const rooms = new Map(set.map(i => [i, dots && i !== current ? {w: 30, up: 15, down: 15} : room(i, small)]));
        const moved = new Map(set.map(i => [i, {x: spots[i].x, y: spots[i].y}]));
        const middle = i => moved.get(i).y + (rooms.get(i).down - rooms.get(i).up) / 2;
        const over = (a, b) => (rooms.get(a).w + rooms.get(b).w) / 2 - Math.abs(moved.get(b).x - moved.get(a).x);
        const under = (a, b) => (rooms.get(a).up + rooms.get(a).down + rooms.get(b).up + rooms.get(b).down) / 2 - Math.abs(middle(b) - middle(a));
        let met = false;
        const hold = () => set.forEach(i => {
          const p = moved.get(i), r = rooms.get(i);
          p.x = Math.max(safe.left + r.w / 2, Math.min(safe.right - r.w / 2, p.x));
          p.y = Math.max(safe.top + r.up, Math.min(safe.bottom - r.down, p.y));
          // Apple's mark keeps its corner.
          if (logo && p.x - r.w / 2 < logo.right && p.x + r.w / 2 > logo.left && p.y + r.down > logo.top && p.y - r.up < logo.bottom) {
            const aside = logo.right + r.w / 2 - p.x, above = p.y + r.down - logo.top;
            if (aside < above) p.x += aside; else p.y -= above;
          }
          if (knob && p.x - r.w / 2 < knob.right && p.x + r.w / 2 > knob.left && p.y + r.down > knob.top && p.y - r.up < knob.bottom) {
            const down = knob.bottom + r.up - p.y, west = p.x + r.w / 2 - knob.left, east = knob.right - (p.x - r.w / 2);
            if (down <= Math.min(west, east)) p.y += down; else if (west < east) p.x -= west; else p.x += east;
          }
        });
        hold();
        for (let pass = 0; pass < 32; pass++) {
          for (let n = 0; n < set.length; n++) for (let m = n + 1; m < set.length; m++) {
            const a = set[n], b = set[m], wide = over(a, b), tall = under(a, b);
            if (wide <= 0 || tall <= 0) continue;
            met = true;
            let ux = spots[b].x - spots[a].x, uy = spots[b].y - spots[a].y;
            const far = Math.hypot(ux, uy);
            if (far < 1) { ux = 1; uy = 0; } else { ux /= far; uy /= far; }
            const step = Math.min(Math.abs(ux) > 0.05 ? wide / Math.abs(ux) : Infinity, Math.abs(uy) > 0.05 ? tall / Math.abs(uy) : Infinity, 300) / 2 + 0.5;
            moved.get(a).x -= ux * step; moved.get(a).y -= uy * step;
            moved.get(b).x += ux * step; moved.get(b).y += uy * step;
          }
          hold();
        }
        // What still covers something after all that.
        let left = 0;
        for (let n = 0; n < set.length; n++) for (let m = n + 1; m < set.length; m++) if (over(set[n], set[m]) > 6 && under(set[n], set[m]) > 6) left++;
        return {moved, met, left};
      };
      // A place outside the part of the map that can be seen has no marker there and no line into it. Nothing
      // is pulled in from outside: not the first place, not the last, not the chosen one.
      const seen = i => spots[i].x >= safe.left && spots[i].x <= safe.right && spots[i].y >= safe.top && spots[i].y <= safe.bottom;
      const all = [...faces.keys()].filter(seen), shown = new Set(all);
      let placed = place(all, false, false);
      const tight = placed.met;
      if (tight) placed = place(all, true, false);
      // A long trip, or places that still cover each other at this scale: every place is a plain dot where it
      // really is. The first and the last keep their numbers, and the chosen one its photograph and its name.
      // The cards name them all.
      const dense = trip.stops.length > 10 || (tight && placed.left > 0);
      let kept = dense ? [...new Set([current, 0, faces.length - 1].filter(i => i >= 0))].filter(seen) : all;
      if (dense) {
        // Close to a chosen place, the one before it and the one after it say their numbers too, where a
        // numbered dot fits at its own spot: clear of the other markers and of the plain dots.
        if (current >= 0 && shown.has(current)) for (const n of [current - 1, current + 1]) {
          if (n < 0 || n >= faces.length || kept.includes(n) || !shown.has(n)) continue;
          if (all.some(k => k !== n && !kept.includes(k) && Math.hypot(spots[k].x - spots[n].x, spots[k].y - spots[n].y) < 22)) continue;
          const trial = place([...kept, n], true, true), stood = trial.moved.get(n);
          if (trial.left === 0 && Math.hypot(stood.x - spots[n].x, stood.y - spots[n].y) < 10) kept = [...kept, n];
        }
        placed = place(kept, true, true);
      }
      where = spots.map((p, i) => !shown.has(i) ? {x: NaN, y: NaN} : placed.moved.get(i) || {x: p.x, y: p.y});
      inSight = shown;
      // The chosen place's name stands under it. Where the route, another place, its name, Apple's mark or the
      // edge is in the way there, it stands above it, or to its left, or to its right: the first of those that
      // is clear, on a short trip as on a long one. Where no side is clear the chosen marker steps a little
      // aside on its line, and the four are tried again from there.
      let side = '', label = null, form = '';
      if (current >= 0 && shown.has(current)) {
        let name = sizes[current].on;
        const crossed = (x0, y0, x1, y1, l, t, r, b) => {
          let from = 0, to = 1;
          const dx = x1 - x0, dy = y1 - y0;
          for (const [p, q] of [[-dx, x0 - l], [dx, r - x0], [-dy, y0 - t], [dy, b - y0]]) {
            if (p === 0) { if (q < 0) return false; continue; }
            const at = q / p;
            if (p < 0) { if (at > to) return false; if (at > from) from = at; } else { if (at < from) return false; if (at < to) to = at; }
          }
          return true;
        };
        // What every other marker takes: its face, and its name under it where it has one.
        const others = [];
        where.forEach((p, k) => {
          if (k === current || !shown.has(k)) return;
          const plain = dense && !kept.includes(k), half = plain ? 9 : dense ? 16 : tight ? 20 : 24;
          others.push([p.x - half, p.y - half, p.x + half, p.y + half]);
          if (!dense) { const n = sizes[k].plain, from = p.y + (tight ? 20 : 27); others.push([p.x - n.w / 2, from, p.x + n.w / 2, from + n.h]); }
        });
        if (logo) others.push([logo.left, logo.top, logo.right, logo.bottom]);
        if (knob) others.push([knob.left, knob.top, knob.right, knob.bottom]);
        const hits = (l, t, r, b, pad) => others.some(o => l < o[2] + pad && r > o[0] - pad && t < o[3] + pad && b > o[1] - pad);
        const boxAt = (c, key) => {
          const [l, t] = key === 'above' ? [c.x - name.w / 2, c.y - 30 - name.h] : key === 'left' ? [c.x - 35 - name.w, c.y - name.h / 2]
            : key === 'right' ? [c.x + 35, c.y - name.h / 2] : [c.x - name.w / 2, c.y + 27];
          return [l, t, l + name.w, t + name.h];
        };
        const clear = ([l, t, r, b]) => {
          if (l < safe.left || r > safe.right || t < safe.top || b > safe.bottom) return false;
          if (hits(l, t, r, b, 3)) return false;
          for (let k = 0; k + 1 < spots.length; k++) if (crossed(spots[k].x, spots[k].y, spots[k + 1].x, spots[k + 1].y, l - 2, t - 2, r + 2, b + 2)) return false;
          return true;
        };
        const sides = ['', 'above', 'left', 'right'], home = where[current];
        const seek = () => {
          const key = sides.find(key => clear(boxAt(home, key)));
          if (key !== undefined) return {key, at: home};
          // A step aside, the nearest first: the face itself must stand clear there too.
          for (const far of [30, 46]) for (let turn = 0; turn < 8; turn++) {
            const c = {x: home.x + Math.cos(turn * Math.PI / 4) * far, y: home.y + Math.sin(turn * Math.PI / 4) * far};
            if (c.x - 30 < safe.left || c.x + 30 > safe.right || c.y - 30 < safe.top || c.y + 30 > safe.bottom || hits(c.x - 28, c.y - 28, c.x + 28, c.y + 28, 2)) continue;
            const key = sides.find(key => clear(boxAt(c, key)));
            if (key !== undefined) return {key, at: c};
          }
          return null;
        };
        let got = seek();
        // Where the whole of it cannot stand clear, the name alone is tried: the card says how long the stay
        // was, and so does the marker to whoever hears it. Where the name alone cannot either, the marker
        // stands without one, and its card carries the name.
        if (!got && sizes[current].brief) { name = sizes[current].brief; form = 'brief'; got = seek(); }
        if (got) { side = got.key; where[current] = got.at; label = boxAt(got.at, side); } else form = 'mute';
      }
      faces.forEach((face, i) => {
        const away = !shown.has(i);
        face.classList.toggle('away', away);
        face.classList.toggle('dense', dense);
        face.classList.toggle('mini', dense && !kept.includes(i));
        for (const key of ['above', 'left', 'right']) face.classList.toggle('name-' + key, i === current && side === key);
        face.classList.toggle('brief', i === current && form === 'brief');
        face.classList.toggle('mute', i === current && form === 'mute');
        const dx = away ? 0 : Math.round(where[i].x - spots[i].x), dy = away ? 0 : Math.round(where[i].y - spots[i].y), far = Math.hypot(dx, dy);
        face.style.setProperty('--dx', dx + 'px');
        face.style.setProperty('--dy', dy + 'px');
        face.style.setProperty('--far', far + 'px');
        face.style.setProperty('--turn', Math.atan2(dy, dx) + 'rad');
        face.classList.toggle('moved', far > 8);
        face.classList.toggle('small', tight && !dense);
      });
      // Whether a country's name, `half` wide to each side, can stand at `p`: inside the clear part, and away
      // from every marker with its name, and from the names already standing.
      const fits = (p, half, standing) => {
        if (p.x - half < safe.left || p.x + half > safe.right || p.y - 12 < safe.top || p.y + 12 > safe.bottom) return false;
        if (standing.some(other => Math.abs(other.x - p.x) < other.half + half + 8 && Math.abs(other.y - p.y) < 26)) return false;
        if (label && p.x + half > label[0] - 8 && p.x - half < label[2] + 8 && p.y + 12 > label[1] - 4 && p.y - 12 < label[3] + 4) return false;
        if (knob && p.x + half > knob.left && p.x - half < knob.right && p.y + 12 > knob.top && p.y - 12 < knob.bottom) return false;
        return !where.some((m, i) => {
          if (!shown.has(i)) return false;
          const plain = dense && !kept.includes(i), on = i === current, size = on ? sizes[i].on : sizes[i].plain;
          // The chosen place's name is counted where it stands (above); under it is then only its face.
          const bare = on && (side || form === 'mute');
          const across = bare ? 30 : plain ? 10 : dense && !on ? 18 : Math.max(52, size.w) / 2;
          const under = bare ? 34 : plain ? 12 : dense && !on ? 20 : 34 + size.h;
          return Math.abs(m.x - p.x) < half + across && p.y > m.y - 38 && p.y < m.y + under;
        });
      };
      return {safe, dense, fits};
    };
    // One press is one choice, also where the map and a pin both hear it.
    let pressed = 0;
    const fresh = () => { const now = performance.now(); if (now - pressed < 300) return false; pressed = now; return true; };
    // A finger between markers means the nearest one, when it is close.
    // A press on one of the crowded pins (`own`) means that pin unless another face is nearer. Visits that
    // stand on the very same spot are one target: each press there goes to the next of them, in their order,
    // so a place come back to can be reached.
    const near = (x, y, own = -1) => {
      if (!fresh()) return;
      const far = where.map(p => Math.hypot(p.x - x, p.y - y));
      let best = -1;
      far.forEach((d, i) => { if (d === d && (best < 0 || d < far[best])) best = i; });
      if (best < 0 || !(far[best] < 34)) { if (own >= 0) choose(own); return; }
      // Only visits to the very same spot, standing on each other, are one target.
      const here_ = trip.stops[best], same = trip.stops.map((stop, i) => i).filter(i => far[i] === far[i] && trip.stops[i].lat === here_.lat &&
        trip.stops[i].lon === here_.lon && Math.hypot(where[i].x - where[best].x, where[i].y - where[best].y) < 6);
      choose(same.length > 1 && same.includes(current) ? same[(same.indexOf(current) + 1) % same.length] : best);
    };
    let dragged = false;
    stage.addEventListener('click', event => {
      // A drag of the drawing was not a press.
      if (dragged) { dragged = false; return; }
      if (!event.target.closest('#drawn, #pins') || event.target.closest('button')) return;
      near(event.pageX, event.pageY);
    });
    // Over the drawing the pins stand in a layer of their own; on Apple's map they are Apple's to move.
    const pins = $('pins');
    let live = false, chart = null, whole = null, glide = 0;
    // ---- A country's name stands on its own land, away from the places: it tells how large the trip was.
    // Several spots are kept for each country, well inside its coast and apart from each other. The first of
    // them that is clear on the map as it is drawn is the one used, on Apple's map and on the drawing.
    const lands = [];
    // Its width is measured on the page itself, and again when the size of the text changes.
    const widthOf = name => {
      const ruler = stage.appendChild(make('span', 'land-name', name));
      ruler.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0';
      const half = (ruler.offsetWidth || [...name].length * 11) / 2 + 12;
      ruler.remove();
      return half;
    };
    const gauge = () => { for (const land of lands) land.half = widthOf(land.name); };
    if (atlas && trip.countries.length <= 3) {
      const inside = (shape, x, y) => {
        let within = false;
        for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
          const [xi, yi] = shape[i], [xj, yj] = shape[j];
          if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) within = !within;
        }
        return within;
      };
      // How far a spot is from the coast: from its lines, not only from their ends.
      const coast = (shape, x, y) => {
        let least = Infinity;
        for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
          const [ax, ay] = shape[j], dx = shape[i][0] - ax, dy = shape[i][1] - ay, long = dx * dx + dy * dy;
          const along = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)) : 0;
          least = Math.min(least, Math.hypot(x - ax - dx * along, y - ay - dy * along));
        }
        return least;
      };
      for (const country of trip.countries) {
        const shapes = (atlas.paths[country.code] || '').split('M').map(piece => (piece.match(/-?[0-9.]+,-?[0-9.]+/g) || []).map(pair => pair.split(',').map(Number)));
        const main = shapes.sort((a, b) => b.length - a.length)[0];
        if (!main || main.length < 3) continue;
        const xs = main.map(p => p[0]), ys = main.map(p => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), tries = [];
        for (let a = 1; a < 10; a++) for (let b = 1; b < 10; b++) {
          const spot = [x0 + (x1 - x0) * a / 10, y0 + (y1 - y0) * b / 10];
          if (inside(main, spot[0], spot[1])) tries.push(spot);
        }
        if (!tries.length) continue;
        // Far from the places, and well inside the coast.
        const clear = spot => Math.min(...points.map(p => Math.hypot(p[0] - spot[0], p[1] - spot[1])), Infinity);
        const ranked = tries.map(spot => ({spot, worth: Math.min(clear(spot), coast(main, spot[0], spot[1]) * 2.5)})).sort((a, b) => b.worth - a.worth);
        const apart = Math.hypot(x1 - x0, y1 - y0) * 0.14, chosen = [];
        for (const {spot} of ranked) if (chosen.length < 6 && chosen.every(other => Math.hypot(other[0] - spot[0], other[1] - spot[1]) >= apart)) chosen.push(spot);
        lands.push({name: country.name, half: widthOf(country.name), tries: chosen, drawn: pins.appendChild(make('span', 'land-name', country.name))});
      }
    }
    const layDrawn = () => {
      pins.hidden = live || !chart || !points.length;
      if (pins.hidden) return;
      const box = stage.getBoundingClientRect(), wide = stage.clientWidth || 1, tall = stage.clientHeight || 1;
      const onPage = p => ({x: box.left + scrollX + (p[0] - chart.left) / chart.width * wide, y: box.top + scrollY + (p[1] - chart.top) / chart.height * tall});
      const spots = points.map(onPage);
      faces.forEach((face, i) => {
        if (face.parentNode !== pins) pins.appendChild(face);
        face.style.left = (spots[i].x - box.left - scrollX - 26) + 'px';
        face.style.top = (spots[i].y - box.top - scrollY - 26) + 'px';
      });
      const {fits} = arrange(spots, null), standing = [];
      for (const land of lands) {
        const at = land.tries.map(onPage).find(p => fits(p, land.half, standing));
        land.drawn.hidden = !at;
        if (!at) continue;
        land.drawn.style.left = (at.x - box.left - scrollX) + 'px';
        land.drawn.style.top = (at.y - box.top - scrollY) + 'px';
        standing.push({x: at.x, y: at.y, half: land.half});
      }
    };
    // The drawing shows what `chart` says: the land and the route keep their lines at any scale.
    const gaze = () => {
      const svg = $('drawn').firstChild;
      if (svg && chart) svg.setAttribute('viewBox', [chart.left, chart.top, chart.width, chart.height].join(' '));
      layDrawn();
    };
    // The drawing follows the chosen place as Apple's map does: closer, the place in the middle of the clear part.
    const closeUp = i => {
      const tall = stage.clientHeight || 1, wide = stage.clientWidth || 1, {top, bottom, left, right} = covered();
      const share = Math.min(1, Math.max(0.42, 14 / whole.width)), width = whole.width * share, height = whole.height * share;
      return {left: points[i][0] - width * (left + (wide - left - right) / 2) / wide, top: points[i][1] - height * (top + (tall - top - bottom) / 2) / tall, width, height};
    };
    // In the map full screen, moved by the reader: a way back to the chosen place when it has left the part
    // that can be seen, and to the whole trip when no place is chosen and some of it has left.
    const recall = () => {
      const knob = $('recall'), was = knob.hidden;
      const lost = strayed && stage.classList.contains('full') && !stage.classList.contains('mapless') && trip.stops.length > 0 &&
        (current >= 0 ? !inSight.has(current) : inSight.size < trip.stops.length);
      if (lost) {
        knob.textContent = current >= 0 ? 'Show ' + trip.stops[current].name : 'Show whole trip';
        // It stands in the part of the map that nothing covers: under the heading, or beside it on a low screen.
        const part = covered(), clear = stage.clientWidth - part.left - part.right;
        knob.style.top = (part.top + 8) + 'px';
        knob.style.left = (part.left + clear / 2) + 'px';
        knob.style.maxWidth = Math.max(120, clear - 24) + 'px';
      } else if (document.activeElement === knob) $('shrink').focus();
      knob.hidden = !lost;
      // The markers, their names and the countries' names keep clear of it: they are placed again when it comes or goes.
      if (was !== knob.hidden) { if (live && apple) apple.lay(); else layDrawn(); }
    };
    $('recall').onclick = () => {
      strayed = false;
      if (apple && live) apple.go(current, false); else aimDrawn(true);
      recall();
    };
    const aimDrawn = moving => {
      if (!whole || live) return;
      const to = current >= 0 && points[current] ? closeUp(current) : whole, from = chart;
      cancelAnimationFrame(glide);
      if (!moving || still() || !from) { chart = to; gaze(); recall(); return; }
      const began = performance.now();
      const step = now => {
        const part = Math.min(1, (now - began) / 420), eased = part * (2 - part), between = key => from[key] + (to[key] - from[key]) * eased;
        chart = {left: between('left'), top: between('top'), width: between('width'), height: between('height')};
        gaze();
        if (part < 1) glide = requestAnimationFrame(step); else recall();
      };
      glide = requestAnimationFrame(step);
    };
    // When large text leaves the map too little room under the heading and above the cards, the stage grows.
    // On a wide, low screen the map's clear part is beside the heading, and nothing needs to grow.
    const roomy = () => {
      stage.style.minHeight = '';
      stage.classList.remove('tight');
      if (stage.classList.contains('mapless')) return;
      const taken = () => $('head').offsetHeight + (rail.hidden ? 0 : rail.offsetHeight);
      if (stage.classList.contains('full')) {
        // The heading keeps clear of Done, as wide as Done is at this size of text.
        stage.style.setProperty('--done', Math.ceil($('shrink').offsetWidth) + 'px');
        // Full screen cannot grow. Where the heading and the cards leave the map too little, the heading keeps
        // the trip's name alone and the cards a bounded part of the screen.
        if (!covered().beside && stage.clientHeight - taken() < 220) stage.classList.add('tight');
        return;
      }
      if (!covered().beside && stage.clientHeight - taken() < 200) stage.style.minHeight = (taken() + 230) + 'px';
    };
    const drawStage = () => {
      const tall = stage.clientHeight || 1, wide = stage.clientWidth || 1, {top, bottom, left, right, beside} = covered();
      // Beside the heading the pins need their own room above and below.
      whole = frame(wide / tall, (beside ? 44 : top) / tall, bottom / tall + (beside ? 0.12 : 0.04), beside ? 0.06 : 0.16, left / wide, right / wide);
      if (!whole) return;
      cancelAnimationFrame(glide);
      chart = current >= 0 && points[current] ? closeUp(current) : whole;
      sketch($('drawn'), chart, beside ? 20 : 15, true);
      layDrawn();
    };
    roomy();
    drawStage();
    // The drawing full screen can be moved and looked at closer, with a finger, two fingers or the wheel,
    // wherever on the map they land: on the land, on the route or on a place. Outside full screen the page
    // scrolls over it as over anything else.
    {
      const touches = new Map(), apart_ = '#rail, #head, .round, #recall';
      let grip = null, caught = false, over = null;
      const free = () => stage.classList.contains('full') && !live && chart && whole;
      const hold = () => {
        const all = [...touches.values()], mid = {x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length};
        return {chart, mid, far: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0};
      };
      // However it is moved, the middle of the clear part stays over the trip: within its places and, around
      // them, a third of what can be seen. Some of the journey is always within reach.
      const bound = view => {
        const wide = stage.clientWidth || 1, tall = stage.clientHeight || 1, {top, bottom, left, right} = covered();
        const fx = (left + (wide - left - right) / 2) / wide, fy = (top + (tall - top - bottom) / 2) / tall;
        const mx = view.width * Math.max(0.1, (wide - left - right) / wide) * 0.3, my = view.height * Math.max(0.1, (tall - top - bottom) / tall) * 0.3;
        const xs = bounds.map(p => p[0]), ys = bounds.map(p => p[1]);
        const cx = Math.max(Math.min(...xs) - mx, Math.min(Math.max(...xs) + mx, view.left + view.width * fx));
        const cy = Math.max(Math.min(...ys) - my, Math.min(Math.max(...ys) + my, view.top + view.height * fy));
        return {left: cx - view.width * fx, top: cy - view.height * fy, width: view.width, height: view.height};
      };
      // Some of the journey itself stays in the part of the map that can be seen: a place, or a stretch of the
      // route. Where a move would leave none there, the map stops at the nearest position that keeps some.
      const keep = view => {
        const wide = stage.clientWidth || 1, tall = stage.clientHeight || 1, {top, bottom, left, right} = covered();
        const l = view.left + view.width * (left + 28) / wide, r = view.left + view.width * (wide - right - 28) / wide;
        const t = view.top + view.height * (top + 28) / tall, b = view.top + view.height * (tall - bottom - 28) / tall;
        if (!(r > l && b > t) || !points.length) return view;
        let least = Infinity, dx = 0, dy = 0;
        const test = (x, y) => {
          const ax = x < l ? l - x : x > r ? r - x : 0, ay = y < t ? t - y : y > b ? b - y : 0, far = Math.hypot(ax, ay);
          if (far < least) { least = far; dx = ax; dy = ay; }
        };
        const grain = Math.max(0.01, Math.min(r - l, b - t) / 4);
        for (let k = 0; k < points.length && least > 0; k++) {
          test(points[k][0], points[k][1]);
          if (k + 1 === points.length) break;
          const [ax, ay] = points[k], [bx, by] = points[k + 1], parts = Math.min(400, Math.ceil(Math.hypot(bx - ax, by - ay) / grain));
          for (let s = 1; s < parts && least > 0; s++) test(ax + (bx - ax) * s / parts, ay + (by - ay) * s / parts);
        }
        return least > 0 && least < Infinity ? {left: view.left - dx, top: view.top - dy, width: view.width, height: view.height} : view;
      };
      // The spot of the map under the fingers stays under them, at any scale between the whole trip and close.
      const pull = (from, mid, scale) => {
        const box = stage.getBoundingClientRect(), wide = stage.clientWidth || 1, tall = stage.clientHeight || 1;
        const width = Math.max(Math.min(whole.width, Math.max(8, whole.width * 0.14)), Math.min(whole.width * 1.6, from.chart.width * scale)), height = width * tall / wide;
        const ax = from.chart.left + (from.mid.x - box.left) / wide * from.chart.width, ay = from.chart.top + (from.mid.y - box.top) / tall * from.chart.height;
        chart = keep(bound({left: ax - (mid.x - box.left) / wide * width, top: ay - (mid.y - box.top) / tall * height, width, height}));
        strayed = true;
        gaze();
        recall();
      };
      stage.addEventListener('pointerdown', event => {
        if (!free() || event.target.closest(apart_)) return;
        touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
        if (caught) { try { stage.setPointerCapture(event.pointerId); } catch { /* the finger is followed without it */ } }
        grip = hold();
        if (touches.size === 1) { dragged = false; caught = false; clearTimeout(over); }
      });
      stage.addEventListener('pointermove', event => {
        if (!grip || !touches.has(event.pointerId)) return;
        touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
        const now = hold();
        if (!dragged && Math.hypot(now.mid.x - grip.mid.x, now.mid.y - grip.mid.y) < 8 && Math.abs(now.far - grip.far) < 8) return;
        if (!caught) {
          // Only now is it a drag, also when it began on a place: the fingers are followed wherever they go,
          // and a map on its way stops where it is.
          caught = true;
          cancelAnimationFrame(glide);
          grip = {chart, mid: grip.mid, far: grip.far};
          for (const id of touches.keys()) { try { stage.setPointerCapture(id); } catch { /* followed without it */ } }
        }
        dragged = true;
        pull(grip, now.mid, grip.far && now.far ? grip.far / now.far : 1);
      });
      const drop = event => {
        if (!touches.delete(event.pointerId)) return;
        grip = touches.size ? hold() : null;
        // The press a drag ends in is not a choice. Where no press follows, the drag is over all the same.
        if (!touches.size && dragged) { clearTimeout(over); over = setTimeout(() => { dragged = false; }, 350); }
      };
      stage.addEventListener('pointerup', drop);
      stage.addEventListener('pointercancel', event => { drop(event); dragged = false; });
      stage.addEventListener('wheel', event => {
        if (!free() || event.target.closest(apart_)) return;
        event.preventDefault();
        cancelAnimationFrame(glide);
        const mid = {x: event.clientX, y: event.clientY};
        pull({chart, mid}, mid, Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * 0.004));
      }, {passive: false});
      // Apple's map full screen is Apple's to move: a finger or the wheel on it means the reader moved it.
      const moved = event => { if (live && stage.classList.contains('full') && event.target.closest('#apple')) strayed = true; };
      stage.addEventListener('pointerdown', moved, true);
      stage.addEventListener('wheel', moved, {capture: true, passive: true});
    }
    $('expand').hidden = !trip.stops.length || !atlas;
    // With neither map the first screen is the heading and the cards: the trip, place by place.
    stage.classList.toggle('mapless', !atlas);
    // The map that is not on screen is out of reach, for a finger and for the keyboard.
    const drawing = on => {
      $('drawn').inert = !on; $('drawn').setAttribute('aria-hidden', String(!on));
      $('apple').inert = on; $('apple').setAttribute('aria-hidden', String(on));
    };
    drawing(true);

    // ---- Apple's map: the land from above, under the same route and pins.
    const reach = (() => {
      if (!trip.stops.length) return 1;
      const lats = trip.stops.map(s => s.lat), lons = trip.stops.map(s => s.lon);
      return Math.min(1.5, Math.max(0.03, Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lons) - Math.min(...lons)) * 0.25));
    })();
    const calm = () => ({mapType: mapkit.Map.MapTypes.Satellite,
      showsCompass: mapkit.FeatureVisibility.Hidden, showsScale: mapkit.FeatureVisibility.Hidden,
      showsZoomControl: false, showsMapTypeControl: false, showsPointsOfInterest: false,
      isRotationEnabled: false, isScrollEnabled: false, isZoomEnabled: false});
    const stroke = (at, width, colour, opacity) => new mapkit.PolylineOverlay(at,
      {style: new mapkit.Style({lineWidth: width, strokeColor: colour, strokeOpacity: opacity, lineJoin: 'round', lineCap: 'round'})});
    const marker = (at, element, size) => new mapkit.Annotation(at, () => element,
      {anchorOffset: new DOMPoint(0, -size / 2), size: {width: size, height: size}, calloutEnabled: false, displayPriority: 1000});
    const aim = (map, marks, at, i, moving) => {
      // Room around the places for their pins, and under them for their names.
      const low = covered().low;
      if (i < 0) map.showItems(marks, {animate: moving, padding: new mapkit.Padding(low ? 26 : 44, low ? 30 : 48, low ? 40 : 64, low ? 30 : 48), minimumSpan: new mapkit.CoordinateSpan(reach * 2, reach * 2)});
      else map.setRegionAnimated(new mapkit.CoordinateRegion(at[i], new mapkit.CoordinateSpan(reach, reach)), moving);
    };
    let film = null, large = null;
    // Set by the player: puts the drawing, or the list of places, behind the screen it shows when its map is lost.
    let reground = () => {};
    // The map full screen, while it is open.
    let fullLayer = null;
    const startApple = () => {
      // Without Apple's map the drawing stays, under the same pins, and opens full screen too.
      const fail = () => {
        apple = null;
        live = false;
        if (film) { film.end(); film = null; }
        stage.classList.remove('live');
        drawing(true);
        $('apple').hidden = true;
        if (!atlas) {
          // With no drawing either, the first screen is the heading and the cards again, in the page's own
          // flow, and the way back says so.
          stage.classList.add('mapless');
          stage.style.minHeight = '';
          $('expand').hidden = true;
          // The map full screen has nothing left to show. With nothing over it, it closes. With the player or a
          // photograph over it, that stays where it is: the empty map is put away under it, and is passed on
          // the way back.
          if (fullLayer) {
            if (layers[layers.length - 1] === fullLayer) leave();
            else { const under = fullLayer; under.close(); under.close = () => {}; under.hollow = true; }
          }
          back();
          reground();
          return;
        }
        $('expand').hidden = stage.classList.contains('full');
        drawStage();
        reground();
      };
      mapkit.addEventListener('error', fail);
      mapkit.init({authorizationCallback: done => done(tripMapToken)});
      $('apple').hidden = false;
      const at = trip.stops.map(s => new mapkit.Coordinate(s.lat, s.lon));
      const map = new mapkit.Map($('apple'), calm());
      // The map is framed by the places from the start; their pins come to it when it has drawn.
      const anchors = at.map(spot => new mapkit.Annotation(spot, () => make('span', 'anchor'),
        {size: {width: 2, height: 2}, calloutEnabled: false, enabled: false, displayPriority: 1000}));
      const marks = faces.map((face, i) => marker(at[i], face, 52));
      if (at.length > 1) map.addOverlays([stroke(at, 7, '#fffaf0', 1), stroke(at, 3.5, '#d55d45', 1)]);
      map.addAnnotations(anchors);
      // Each country's name is Apple's to carry, at whichever of its spots is clear.
      const named = lands.map(land => {
        const label = make('span', 'land-name', land.name);
        const spots = land.tries.map(spot => new mapkit.Coordinate(84 - spot[1] * 142 / atlas.height, spot[0] * 360 / atlas.width - 180));
        const note = new mapkit.Annotation(spots[0], () => label, {calloutEnabled: false, enabled: false, displayPriority: 1});
        map.addAnnotation(note);
        return {label, spots, note, source: land, at: 0};
      });
      // `moving`: while the map is on its way a name keeps its spot if it can, and is settled when the map is.
      const part = moving => {
        const box = stage.getBoundingClientRect(), {left, bottom} = covered();
        // Apple's mark stands in the lower left corner of the part the map was given.
        const given = $('apple').querySelector('.mk-controls-container'), mark = given ? given.getBoundingClientRect() : null;
        const logo = mark ? {left: mark.left + scrollX, right: mark.left + scrollX + 116, top: mark.bottom + scrollY - 38, bottom: mark.bottom + scrollY + 4}
          : {left: box.left + scrollX + left + 6, right: box.left + scrollX + left + 122, top: box.bottom + scrollY - bottom - 78, bottom: box.bottom + scrollY - bottom - 36};
        const {fits} = arrange(at.map(spot => map.convertCoordinateToPointOnPage(spot)), logo), standing = [];
        // A country's name gives way where a pin, its name or the cards stand: it tries its next spot.
        for (const land of named) {
          const order = land.spots.map((spot, n) => n);
          if (moving) order.sort((a, b) => (b === land.at) - (a === land.at));
          let found = -1, p = null;
          for (const n of order) {
            p = map.convertCoordinateToPointOnPage(land.spots[n]);
            if (fits(p, land.source.half, standing)) { found = n; break; }
          }
          land.label.style.visibility = found < 0 ? 'hidden' : '';
          if (found < 0) continue;
          if (found !== land.at) { land.at = found; land.note.coordinate = land.spots[found]; }
          standing.push({x: p.x, y: p.y, half: land.source.half});
        }
        if (!moving) recall();
      };
      // While the map moves, by itself or under a finger, the pins are placed again at every step: one comes
      // when its place comes into view and goes when it leaves.
      let roll = 0;
      const rolling = () => { if (live) part(true); roll = requestAnimationFrame(rolling); };
      map.addEventListener('region-change-start', () => { if (!roll) roll = requestAnimationFrame(rolling); });
      map.addEventListener('region-change-end', () => { cancelAnimationFrame(roll); roll = 0; if (live) part(); });
      map.addEventListener('single-tap', event => { if (live && event.pointOnPage) near(event.pointOnPage.x, event.pointOnPage.y); });
      // The drawing gives way only when the real map has drawn itself. Then the pins move to it.
      let arrived = false;
      map.addEventListener('complete', () => {
        if (arrived || !apple) return;
        arrived = true;
        live = true;
        pins.hidden = true;
        for (const face of faces) { face.style.left = ''; face.style.top = ''; }
        map.addAnnotations(marks);
        part();
        stage.classList.add('live');
        stage.classList.remove('mapless');
        drawing(false);
        // Apple's map can be opened full screen even where the drawing could not be made.
        if (!stage.classList.contains('full')) $('expand').hidden = false;
      });
      const pad = () => {
        const {top, bottom, left, right} = covered();
        // Under each pin stands its name: the map leaves room for it above the cards.
        map.padding = new mapkit.Padding(Math.max(0, top - 12), right + 12, bottom + 36, left + 12);
      };
      apple = {
        pad,
        go(i, quick) {
          aim(map, anchors, at, i, !still() && !quick);
          // The chosen pin changes at once; the others follow when the map has settled.
          if (live) part();
        },
        free(on) { map.isScrollEnabled = on; map.isZoomEnabled = on; },
        // The pins and the names placed again where the map stands, as when something came to stand over it.
        lay() { if (live) part(true); }
      };
      pad();
      apple.go(current, true);
      // A map that arrives while the stage is already full screen can be moved at once.
      apple.free(stage.classList.contains('full'));
    };
    // Apple's map does not draw a route the short way across the date line: there the drawing stays.
    if (typeof tripMapToken === 'string' && tripMapToken && trip.stops.length && !wraps) {
      window.initMapKit = () => { try { startApple(); } catch { apple = null; $('apple').hidden = true; } };
      const script = make('script');
      script.src = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.core.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.callback = 'initMapKit';
      script.dataset.libraries = 'map,annotations,overlays';
      document.head.appendChild(script);
    }
    // While the page is on its way to paper the map stays as it was drawn for paper.
    let again = null, printing = false;
    const relay = new ResizeObserver(() => {
      clearTimeout(again);
      again = setTimeout(() => { if (printing) return; strayed = false; measure(); gauge(); roomy(); drawStage(); if (apple) { apple.pad(); apple.go(current, true); } through(); recall(); }, 150);
    });
    // The heading and the cards grow with the size of the text: the map's clear part changes with them.
    for (const part of [stage, $('head'), rail]) relay.observe(part);

    // The map full screen: there Apple's map can be moved and zoomed.
    $('expand').onclick = () => {
      stage.classList.add('full');
      $('expand').hidden = true;
      $('shrink').hidden = false;
      if (apple) apple.free(true);
      strayed = false;
      roomy();
      fullLayer = enter(() => {
        fullLayer = null;
        stage.classList.remove('full', 'tight');
        $('shrink').hidden = true;
        // With no map left to open, the first screen is the heading and the cards.
        const none = stage.classList.contains('mapless');
        $('expand').hidden = none;
        if (apple) apple.free(false);
        strayed = false;
        recall();
        const to = none ? cards[0] && (cards[0].querySelector('.main') || cards[0]) : $('expand');
        if (to) to.focus();
      }, 'body > header, .journal, #discover, #footnote, #to-map, body > footer');
      $('shrink').focus();
    };
    $('shrink').onclick = leave;

    // The way back to the map, while the journal is being read: it names the place being read.
    // It is offered between the map and the invitation, not over either.
    let above = true, within = false, inviting = false;
    const back = () => {
      $('to-map').hidden = above || !within || inviting;
      // With no map there is no map to go back to: the way back leads to the trip's first screen.
      $('to-map').textContent = stage.classList.contains('mapless') ? '↑ Trip overview' : reading >= 0 ? '↑ ' + trip.stops[reading].name + ' on the map' : '↑ Map';
    };
    new IntersectionObserver(([seen]) => { above = seen.isIntersecting; back(); }).observe(stage);
    new IntersectionObserver(([seen]) => { within = seen.isIntersecting; back(); }).observe(document.querySelector('.journal'));
    new IntersectionObserver(([seen]) => { inviting = seen.isIntersecting; back(); }).observe($('discover'));
    // The place being read is the last one whose start has passed the reading line, whatever was seen first.
    if (places.length) {
      let asked = false;
      const read = () => {
        asked = false;
        const line = innerHeight * 0.4;
        let now = -1;
        places.forEach((place, i) => { if (place.getBoundingClientRect().top <= line) now = i; });
        if (now !== reading) { reading = now; back(); }
      };
      addEventListener('scroll', () => { if (!asked) { asked = true; requestAnimationFrame(read); } }, {passive: true});
      addEventListener('resize', read);
      read();
    }
    $('to-map').onclick = () => {
      scrollTo({top: 0, behavior: still() ? 'auto' : 'smooth'});
      if (reading >= 0) choose(reading);
      // The focus returns with the reader: to the card of the place that was being read, or to the first.
      const card = cards[reading >= 0 ? reading + 1 : 0], main = card && (card.querySelector('.main') || card);
      if (main) main.focus({preventScroll: true});
    };

    // Paper needs every photograph, and the map as a drawing. A photograph that cannot be had is named.
    // Every photograph has its own result, also one that failed before the print was asked for.
    const count = n => n + (n === 1 ? ' photo' : ' photos');
    // What a print leaves out is written on the print itself.
    const warn = () => {
      const failed = shots.filter(shot => shot.state === 'lost').length;
      const late = shots.filter(shot => shot.state !== 'lost' && shot.state !== 'here').length;
      const parts = [failed ? failed + ' could not be loaded' : '', late ? late + (late === 1 ? ' was' : ' were') + ' still loading' : ''].filter(Boolean);
      $('print-warning').textContent = parts.length ? (failed + late) + ' of ' + count(shots.length) + ' ' + (failed + late === 1 ? 'is' : 'are') + ' not on this print: ' + parts.join(', ') + '.' : '';
      $('print-warning').hidden = !parts.length;
      return failed + late;
    };
    // Every photograph is asked for, by the one way every photograph is fetched, and all of them together are
    // waited for no longer than fifteen seconds. One that failed before is tried once more, at a fresh address
    // when the trip is a stored one (`renewed`: the addresses are fresh already). Every photograph then has a
    // result of its own, and the print says what it lacks.
    const gather = async renewed => {
      await Promise.race([
        Promise.all(shots.map(shot => shot.load(shot.lost ? {total: 13000, fresh: !renewed, asIs: renewed} : {total: 13000}))),
        new Promise(done => setTimeout(done, 15000))
      ]);
      if (gone) return;
      const missing = warn();
      $('print-note').textContent = missing ? missing + ' of ' + count(shots.length) + ' could not be included.' : '';
    };
    let preparing = false;
    $('print').onclick = async () => {
      if (preparing) return;
      preparing = true;
      try {
        // A stored trip is asked for once more first. One that was withdrawn is not printed: the page says it is
        // no longer shared. One that cannot be checked is not printed either, and stays on the page.
        let renewed = false;
        if (storedId) {
          $('print-note').textContent = 'Checking the trip…';
          const {state, found} = await recheck();
          if (state === 'gone') return;
          const unsure = 'Couldn’t check whether this trip is still shared. Try again.';
          if (state !== 'here' || !found || !renewFrom) { $('print-note').textContent = unsure; return; }
          // A trip changed since it was opened is drawn again from the start, and not printed as it was.
          if (!renewFrom(found)) { $('print-note').textContent = unsure; return; }
          renewed = true;
        }
        if (shots.length) $('print-note').textContent = 'Preparing the photos…';
        else $('print-note').textContent = '';
        await gather(renewed);
        if (!gone) window.print();
      } finally { preparing = false; }
    };
    addEventListener('beforeprint', () => {
      printing = true;
      // The browser's own Print command does not wait: what is already here is printed, the rest is asked for,
      // and the print says what it lacks.
      for (const shot of shots) if (shot.state === 'idle') shot.load();
      warn();
      const paper = frame(1.5, 0.1, 0.1, 0.12);
      if (paper) sketch($('drawn'), paper, 19, false);
    });
    addEventListener('afterprint', () => { printing = false; $('print-warning').hidden = true; drawStage(); });

    // ---- One photograph, whole. Nothing moves by itself: swipe or the arrows
    // for the next, pinch or double-tap to look closer, drag when close.
    // `wanted` is the photograph asked for, at once; `looking` the one on screen, once it can be shown.
    let wanted = -1, looking = -1, opened = -1, zoom = 1, panX = 0, panY = 0, asked = 0, noted = false, calm_ = null, taught = false;
    let pic = $('viewer-photo'), bare_ = null;
    const table = $('viewer-stage');
    // The photograph is shown whole, so there is empty screen beside it: its own size decides how far it moves.
    const set = () => {
      const wide = table.clientWidth, tall = table.clientHeight, scale = Math.min(wide / (pic.naturalWidth || wide), tall / (pic.naturalHeight || tall));
      const maxX = Math.max(0, ((pic.naturalWidth || wide) * scale * zoom - wide) / 2), maxY = Math.max(0, ((pic.naturalHeight || tall) * scale * zoom - tall) / 2);
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
      pic.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')';
      const close = zoom > 1.01;
      viewer.classList.toggle('zoomed', close);
      $('viewer-reset').hidden = !close;
      $('viewer-play').hidden = close;
      // Play starts from a photograph on screen: until one is there, and while the one asked for cannot be
      // had, there is none.
      $('viewer-play').disabled = looking < 0 || pic.hidden;
      // An arrow that leads nowhere, or that cannot be seen, is not there at all.
      $('viewer-prev').hidden = close || wanted <= 0;
      $('viewer-next').hidden = close || wanted >= shots.length - 1;
      // Words that cannot be seen cannot be reached either.
      $('viewer-caption').inert = close || viewer.classList.contains('bare');
    };
    new ResizeObserver(() => { if (!viewer.hidden) set(); }).observe(table);
    // The arrows step back after a moment; a tap, a key or a new photograph brings them out again.
    const wake = () => {
      if (viewer.classList.contains('bare')) { viewer.classList.remove('bare'); $('viewer-caption').inert = zoom > 1.01; }
      viewer.classList.remove('quiet');
      clearTimeout(calm_);
      calm_ = setTimeout(() => viewer.classList.add('quiet'), 3200);
    };
    const note = () => {
      const stop = shots[looking] && trip.stops[shots[looking].stop], has = Boolean(stop && stop.line);
      $('viewer-note').hidden = !has;
      $('viewer-noted').hidden = !has || !noted;
      $('viewer-noted').textContent = has ? stop.line : '';
      $('viewer-note').textContent = noted ? 'Hide note' : (trip.name ? trip.name + '’s note' : 'Note') + ' on ' + (stop ? stop.name : '');
      $('viewer-note').setAttribute('aria-expanded', String(has && noted));
    };
    const total = n => (n + 1) + ' of ' + shots.length + (shots.length === 1 ? ' photo' : ' photos');
    // While the photograph asked for is on its way, the one on screen keeps everything that is its own: its
    // count, its words, its note. The wait is said over it. Only with nothing on screen is the count the new one.
    const wait = again => {
      viewer.classList.add('waiting');
      $('viewer-loading').hidden = false;
      $('viewer-status').textContent = 'Loading photo ' + (wanted + 1) + ' of ' + shots.length + '.';
      if (looking < 0) { $('viewer-count').textContent = total(wanted); $('viewer-words').hidden = true; }
      if (looking < 0 || again) $('viewer-missing').hidden = true;
    };
    const view = (n, again) => {
      if (n < 0 || n >= shots.length || viewer.hidden) return;
      // Nothing of a photograph that could not be had stays when the reader moves on: not its count, not its
      // words, not its way to try again. The wait for the next one is said at once.
      if (looking >= 0 && pic.hidden && n !== looking) looking = -1;
      // Back at the photograph that is still on screen: nothing is fetched, the wait for the other one is over,
      // and whatever was on its way is nobody's. The photograph keeps its words, its note and its count.
      if (!again && n === looking && !pic.hidden) {
        wanted = n;
        asked++;
        viewer.classList.remove('waiting');
        $('viewer-loading').hidden = true;
        const here = shots[n];
        $('viewer-status').textContent = [trip.stops[here.stop].name, 'Photo ' + (n + 1) + ' of ' + shots.length, here.photo.line].filter(Boolean).join('. ') + '.';
        set();
        return;
      }
      // Every step counts at once, also while a photograph is still on its way.
      wanted = n;
      const ask = ++asked, shot = shots[n], stop = trip.stops[shot.stop];
      set();
      // The photograph and its words change together, once the photograph can be shown. A step, a close or a
      // new opening since it was asked for makes this answer nobody's.
      const put = got => {
        if (ask !== asked || viewer.hidden || gone) return;
        viewer.classList.remove('waiting');
        $('viewer-loading').hidden = true;
        $('viewer-words').hidden = false;
        if (looking < 0 || shots[looking].stop !== shot.stop) noted = false;
        looking = n;
        zoom = 1; panX = panY = 0;
        // A gesture belongs to the photograph it began on.
        rest();
        if (got) {
          // The decoded photograph itself goes on screen: nothing is fetched a second time.
          got.id = 'viewer-photo';
          got.draggable = false;
          pic.replaceWith(got);
          pic = got;
        }
        pic.hidden = !got;
        const fine = Boolean(got);
        $('viewer-missing').hidden = fine;
        // Nothing to pinch on a photograph that is not there.
        if (!fine) { $('viewer-hint').hidden = true; viewer.classList.remove('bare'); }
        // Once, for a finger, when a photograph is there to be moved: how to move and how to look closer.
        else if (!taught && matchMedia('(pointer: coarse)').matches) {
          taught = true;
          $('viewer-hint').textContent = shots.length > 1 ? 'Swipe for more · Pinch to zoom' : 'Pinch to zoom';
          $('viewer-hint').hidden = false;
          setTimeout(() => { $('viewer-hint').hidden = true; }, 3600);
        }
        pic.alt = shot.photo.line || 'Photo ' + (shot.k + 1) + ' of ' + shot.of + ', ' + stop.name;
        $('viewer-count').textContent = total(n);
        $('viewer-place').textContent = stop.name;
        $('viewer-when').textContent = [tripLink.span(trip, stop), shot.of > 1 ? (shot.k + 1) + ' of ' + shot.of + ' here' : '',
          stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');
        $('viewer-said').textContent = shot.photo.line;
        $('viewer-said').hidden = !shot.photo.line;
        note();
        set();
        wake();
        $('viewer-words').scrollTop = 0;
        $('viewer-status').textContent = [stop.name, 'Photo ' + (n + 1) + ' of ' + shots.length, fine ? shot.photo.line : 'Photo unavailable'].filter(Boolean).join('. ') + '.';
        for (const near of [n + 1, n - 1]) if (shots[near]) new Image().src = shots[near].photo.src;
      };
      // With nothing on screen, or a photograph tried again, the wait is said at once; otherwise after a moment.
      if (looking < 0 || again) wait(again); else setTimeout(() => { if (ask === asked && looking !== n) wait(); }, 350);
      fetched(shot.photo, again ? {fresh: true} : {}).then(put, () => put(null));
    };
    function look(n) {
      viewer.hidden = false;
      // Nothing of the photograph looked at before stays: not its picture, its words, its note or its zoom.
      looking = -1;
      opened = n;
      noted = false;
      zoom = 1; panX = panY = 0;
      pic.hidden = true;
      pic.removeAttribute('src');
      rest();
      $('viewer-hint').hidden = true;
      enter(() => {
        viewer.hidden = true;
        clearTimeout(calm_);
        rest();
        asked++;
        // The journal is where it was, and so is the focus: on the photograph that was opened.
        if (shots[opened]) shots[opened].button.focus({preventScroll: true});
      }, 'body > header, main, #to-map, body > footer');
      view(n);
      $('viewer-close').focus();
    }
    const closer = (to, x, y) => {
      // Nothing to look closer at when the photograph is not there.
      if (pic.hidden) return;
      // The spot under the finger stays under it.
      const cx = x - table.clientWidth / 2, cy = y - table.clientHeight / 2, qx = (cx - panX) / zoom, qy = (cy - panY) / zoom;
      zoom = Math.max(1, Math.min(4, to));
      panX = zoom === 1 ? 0 : cx - qx * zoom;
      panY = zoom === 1 ? 0 : cy - qy * zoom;
      set();
    };
    $('viewer-close').onclick = leave;
    $('viewer-prev').onclick = () => view(wanted - 1);
    $('viewer-next').onclick = () => view(wanted + 1);
    // The photograph that failed is the one tried again, whatever has been asked for since.
    $('viewer-again').onclick = () => view(looking >= 0 ? looking : wanted, true);
    // Play starts from the photograph on screen, not from one still on its way.
    $('viewer-play').onclick = () => { const on = shots[looking]; if (on) show(on.slide, $('viewer-play')); };
    $('viewer-reset').onclick = () => { closer(1, table.clientWidth / 2, table.clientHeight / 2); $('viewer-close').focus(); };
    $('viewer-note').onclick = () => { noted = !noted; note(); };
    viewer.addEventListener('focusin', wake);
    viewer.addEventListener('keydown', event => {
      wake();
      if (event.key === '+' || event.key === '=') closer(zoom * 1.5, table.clientWidth / 2, table.clientHeight / 2);
      else if (event.key === '-') closer(zoom / 1.5, table.clientWidth / 2, table.clientHeight / 2);
      else if (event.key === '0') closer(1, 0, 0);
    });
    const fingers = new Map();
    let pinch = null, drag = null, tapped = 0;
    // Nothing of a gesture outlives the photograph it was made on, or the viewer: not its fingers, not a tap
    // waiting to be told from a double tap.
    const rest = () => { fingers.clear(); pinch = null; drag = null; tapped = 0; clearTimeout(bare_); viewer.classList.remove('moving'); };
    // A reader who has swiped or looked closer needs no telling how.
    const learnt = () => { taught = true; $('viewer-hint').hidden = true; };
    const apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const middle = () => { const [a, b] = [...fingers.values()]; return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; };
    table.addEventListener('pointerdown', event => {
      fingers.set(event.pointerId, {x: event.clientX, y: event.clientY});
      viewer.classList.add('moving');
      if (fingers.size === 2 && !pic.hidden) {
        const mid = middle();
        // What lies between the two fingers stays between them.
        pinch = {far: apart() || 1, zoom, qx: (mid.x - table.clientWidth / 2 - panX) / zoom, qy: (mid.y - table.clientHeight / 2 - panY) / zoom};
        drag = null;
        learnt();
      } else if (fingers.size === 1) drag = {x: event.clientX, y: event.clientY, panX, panY};
    });
    table.addEventListener('pointermove', event => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, {x: event.clientX, y: event.clientY});
      if (pinch && fingers.size === 2 && !pic.hidden) {
        const mid = middle();
        zoom = Math.max(1, Math.min(4, pinch.zoom * apart() / pinch.far));
        panX = mid.x - table.clientWidth / 2 - pinch.qx * zoom;
        panY = mid.y - table.clientHeight / 2 - pinch.qy * zoom;
        set();
      } else if (drag && zoom > 1.01 && !pic.hidden) { panX = drag.panX + event.clientX - drag.x; panY = drag.panY + event.clientY - drag.y; set(); }
    });
    const lift = event => {
      if (!fingers.delete(event.pointerId)) return;
      if (!fingers.size) viewer.classList.remove('moving');
      if (pinch) {
        pinch = null;
        if (zoom < 1.05) { zoom = 1; panX = panY = 0; set(); }
        // The finger that stays goes on moving the photograph from where it is. Its release is neither a tap nor a swipe.
        const [rest] = [...fingers.values()];
        drag = rest ? {x: rest.x, y: rest.y, panX, panY, after: true} : null;
        return;
      }
      if (!drag || drag.after || event.type === 'pointercancel') { drag = null; return; }
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y, near = Math.hypot(dx, dy) < 8;
      drag = null;
      if (zoom <= 1.01 && Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) { learnt(); view(wanted + (dx < 0 ? 1 : -1)); return; }
      if (!near) return;
      // A second tap soon after the first looks closer at that spot, or steps back. One tap alone clears the
      // photograph of its words and arrows, and the next brings them back.
      clearTimeout(bare_);
      if (Date.now() - tapped < 320) {
        tapped = 0;
        wake();
        learnt();
        closer(zoom > 1.01 ? 1 : 2.5, event.clientX, event.clientY);
        return;
      }
      tapped = Date.now();
      // With the arrows stepped back, a tap brings them out. Only with everything in view does a tap clear the
      // photograph of its words and arrows.
      if (viewer.classList.contains('bare') || pic.hidden || zoom > 1.01 || (shots.length > 1 && viewer.classList.contains('quiet'))) { wake(); return; }
      bare_ = setTimeout(() => {
        if (viewer.hidden || pic.hidden || zoom > 1.01) return;
        viewer.classList.add('bare');
        $('viewer-caption').inert = true;
      }, 330);
    };
    table.addEventListener('pointerup', lift);
    table.addEventListener('pointercancel', lift);

    // ---- Play the trip: one screen at a time. Each place arrives on the map, then its photographs.
    const read = text => text ? Math.max(6000, 2400 + text.trim().split(/\s+/).length * 380) : 0;
    const pace = (slide, said) => slide.kind === 'title' ? Math.max(3800, read(said)) : slide.kind === 'place' ? Math.max(3800, read(said)) : Math.max(4200, read(said));
    // `at` is the screen asked for, at once; `onScreen` the one that is shown, once its photograph can be.
    // Whatever acts on what the reader sees goes by the second.
    let at = 0, onScreen = -1, playing = false, paused = false, armed = false, timer = null, started = 0, left = 0, turn = 0, opener = null, flying = -1, hinted = false;
    let touching = false, taken = false, lostFilm = false, waiting = null, mayInset = false;
    // `waiting` is a screen that is ready and held back, with which screen it is. `interim`: the first screen
    // stands with its words while its photograph is still on its way. `span`: how many names the list of places
    // shows around the one that matters.
    let interim = false, span = 2;
    // What the screen on screen says of itself, for when a wait that was spoken of is over without a change.
    let saidOn = '';
    // A finger lifted on a button or a link of the screen: the press the browser reports for it is still to come.
    let due = null;
    // A finger is on the screen, whether or not the clock was running under it.
    const held = () => hands.size > 0 || taken;
    const kindOn = () => (slides[onScreen] || slides[at]).kind;
    const hintText = $('story-hint').textContent;
    const small = plain ? tracker($('story-inset-map'), 13, {lone: true}) : null;
    // The player's drawing fills its own screen, whatever its shape. Its places stand in the part
    // nothing covers: under the bar at the top and above the words, however long the words are.
    // What stands at the top of the player is measured, not supposed: the bar, and under it the small map or
    // the notice of a photograph that could not be had, when they are shown.
    const bar = () => Math.max(0, story.querySelector('.story-top').getBoundingClientRect().bottom - story.getBoundingClientRect().top);
    const upper = () => {
      const from = story.getBoundingClientRect().top;
      let low = bar();
      for (const id of ['story-inset', 'story-missing']) if (!$(id).hidden) low = Math.max(low, $(id).getBoundingClientRect().bottom - from);
      return low;
    };
    let drawnFor = 0, drawnTop = 0;
    const sheet = (under, over) => {
      if (!atlas || !trip.stops.length) return null;
      const tall = Math.max(1, story.clientHeight), wide = story.clientWidth;
      drawnFor = under === undefined ? tall * 0.44 : under;
      drawnTop = over === undefined ? upper() : over;
      const view = frame(wide / tall, (drawnTop + 24) / tall, (drawnFor + 34) / tall, 0.14);
      return view ? tracker($('story-drawn'), 30, {named: true}, view) : null;
    };
    // The player's maps are pictures: nothing in them is to be reached.
    $('story-map').inert = true;
    $('story-map').setAttribute('aria-hidden', 'true');
    const startFilm = () => {
      const where = trip.stops.map(s => new mapkit.Coordinate(s.lat, s.lon));
      const map = new mapkit.Map($('story-apple'), calm());
      // The road ahead is faint; the road travelled is drawn over it.
      const casing = stroke([where[0], where[0]], 7, '#fffaf0', 1), done = stroke([where[0], where[0]], 3.5, '#d55d45', 1);
      if (where.length > 1) map.addOverlays([stroke(where, 3, '#fffaf0', 0.5), casing, done]);
      const dots = trip.stops.map((stop, i) => {
        const dot = make('span', 'dot');
        dot.append(make('b', '', String(i + 1)), make('span', 'name', stop.name));
        return dot;
      });
      const marks = dots.map((dot, i) => marker(where[i], dot, 26));
      map.addAnnotations(marks);
      let run = 0, ready = false;
      // This map shows itself once it has drawn. Until then, and if it never does, the drawing is the map.
      const lose = () => {
        if (film !== made_) return;
        film = null;
        lostFilm = true;
        made_.end();
        ground();
      };
      const late = setTimeout(() => { if (!ready) lose(); }, 9000);
      map.addEventListener('complete', () => {
        if (ready) return;
        ready = true;
        clearTimeout(late);
        $('story-map').classList.add('live');
      });
      // The road travelled: every place up to `reached`, then `share` of the way to the next.
      const travelled = (reached, share) => {
        const road = where.slice(0, Math.max(1, reached + 1));
        if (share > 0 && reached >= 0 && reached + 1 < where.length) {
          const a = where[reached], b = where[reached + 1];
          road.push(new mapkit.Coordinate(a.latitude + (b.latitude - a.latitude) * share, a.longitude + (b.longitude - a.longitude) * share));
        }
        if (road.length < 2) road.push(road[0]);
        casing.points = road;
        done.points = road;
      };
      const mark = reached => dots.forEach((dot, k) => { dot.className = 'dot' + (k === reached ? ' now' : reached < 0 || k < reached ? ' passed' : ''); });
      const settle = reached => {
        run++;
        mark(reached);
        travelled(reached < 0 ? where.length - 1 : reached, 0);
        aim(map, marks, where, reached, false);
      };
      const made_ = {
        pad(top, bottom) { map.padding = new mapkit.Padding(top, 24, bottom, 24); },
        settle,
        // The last leg is drawn as the map travels along it.
        go(reached, moving) {
          if (!moving || reached < 1) { settle(reached); return; }
          const mine = ++run, began = performance.now();
          mark(reached);
          aim(map, marks, where, reached, true);
          const step = now => {
            if (mine !== run) return;
            const share = Math.min(1, (now - began) / 1100);
            travelled(reached - 1, share);
            if (share < 1) requestAnimationFrame(step); else travelled(reached, 0);
          };
          requestAnimationFrame(step);
        },
        end() {
          run++;
          clearTimeout(late);
          $('story-map').classList.remove('live');
          try { map.destroy(); } catch { /* already gone */ }
          $('story-apple').replaceChildren();
        }
      };
      return made_;
    };
    // The player's map: the drawing from the first moment, Apple's over it once Apple's has drawn.
    // Both are kept on the same place, so either can be the one on screen.
    const both = {
      pad(top, bottom) { if (film) film.pad(top, bottom); },
      settle(reached) { if (film) film.settle(reached); if (large) large.settle(reached); },
      go(reached, moving) { if (film) film.go(reached, moving); if (large) large.go(reached); }
    };
    const flight = () => {
      if (!large) large = sheet();
      if (!film && apple && !lostFilm) { try { film = startFilm(); } catch { film = null; lostFilm = true; } }
      return large || film ? both : null;
    };
    const bars = slides.map(() => $('story-bars').appendChild(make('span')));
    bars.forEach(bar => bar.appendChild(make('i')));
    $('story-end-title').textContent = words.title;
    $('story-lands').textContent = words.countries;
    $('story-lands').hidden = !words.countries;
    $('story-meaning').textContent = words.history;
    $('story-line').textContent = words.line;
    // The days no place was shared for are part of the trip's account.
    // Several such runs are one figure here; the journal says which days they were.
    $('story-gaps').textContent = missing.length > 1 ? unnamed + ' days without a named place.' : missing.join('; ') + (missing.length ? '.' : '');
    $('story-gaps').hidden = !missing.length;
    $('story-title').textContent = words.title;
    const noteName = trip.name ? trip.name + '’s note' : 'The note';
    const run = () => {
      clearTimeout(timer);
      started = Date.now();
      timer = setTimeout(() => move(1), left);
      story.classList.remove('held');
    };
    // The clock stops; nothing else changes.
    const freeze = () => {
      if (timer) { clearTimeout(timer); timer = null; left = Math.max(0, left - (Date.now() - started)); }
      // A map on its way is put where it was going: nothing keeps moving while stopped.
      if (flying >= 0) { const fly = flight(); if (fly) fly.settle(flying); flying = -1; }
      story.classList.add('held');
    };
    const thaw = () => {
      if (touching || due) return;
      // A screen that became ready while this one was held or paused comes now, and not before. One the reader
      // asked for while already paused comes when the finger lifts, and stays paused; any other waits for Resume.
      if (waiting && (!paused || waiting.asked)) { const come = waiting.come; waiting = null; come(); return; }
      if (paused) return;
      if (!playing || kindOn() === 'end') return;
      // Only a clock that was stopped starts again: one that is running keeps the time it has left.
      if (armed && !timer) run(); else story.classList.remove('held');
    };
    const pause = hold => {
      if (!playing || kindOn() === 'end') return;
      paused = hold;
      $('story-pause').textContent = hold ? 'Resume' : 'Pause';
      if (hold) freeze(); else thaw();
    };
    // With neither map, a place arrives in the trip's own order: the place before it, the place itself with its
    // number, the place after it. The first screen names where the trip begins.
    // `most` is how many names stand around the one that matters: both its neighbours, the next one only, or
    // none. Before the first place it is how many of the first names are said after the first.
    const sequence = (reached, most = 2) => {
      const list = $('story-sequence');
      list.hidden = reached === null;
      if (reached === null) return;
      list.classList.toggle('opening', reached < 0);
      const all = trip.stops.length, whole = all > 4 ? 3 : all, first = most > 1 ? whole : Math.min(whole, most + 1);
      const from = reached < 0 ? 0 : Math.max(0, reached - (most > 1 ? 1 : 0)), to = reached < 0 ? first : Math.min(all, reached + (most > 0 ? 2 : 1));
      list.replaceChildren(...trip.stops.slice(from, to).map((stop, k) =>
        make('li', from + k === reached ? 'now' : '', from + k === reached ? (reached + 1) + ' · ' + stop.name : stop.name)));
      if (reached < 0 && all > first) list.appendChild(make('li', 'more', 'and ' + (all - first) + ' more'));
    };
    const fit = () => $('story-caption').classList.toggle('long', $('story-words').scrollHeight > $('story-words').clientHeight + 2);
    // Where things stand on the screen as it is now: the map's clear part, the photograph above its words, the way back at the end.
    const place_ = () => {
      if (onScreen < 0) return;
      const slide = slides[onScreen], tall = story.clientHeight, wide = story.clientWidth, image = $('story-photo');
      const from = story.getBoundingClientRect().top, inset = $('story-inset'), end = slide.kind === 'end';
      // Where the words begin, as they are now. The map, or the list of places that stands in for it, keeps a
      // part of the screen of its own: where the words would leave it less than 140 points, they are read in
      // a shorter space, and scroll there.
      const box = $('story-words'), listed = !$('story-sequence').hidden, charted = !$('story-map').classList.contains('off');
      box.style.maxHeight = '';
      let floor = end ? $('story-end').offsetTop : $('story-caption').getBoundingClientRect().top - from;
      if (!end && (charted || listed)) {
        const spare = floor - upper();
        if (spare < 140) {
          box.style.maxHeight = Math.max(72, box.clientHeight - (140 - spare)) + 'px';
          floor = $('story-caption').getBoundingClientRect().top - from;
        }
      }
      // The small map is measured where it would stand, and kept only if the photograph leaves it room.
      inset.hidden = !mayInset;
      const top = bar(), pictured = slide.kind === 'photo' && !image.hidden;
      // A photograph and its words are one picture. A photograph that fits stands midway between what is
      // above it and its words, never further than 70 points from them. One too tall for that keeps the
      // middle, and the small map gives way to it.
      let lift = 50, gap = 0;
      if (pictured && slide.photo.w && slide.photo.h) {
        const high = Math.min(tall, wide * slide.photo.h / slide.photo.w), spare = tall - high;
        let room = floor - (mayInset ? inset.getBoundingClientRect().bottom - from : top) - high, begin;
        if (room < 24 && mayInset) { inset.hidden = true; room = floor - top - high; }
        if (room >= 24) { gap = Math.min(70, room / 2); begin = floor - gap - high; }
        else { begin = Math.max(12, (top + floor) / 2 - high / 2); gap = Math.max(0, floor - begin - high); }
        if (spare > 8) lift = Math.max(0, Math.min(100, begin / spare * 100));
      }
      image.style.objectPosition = slide.kind === 'photo' ? '50% ' + lift + '%' : '';
      // The darkening belongs to the words: it starts just above them, clear of a photograph that fits.
      const rise = pictured ? Math.min(40, Math.max(12, gap - 2)) : slide.kind === 'title' ? 120 : 56;
      story.style.setProperty('--shade', Math.round(Math.max(0, tall - floor) + rise) + 'px');
      story.style.setProperty('--rise', Math.round(rise) + 'px');
      // The map's clear part, from what is really above and below it.
      const clear = upper(), under = Math.max(0, Math.min(tall - clear - 100, tall - floor + 20));
      both.pad(clear, under);
      // The list of places stands in the middle of the part the words leave clear, and is measured whole
      // there. Where it does not fit (large text, a screen on its side) fewer of the names around the one that
      // matters are shown; that one, with its number, always is.
      if (listed) {
        const list = $('story-sequence'), reached = slide.stop === undefined ? -1 : slide.stop;
        span = 2;
        sequence(reached, span);
        while (span > 0 && list.offsetHeight > floor - clear - 16) sequence(reached, --span);
        list.style.transform = 'translateY(' + Math.round((clear + floor) / 2 - tall / 2) + 'px)';
      }
      // The drawing keeps its places clear when the words grow or shrink, or a notice comes or goes.
      if (large && (Math.abs(under - drawnFor) > tall * 0.05 || Math.abs(clear - drawnTop) > tall * 0.04)) {
        large = sheet(under, clear);
        if (large) large.settle(slide.stop === undefined ? -1 : slide.stop);
      }
      fit();
      // At the end the screen above the last words leads back; with no room there, a button does.
      story.style.setProperty('--end-top', (end ? $('story-end').offsetTop : 0) + 'px');
      story.classList.toggle('way-back', end && $('story-end').offsetTop >= 96);
      $('story-previous').hidden = !end || $('story-end').offsetTop >= 96;
    };
    // What a screen says and shows is put on screen in one go, once its photograph can be shown.
    // `early`: the first screen, shown with its words while its photograph is fetched. It says nothing of a
    // photograph that is missing, and its time has not begun.
    const screen = (mine, index, slide, stop, photo, probe, early) => {
      onScreen = index;
      interim = Boolean(early);
      const live = playing && slide.kind !== 'end', bar = bars[index];
      flying = -1;
      story.className = 'is-' + slide.kind + (live ? ' playing' : '') + (live && (paused || touching) ? ' held' : '');
      bars.forEach((item, i) => { item.className = i < index || (!live && i === index) ? 'done' : ''; });
      $('story-hold').setAttribute('aria-label', playing ? 'Pause or resume' : 'Next');

      // The words first: the map is framed around them.
      let kicker = words.when, place = words.title, stay = words.line, said = trip.line, note = '';
      if (slide.kind === 'place') {
        kicker = trip.stops.length > 1 ? ['Stop ' + (slide.stop + 1) + ' of ' + trip.stops.length,
          slide.stop > 0 ? 'From ' + trip.stops[slide.stop - 1].name : ''].filter(Boolean).join(' · ') : '';
        place = stop.name;
        stay = [tripLink.stay(trip, stop), stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');
        said = stop.line;
      }
      if (slide.kind === 'photo') {
        kicker = '';
        place = stop.name;
        stay = [tripLink.span(trip, stop), 'Photo ' + (slide.k + 1) + ' of ' + slide.of].filter(Boolean).join(' · ');
        // The place's words stay with its first photograph; with a caption of its own they are one press away.
        said = photo.line || (slide.k === 0 ? stop.line : '');
        note = stop.line && said !== stop.line ? stop.line : '';
      }
      const tell = text => { $('story-said').textContent = text || ''; $('story-said').hidden = !text; };
      $('story-caption').hidden = slide.kind === 'end';
      $('story-n').hidden = !stop;
      $('story-n').textContent = stop ? String(slide.stop + 1) : '';
      $('story-kicker').textContent = kicker;
      $('story-place').textContent = place;
      $('story-stay').textContent = stay;
      tell(said);
      // The place's note opens under the photograph's own words, and closes again. Reading it stops the clock.
      const noting = open => {
        $('story-note').hidden = !note;
        $('story-noted').hidden = !note || !open;
        $('story-noted').textContent = note;
        $('story-note').textContent = open ? 'Hide note' : noteName;
        $('story-note').setAttribute('aria-expanded', String(Boolean(note) && open));
        // The photograph and the map make room for what is now written.
        place_();
      };
      // A note that is opened keeps its photograph: a screen on its way, or ready and held back, waits for
      // Resume or for one more step, also a screen the reader had asked for.
      $('story-note').onclick = () => {
        const open = $('story-noted').hidden;
        if (open) { pause(true); noteKept = true; if (waiting) waiting.asked = false; }
        noting(open);
      };
      $('story-words').scrollTop = 0;
      $('story-end').hidden = slide.kind !== 'end';
      $('story-pause').hidden = !live;
      $('story-pause').textContent = paused ? 'Resume' : 'Pause';
      // Said once, here: where the place stands in the trip, with the place before it and the place after it,
      // which the map or the list of places shows to the eye.
      const count = 'Screen ' + (index + 1) + ' of ' + slides.length + '.';
      const before = stop && slide.stop > 0 ? trip.stops[slide.stop - 1].name : '';
      const after = stop && slide.stop + 1 < trip.stops.length ? trip.stops[slide.stop + 1].name : '';
      $('story-status').textContent = slide.kind === 'photo' ? stop.name + '. Photo ' + (slide.k + 1) + ' of ' + slide.of + '. ' + count
        : slide.kind === 'place' ? (trip.stops.length > 1 ? 'Stop ' + (slide.stop + 1) + ' of ' + trip.stops.length + ', ' : '') + stop.name + '. '
          + (before ? 'From ' + before + '. ' : '') + (after ? 'Next, ' + after + '. ' : '') + (stay ? stay + '.' : '')
        : words.title + '. ' + (slide.kind === 'title' && trip.stops.length ? 'First place, ' + trip.stops[0].name + '. ' : '') + count;
      saidOn = $('story-status').textContent;

      // The screen's time starts now: its photograph is on screen with its words.
      const arm = () => {
        if (mine !== turn) return;
        armed = true;
        if (!live) return;
        left = pace(slide, said);
        bar.firstChild.style.animationDuration = left + 'ms';
        bar.className = 'run';
        if (!paused && !touching) run();
      };
      const fly = flight(), wash = $('story-wash');
      const mapped = on => $('story-map').classList.toggle('off', !(on && fly));
      $('story-missing').hidden = !photo || Boolean(probe) || interim;
      wash.hidden = !probe || slide.kind !== 'photo';
      mapped(!probe);
      // Where no map can be drawn, the trip's own order stands in for it.
      span = 2;
      sequence(!fly && !probe && slide.kind !== 'end' && trip.stops.length ? (stop ? slide.stop : -1) : null, span);
      if (probe) {
        // A photograph is shown whole, over a soft copy of itself; the cover fills the screen.
        // It was read before this screen was made, so it is here with its words and not after them.
        probe.id = 'story-photo';
        probe.draggable = false;
        probe.className = slide.kind === 'photo' ? '' : 'fill';
        probe.alt = slide.kind === 'photo' ? (photo.line || stop.name) : words.title;
        $('story-photo').replaceWith(probe);
        // A wide photograph leaves much of the screen to its soft copy: that copy stays calm.
        wash.className = photo.w > photo.h ? 'calm' : '';
        wash.src = photo.src;
      } else {
        $('story-photo').hidden = true;
        // The place's map stands in for a photograph that cannot be shown.
        if (photo && fly) fly.settle(stop ? slide.stop : -1);
      }
      // The small map goes with a photograph; where the large map stands in for one, it is not shown twice.
      mayInset = Boolean(small && probe && slide.kind === 'photo' && trip.stops.length > 1);
      if (small && stop) { small.go(slide.stop); $('story-inset-name').textContent = stop.name; }
      noting(false);
      if (!photo && fly) {
        if (slide.kind !== 'place') fly.settle(-1);
        // Where nothing moves by itself the map is at the place at once.
        else if (!live || paused || touching || still()) fly.settle(slide.stop);
        else {
          // The map starts where the trip was before and travels to the place.
          fly.settle(slide.stop - 1);
          flying = slide.stop;
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (mine !== turn || flying !== slide.stop) return;
            if (paused || touching || still()) { fly.settle(slide.stop); flying = -1; return; }
            fly.go(slide.stop, true);
            setTimeout(() => { if (mine === turn) flying = -1; }, 1300);
          }));
        }
      }
      if (!interim) arm();
      // The next two photographs are fetched while this screen is shown.
      let ahead = 0;
      for (let i = index + 1; i < slides.length && ahead < 2; i++) if (slides[i].kind === 'photo') { new Image().src = slides[i].photo.src; ahead++; }
    };
    // Moving to a screen: its photograph is fetched and read first. Until then the screen before stays as it
    // was, picture and words together; a long wait says so.
    // `bidden`: while paused, the reader asked for the screen that was already on its way. `noteKept`: a note was
    // opened on the screen in sight since that screen was asked for. Both belong to one request.
    let slow = null, bidden = false, noteKept = false;
    const paint = () => {
      const mine = ++turn, index = at, slide = slides[index], stop = slide.stop === undefined ? null : trip.stops[slide.stop];
      const photo = slide.kind === 'photo' ? slide.photo : slide.kind === 'place' ? null : trip.cover;
      const pausedBefore = paused;
      clearTimeout(timer);
      timer = null;
      armed = false;
      waiting = null;
      bidden = false;
      noteKept = false;
      clearTimeout(slow);
      $('story-loading').hidden = true;
      if (!photo) { screen(mine, index, slide, stop, null, null); return; }
      // The first screen says the trip at once: its words, over the small copy of its photograph where that is
      // already to hand, else over the map or the list of places. The photograph takes its place when it is here.
      const first = onScreen < 0;
      if (first) {
        screen(mine, index, slide, stop, photo, null, true);
        const near = photo.small ? new Image() : null;
        if (near) near.src = photo.small;
        if (near && near.complete && near.naturalWidth) {
          near.id = 'story-photo';
          near.draggable = false;
          near.className = 'fill early';
          near.alt = '';
          $('story-photo').replaceWith(near);
          $('story-map').classList.add('off');
          sequence(null);
          place_();
        }
      }
      // With the trip already said, only a long wait is spoken of.
      slow = setTimeout(() => {
        if (mine !== turn) return;
        $('story-loading').hidden = false;
        $('story-status').textContent = 'Loading photo…';
      }, first ? 1600 : 350);
      // The photograph is waited for a bounded time, asked for once more at a fresh address, and then given
      // up: the place's map stands in for it. An answer for a screen no longer asked for is nobody's.
      const done = probe => {
        if (mine !== turn || gone) return;
        clearTimeout(slow);
        $('story-loading').hidden = true;
        const come = () => { if (mine === turn && !gone) screen(mine, index, slide, stop, photo, probe); };
        // A reader holding the screen, or who paused it while this was on its way, keeps what is on it.
        // The screen that is ready comes when the finger lifts, or on Resume.
        const asked_ = paused && !pausedBefore && !bidden;
        if (onScreen >= 0 && (asked_ || noteKept || touching || held() || due)) {
          // `asked`: the reader asked for it while paused, and opened no note since.
          waiting = {come, index, asked: (pausedBefore || bidden) && !noteKept};
          // The wait is over, and nothing changed yet: the screen says again what it shows.
          $('story-status').textContent = saidOn;
        } else come();
      };
      fetched(photo).then(done, () => done(null));
    };
    const move = by => {
      // A step is one screen from the screen the reader sees, whichever way and however it was asked for. While
      // that screen is still on its way, a second step the same way is the same step: no photograph is passed
      // over because it was slow. A reader who turns round gets the screen next to the one on screen.
      const from = onScreen < 0 ? at : onScreen, next = from + by;
      if (next < 0) return;
      if (next >= slides.length) {
        // The player closes from its last screen, and from no screen that is still on its way.
        if (onScreen === slides.length - 1) leave();
        return;
      }
      if (next === at && at !== onScreen) {
        // Asked for while paused, the screen on its way is the reader's own request from now on: it comes when
        // it is here, and the pause stays. A note opened before this step no longer holds it back.
        if (paused) { bidden = true; noteKept = false; }
        return;
      }
      at = next;
      paint();
    };
    // The map behind the words was lost while its screen is shown: the drawing, or the list of places, stands in
    // for it at once. The screen, its words, an open note and a pause stay as they are.
    const ground = () => {
      if (story.hidden || onScreen < 0) return;
      const slide = slides[onScreen], bare = $('story-photo').hidden, fly = flight(), reached = slide.stop === undefined ? -1 : slide.stop;
      $('story-map').classList.toggle('off', !(bare && fly));
      sequence(!fly && bare && slide.kind !== 'end' && trip.stops.length ? reached : null, span);
      if (bare && fly) fly.settle(reached);
      place_();
    };
    reground = ground;
    function show(index, from) {
      at = index;
      onScreen = -1;
      interim = false;
      waiting = null;
      taken = false;
      press = null;
      own = null;
      many = false;
      spent = null;
      if (due) { clearTimeout(due.timer); due = null; }
      playing = !still();
      paused = false;
      opener = from || null;
      story.hidden = false;
      enter(() => {
        clearTimeout(timer);
        timer = null;
        playing = false;
        waiting = null;
        turn++;
        story.hidden = true;
        if (opener) opener.focus({preventScroll: true});
      }, 'body > header, main, #to-map, #viewer, body > footer');
      // The player's maps are made now: the drawing at once, Apple's when it has drawn.
      const fresh = !film && !large, fly = flight();
      if (fresh && fly) fly.settle(-1);
      touching = false;
      hands.clear();
      // Nothing of an earlier showing is left on the screen while the first photograph is fetched.
      story.className = '';
      for (const id of ['story-photo', 'story-wash', 'story-caption', 'story-end', 'story-inset', 'story-missing', 'story-pause', 'story-sequence']) $(id).hidden = true;
      $('story-map').classList.add('off');
      bars.forEach(bar => { bar.className = ''; });
      paint();
      // How to move is said once, the first time; how to pause too, where the trip plays by itself.
      if (!hinted) {
        hinted = true;
        $('story-hint').textContent = playing ? hintText : 'Tap the sides to move';
        $('story-hint').hidden = false;
        setTimeout(() => { $('story-hint').hidden = true; }, 3400);
      }
      $('story-close').focus();
    }
    $('story-close').onclick = leave;
    $('story-pause').onclick = () => pause(!paused);
    // What a finger did is known when it lifts, and is done then: a tap acts where it landed, a swipe moves one
    // screen, a hold only waited. Nothing waits for the press that the browser reports after a tap; that press
    // says nothing more. A press that is no finger's (a key, a switch, VoiceOver) acts by itself.
    // That report is known by what it is: it comes from a pointer, soon after, where the finger lifted.
    // `own`: the button or link, other than the three parts of the screen, that a finger landed on.
    let press = null, own = null, spent = null, many = false;
    const hear = event => { spent = {at: Date.now(), x: event.clientX, y: event.clientY}; };
    // One step, asked for by the reader. A screen that is ready and held back, in the direction asked for, is
    // the one that comes: one tap makes one change. A step the other way leaves it, and is taken from the
    // screen the reader sees.
    const step = by => {
      if (waiting && onScreen >= 0 && (waiting.index - onScreen) * by > 0) { const come = waiting.come; waiting = null; come(); return; }
      move(by);
    };
    // The middle of the screen pauses and resumes; while nothing plays by itself it moves on.
    const centre = () => { if (playing && kindOn() !== 'end') pause(!paused); else step(1); };
    const keyed = act => event => {
      const echo = spent && event.detail > 0 && Date.now() - spent.at < 700 && Math.hypot(event.clientX - spent.x, event.clientY - spent.y) < 40;
      spent = null;
      if (!echo) act();
    };
    // A finger lifted on a button or a link: its press comes first, on the screen it was pressed on, and what
    // was held back comes after it. A press that never comes is not waited for long.
    const pressDone = () => {
      if (!due) return;
      clearTimeout(due.timer);
      due = null;
      lifted(null);
    };
    story.addEventListener('click', event => { if (due && due.control.contains(event.target)) setTimeout(pressDone, 0); }, true);
    $('story-previous').onclick = () => step(-1);
    $('story-back').onclick = keyed(() => step(-1));
    $('story-next').onclick = keyed(() => step(1));
    $('story-hold').onclick = keyed(centre);
    $('story-again').onclick = () => { at = 0; playing = !still(); paused = false; paint(); $('story-close').focus(); };
    // Any finger on the screen stops the clock the moment it lands: on the photograph, on the words,
    // on the note. It starts again when the last finger has lifted. What one finger was is known when
    // it lifts: a tap acts, a swipe moves one screen, a hold only waited. A pause asked for stays a pause.
    const hands = new Set();
    // The last finger has lifted. What it did is done first; then the clock goes on, or a screen that became
    // ready under the finger comes. While a finger is still on the screen, nothing does.
    const lifted = act => {
      if (hands.size || taken) return;
      touching = false;
      if (act) act();
      thaw();
    };
    story.addEventListener('pointerdown', event => {
      spent = null;
      taken = false;
      // The buttons at the top act by themselves.
      if (event.target.closest('.story-top')) return;
      hands.add(event.pointerId);
      if (playing && !paused && !touching && kindOn() !== 'end') { touching = true; freeze(); }
      // A second finger is neither a tap nor a swipe.
      if (hands.size > 1) { press = null; many = true; return; }
      // The screen under the last words can be swiped too, away from its buttons.
      const zone = event.target.closest('.zone'), control = zone ? null : event.target.closest('a, button');
      const sheet_ = !zone && kindOn() === 'end' && !control;
      own = control ? {id: event.pointerId, control} : null;
      if (!zone && !sheet_) return;
      press = {id: event.pointerId, x: event.clientX, y: event.clientY, began: Date.now(), moved: false, zone: zone ? zone.id : ''};
    });
    story.addEventListener('pointermove', event => {
      if (press && event.pointerId === press.id && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) press.moved = true;
    });
    story.addEventListener('pointerup', event => {
      // A finger that landed on the buttons at the top was never on the screen: its lifting changes nothing.
      if (!hands.has(event.pointerId)) return;
      const mine = press && event.pointerId === press.id ? press : null;
      const on = own && own.id === event.pointerId ? own.control : null;
      hands.delete(event.pointerId);
      if (mine) press = null;
      if (on) own = null;
      if (many && !hands.size) { many = false; hear(event); }
      // Lifted on the button or link it landed on: the press belongs to that control.
      if (on && !hands.size && !taken && on.contains(document.elementFromPoint(event.clientX, event.clientY))) {
        if (due) clearTimeout(due.timer);
        due = {control: on, timer: setTimeout(pressDone, 700)};
        return;
      }
      let act = null;
      if (mine) {
        hear(event);
        // The reader has done what the hint says: it is not said again.
        $('story-hint').hidden = true;
        const dx = event.clientX - mine.x, dy = event.clientY - mine.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) act = () => step(dx < 0 ? 1 : -1);
        // A hold, or a finger that wandered, was not a tap.
        else if (Date.now() - mine.began < 280 && !mine.moved && mine.zone) act = mine.zone === 'story-back' ? () => step(-1) : mine.zone === 'story-next' ? () => step(1) : centre;
      }
      lifted(act);
    });
    // A touch the browser took over, to scroll the words, is still a finger on the screen, whether or not the
    // clock was running under it: nothing moves until that finger has really lifted, and it was neither a tap
    // nor a swipe. Any other cancelled contact has ended.
    story.addEventListener('pointercancel', event => {
      if (!hands.has(event.pointerId)) return;
      if (event.pointerType === 'touch') taken = true;
      hands.delete(event.pointerId);
      if (own && own.id === event.pointerId) own = null;
      if (press && press.id === event.pointerId) { press = null; hear(event); }
      lifted(null);
    });
    const released = event => {
      if (!taken || event.touches.length) return;
      taken = false;
      lifted(null);
    };
    story.addEventListener('touchend', released, {passive: true});
    story.addEventListener('touchcancel', released, {passive: true});
    // A finger that left the window is no longer on the screen.
    addEventListener('blur', () => {
      taken = false;
      hands.clear();
      press = null;
      own = null;
      many = false;
      lifted(null);
    });
    // A page put away while it plays waits for its reader.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !story.hidden && playing && !paused && kindOn() !== 'end') pause(true);
    });
    // Words being read are not taken away: scrolling them stops the clock until Resume.
    $('story-words').addEventListener('scroll', () => { if ($('story-words').scrollTop > 2 && playing && !paused) pause(true); }, {passive: true});
    // A screen that turns, or text made larger, is laid out again where it stands.
    new ResizeObserver(() => {
      if (story.hidden) return;
      // What is laid out again is the screen the reader sees, not one still on its way.
      const on = slides[onScreen >= 0 ? onScreen : at];
      if (large) { large = sheet(drawnFor); if (large) large.settle(on.stop === undefined ? -1 : on.stop); }
      place_();
    }).observe(story);
    // Words that take more or less room (a larger text size, a narrower screen) move what stands above them.
    new ResizeObserver(() => { if (!story.hidden) place_(); }).observe($('story-caption'));
    // Asked to stop moving while it plays, it stops: every screen then waits for the reader.
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', event => {
      if (!event.matches || story.hidden || !playing) return;
      playing = false;
      paused = false;
      touching = false;
      // Before its first screen is whole, the trip starts again as one that waits for its reader.
      if (onScreen < 0 || interim) { if (onScreen >= 0) at = onScreen; paint(); return; }
      // The screen the reader sees stays as it is: its photograph, its words, an open note and where they were
      // read to. Nothing is fetched again. A screen still on its way is given up; the clock and the map stop.
      turn++;
      at = onScreen;
      waiting = null;
      clearTimeout(timer);
      timer = null;
      clearTimeout(slow);
      $('story-loading').hidden = true;
      $('story-status').textContent = saidOn;
      if (flying >= 0) { const fly = flight(); if (fly) fly.settle(flying); flying = -1; }
      story.classList.remove('playing', 'held');
      $('story-pause').hidden = true;
      $('story-hold').setAttribute('aria-label', 'Next');
      bars.forEach((item, i) => { item.className = i <= onScreen ? 'done' : ''; });
    });
    document.addEventListener('keydown', event => {
      if (!layers.length) return;
      if (event.key === 'Escape') { leave(); return; }
      const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (!by) return;
      if (!story.hidden) step(by); else if (!viewer.hidden) view(wanted + by);
    });

    $('promise').textContent = 'This page shows only what ' + who + ' chose to share' +
      (trip.kept ? ', and ' + who + ' can stop sharing it at any time' : '') + '.' +
      (trip.photos ? ' Photos are shown without their location data.' : '');
    if (trip.kept) {
      $('report').hidden = false;
      $('report').href = 'mailto:support@nomentra.app?subject=' + encodeURIComponent('Report a shared trip (reference ' + trip.ref + ')');
    }
  }
})();
