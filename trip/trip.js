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
    for (const id of ['trip', 'travels', 'discover', 'footnote', 'to-map']) $(id).hidden = true;
    for (const id of ['travels-compare', 'story-compare', 'report']) {
      $(id).removeAttribute('href');
      $(id).hidden = true;
      $(id).textContent = '';
    }
    for (const id of ['travels-title', 'travels-figures', 'travels-map', 'promise']) $(id).replaceChildren();
    document.title = plainTitle;
    notice('gone');
    scrollTo(0, 0);
    return {state: 'gone', found: null};
  };
  // A stored trip left open and come back to is asked for again.
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !shown || !storedId || Date.now() - checked < 300000) return;
    const {found} = await recheck();
    if (!gone && found && renewFrom) renewFrom(found);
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
    // one chosen to open the trip, are noticed. A small copy is compared apart (`smallId`): one that
    // changed, went or came is replaced where it is shown, and the page stays.
    const told = one => JSON.stringify(one, (key, value) => (key === 'src' || key === 'small' || key === 'smallId' || key === 'version' || key === 'sure' ? undefined : value));
    const first = told(trip);
    // Whatever shows one of the trip's photographs says here what it does when fresh addresses have come.
    const uses = [];
    // Card, pin and film share a single preview request. Keep the number
    // visible until its preview has decoded, including after a renewal.
    const little = (photo, show, without, allowOriginal = false) => {
      let current;
      const mount = () => {
        const item = request(photo, !allowOriginal || Boolean(photo.small));
        if (current === item) return;
        current = item;
        without();
        if (!item) return;
        item.readers++;
        item.ready.then(() => {
          item.readers--;
          if (item !== current || !item.ok || gone) return;
          const copy = copyOf(item);
          copy.alt = '';
          copy.onerror = () => { if (current === item) without(); };
          show(copy);
        });
      };
      mount();
      uses.push(mount);
    };
    // The addresses of a stored trip's photographs do not last for ever: a fresh answer gives fresh ones. They
    // are taken in place only when the trip is otherwise the very same, photograph for photograph and word for
    // word. A trip the sender has changed since is another page: it is drawn again from the start.
    // It is certain that the fresh addresses are of the same photographs when every photograph and every small copy
    // is named by the mark of its contents, or the record was not stored again since it was read. One named only
    // by its place among the files could be another one under the same words: then every photograph on the page is
    // asked for anew, from the record just read, also the one the viewer or the player shows.
    renewFrom = found => {
      if (gone) return false;
      const next = tripLink.stored(found, ours);
      if (!next) return false;
      if (told(next) !== first) { location.reload(); return false; }
      const again = !(trip.sure && next.sure) && !(trip.version && next.version === trip.version);
      trip.stops.forEach((stop, i) => (stop.photos || []).forEach((photo, k) => {
        const other = next.stops[i].photos[k];
        photo.src = other.src;
        if (other.small) { photo.small = other.small; photo.smallId = other.smallId; } else { delete photo.small; delete photo.smallId; }
      }));
      trip.version = next.version;
      trip.sure = next.sure;
      for (const take of uses) take(again);
      return true;
    };
    let renewing = null;
    // Asked once however many photographs ask at the same moment.
    const renew = () => {
      if (!storedId || gone) return Promise.resolve();
      if (!renewing) renewing = recheck().then(({found}) => { if (found) renewFrom(found); }).finally(() => { renewing = null; });
      return renewing;
    };
    // One decode per outstanding file. The film keeps the decoded cover and a
    // small working set. The journal and viewer need independent DOM nodes.
    const fullSize = new Map(), previews = new Map();
    const discard = (cache, photo) => {
      const item = cache.get(photo);
      cache.delete(photo);
      if (item && !item.done) item.image.removeAttribute('src');
    };
    const request = (photo, small = false, retry = false) => {
      const src = small ? photo.small : photo.src, cache = small ? previews : fullSize;
      if (!src || gone) return null;
      const known = cache.get(photo);
      if (known && (known.ok || (known.src === src && !(retry && known.done)))) {
        cache.delete(photo);
        cache.set(photo, known);
        return known;
      }
      discard(cache, photo);
      const image = new Image(), item = {src, image, id: small ? photo.smallId : photo.id, readers: 0, done: false, ok: false};
      cache.set(photo, item);
      image.decoding = 'async';
      image.src = src;
      item.ready = image.decode().then(() => {
        item.done = true;
        item.ok = cache.get(photo) === item && !gone;
        if (!small) for (const [key, old] of cache) {
          if (cache.size <= 6) break;
          if (key !== trip.cover && key !== photo && old.done && !old.readers && !old.image.isConnected) cache.delete(key);
        }
      }, () => { item.done = true; });
      return item;
    };
    uses.push(again => {
      for (const [photo, item] of fullSize) {
        if (again || (!item.ok && item.src !== photo.src)) discard(fullSize, photo);
      }
      for (const [photo, item] of previews) {
        if (again || item.id !== photo.smallId || !photo.small || (!item.ok && item.src !== photo.small)) discard(previews, photo);
      }
    });
    const copyOf = item => {
      const copy = item.image.cloneNode(false);
      for (const key of ['id', 'class', 'style', 'aria-hidden']) copy.removeAttribute(key);
      copy.hidden = false;
      return copy;
    };
    const once = async (photo, limit) => {
      if (!(limit > 0) || gone) throw new Error('late');
      const item = request(photo, false, true);
      item.readers++;
      try {
        await bounded(item.ready, limit);
        if (!item.ok || fullSize.get(photo) !== item) throw new Error('photo');
        return copyOf(item);
      } finally {
        item.readers--;
        if (!item.done && !item.readers && fullSize.get(photo) === item) discard(fullSize, photo);
      }
    };
    const bounded = (work, limit) => new Promise((resolve, reject) => {
      const late = setTimeout(() => reject(new Error('late')), Math.max(0, limit));
      work.then(value => { clearTimeout(late); resolve(value); }, error => { clearTimeout(late); reject(error); });
    });
    // A try that fails says which address it asked for (`at`) and whether the photograph failed or only ran out
    // of time (`late`). An address that came while a try was on its way is tried too, within what is left of
    // the wait: no address is called failed that was never asked for. One that came with too little of the wait
    // left, or whose answer is still on its way when the wait ends, has one try more: five seconds for both, and
    // that is the last.
    const fetched = async (photo, {total = 14000, fresh = false, asIs = false} = {}) => {
      const until = performance.now() + total, remains = () => until - performance.now();
      const attempt = async limit => {
        const at = photo.src;
        try { return await once(photo, limit); }
        catch (failed) { throw Object.assign(new Error('photo'), {at, late: Boolean(failed && failed.message === 'late')}); }
      };
      const follow = async failed => {
        while (!gone && photo.src !== failed.at && remains() > 1500) {
          try { return await attempt(remains()); } catch (next) { failed = next; }
        }
        const last = performance.now() + 5000;
        if (!gone && photo.src === failed.at && renewing) { try { await bounded(renewing, 5000); } catch { /* the address it has was tried */ } }
        if (gone || photo.src === failed.at) throw failed;
        return attempt(last - performance.now());
      };
      if (!storedId || asIs) return attempt(remains()).catch(follow);
      if (!fresh) {
        try { return await attempt(Math.min(7000, remains())); } catch (failed) { if (remains() < 2000) return follow(failed); }
      }
      try { await bounded(renew(), remains() - 1000); } catch { /* the address it has is tried */ }
      if (gone) throw Object.assign(new Error('gone'), {at: photo.src, late: false});
      return attempt(remains()).catch(follow);
    };
    const stage = $('stage'), rail = $('rail'), viewer = $('viewer');
    document.title = words.title + ' | Nomentra';
    $('context').textContent = (trip.name && !words.title.includes(trip.name) ? 'From ' + trip.name + ' · ' : '') + words.when;
    $('title').textContent = words.title;
    // The person first: the sender's own line, then what their history knows, then the figures.
    $('lead').textContent = trip.line || '';
    $('lead').hidden = !trip.line;
    $('visit').textContent = words.visit.replace(/\.$/, '');
    $('visit').hidden = !words.visit;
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
    let toJournal = null;
    const leave = () => { if (layers.length && !toJournal) history.back(); };
    const readJournal = target => {
      if (gone || toJournal) return;
      toJournal = target.querySelector('h2, p') || target;
      if (layers.length) history.go(-layers.length);
      else finishReturn();
    };
    function finishReturn() {
      const heading = toJournal;
      toJournal = null;
      // Let the browser restore its history entry before positioning the page.
      requestAnimationFrame(() => {
        if (gone || layers.length || !heading) return;
        roomy();
        through();
        heading.tabIndex = -1;
        heading.focus({preventScroll: true});
        window.scrollTo({top: scrollY + heading.getBoundingClientRect().top - 16, behavior: 'instant'});
      });
    }
    // A trip withdrawn while it is on screen: whatever is open over the page closes with it.
    halt = () => {
      toJournal = null;
      nearby.disconnect();
      for (const cache of [fullSize, previews]) for (const photo of cache.keys()) discard(cache, photo);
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
      if (!layers.length) {
        document.body.classList.remove('viewing');
        if (toJournal) finishReturn();
      } else if (toJournal) history.go(-layers.length);
      // A layer emptied while another stood over it (a map that could no longer be had) is passed on the way back.
      else if (layers[layers.length - 1].hollow) history.back();
    });

    // Cards and journal entries are visits. Both maps use the same towns as
    // the place count in trip-link.js, in order of first visit.
    const towns = [], byPlace = new Map();
    const townOf = trip.stops.map((stop, i) => {
      const key = stop.name + '|' + stop.lat + '|' + stop.lon;
      if (!byPlace.has(key)) {
        byPlace.set(key, towns.length);
        towns.push({stop, visits: [], photo: null});
      }
      const index = byPlace.get(key), town = towns[index];
      town.visits.push(i);
      for (const photo of stop.photos || []) {
        if (!town.photo || (!town.photo.small && photo.small)) town.photo = photo;
      }
      return index;
    });
    for (const town of towns) town.numbers = town.visits.map(i => i + 1).join(' · ');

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
    const visitPoints = atlas ? trip.stops.map((stop, i) => project(stop.lat, lons[i])) : [];
    const points = atlas ? towns.map(({visits}) => visitPoints[visits[0]]) : [];
    // Build legs in visit order, keeping the first direction of each road.
    const legs = [], roads = new Set();
    for (let i = 1; i < townOf.length; i++) {
      const from = townOf[i - 1], to = townOf[i], key = Math.min(from, to) + ':' + Math.max(from, to);
      if (from === to || roads.has(key)) continue;
      roads.add(key);
      legs.push({from, to, start: lons[i - 1], path: [visitPoints[i - 1], visitPoints[i]], pending: false});
    }
    // A trip with no named place is framed by its countries.
    const bounds = visitPoints.slice();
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
    const base = (parent, view, label) => {
      const svg = node('svg', {viewBox: [view.left, view.top, view.width, view.height].join(' '), role: label ? 'img' : 'presentation',
        preserveAspectRatio: 'xMidYMid slice'}, parent);
      if (label) svg.setAttribute('aria-label', label);
      node('rect', {class: 'sea', x: view.left - view.width, y: view.top - view.height, width: view.width * 3, height: view.height * 3}, svg);
      // Across the date line the land is drawn again on each side.
      for (const shift of wraps ? [-atlas.width, 0, atlas.width] : [0]) {
        const lands = shift ? node('g', {transform: 'translate(' + shift + ' 0)'}, svg) : svg;
        for (const code in atlas.paths) if (!here.has(code)) node('path', {class: 'land', d: atlas.paths[code]}, lands);
        for (const code of here) if (atlas.paths[code]) node('path', {class: 'land here', d: atlas.paths[code]}, lands);
      }
      return svg;
    };
    const trace = leg => {
      if (!leg.lines) return;
      const path = leg.path.map(p => p.join(',')).join(' ');
      for (const line of leg.lines) {
        line.setAttribute('points', path);
        line.setAttribute('opacity', leg.pending ? 0.35 : 1);
      }
    };
    let made = 0;
    // The drawn map. On the screen it is the land and the route, under the same pins as Apple's map (`bare`).
    // On paper it carries its own markers: each place with its first photograph or its number, and its name.
    const sketch = (parent, view, per, bare) => {
      parent.replaceChildren();
      const svg = base(parent, view, bare ? '' : 'Map of ' + words.where +
        (trip.stops.length ? ' with the route through ' + tripLink.list(trip.stops.map(s => s.name)) : ''));
      // All the pale edges go under all the coloured strokes, including at junctions.
      for (const leg of legs) leg.lines = [node('polyline', {class: 'route case'}, svg)];
      for (const leg of legs) {
        leg.lines.push(node('polyline', {class: 'route'}, svg));
        trace(leg);
      }
      if (bare) return view;
      // On a wide, low map the pins follow its height, not its width. A long trip is small numbered dots: the pages under it name them.
      const many = towns.length > 10, radius = Math.min(view.width, view.height * 1.2) / per * (many ? 0.5 : 1);
      const placed = spread(radius * (many ? 0.62 : 1)), size = radius * 0.6, written = [], key = 'pin' + (++made) + '-';
      towns.forEach(({stop, photo, numbers, visits}, i) => {
        const [x, y] = placed[i], [tx, ty] = points[i];
        if (Math.hypot(x - tx, y - ty) > radius * 0.3) {
          node('line', {class: 'tether', x1: tx, y1: ty, x2: x, y2: y}, svg);
          node('circle', {class: 'true', cx: tx, cy: ty, r: radius * 0.2}, svg);
        }
        const spot = node('g', {class: 'spot'}, svg);
        const numbered = (parent = spot, cx = x, cy = y) => {
          const badge = parent !== spot, r = radius * (badge ? 0.44 : 0.62);
          const style = badge ? 'badge-dot' : 'stop', font = radius * (badge ? 0.52 : many ? 0.66 : 0.7);
          if (visits.length === 1) node('circle', {class: style, cx, cy, r}, parent);
          else node('rect', {class: style, x: cx - radius, y: cy - r, width: radius * 2, height: r * 2, rx: r}, parent);
          node('text', {class: badge ? 'number light' : 'number', x: cx, y: cy,
            'font-size': Math.min(font, radius * 3.2 / numbers.length)}, parent).textContent = numbers;
        };
        if (many) return numbered();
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
        if (photo) {
          const group = node('g', {}, spot), clip = node('clipPath', {id: key + i}, group);
          node('circle', {cx: x, cy: y, r: radius}, clip);
          const picture = node('image', {href: photo.small || photo.src, x: x - radius, y: y - radius, width: radius * 2, height: radius * 2,
            preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#' + key + i + ')'}, group);
          node('circle', {class: 'ring', cx: x, cy: y, r: radius}, group);
          numbered(group, visits.length > 1 ? x : x - radius * 0.72, y - radius * 0.72);
          // A small copy that cannot be had leaves the place its number.
          picture.addEventListener('error', () => { group.remove(); numbered(); });
        } else numbered();
      });
      return view;
    };
    // ---- The journey, place by place: the sender's words and photographs.
    const shots = [], places = [];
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
      const place = make('li', 'place'), photos = stop.photos || [];
      place.id = 'place-' + (i + 1);
      const number = make('span', 'n', String(i + 1)), heading = make('h2');
      const when = [tripLink.stay(trip, stop), stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');
      if (photos.length) {
        heading.textContent = stop.name;
        place.append(number, heading);
        if (when) place.append(make('p', 'stay', when));
      } else {
        place.classList.add('compact');
        const row = make('button', 'stop-row');
        row.type = 'button';
        row.append(number, make('span', '', stop.name));
        if (when) row.append(make('span', 'stay', when));
        row.onclick = () => toMap(i);
        heading.appendChild(row);
        place.appendChild(heading);
      }
      if (stop.line) place.append(make('p', 'said', stop.line));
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
        const previewWhileLoading = () => {
          button.style.backgroundImage = '';
          const item = request(photo, true);
          if (!item) return;
          item.readers++;
          item.ready.then(() => {
            item.readers--;
            if (item.ok && !gone && previews.get(photo) === item && button.classList.contains('coming')) {
              button.style.backgroundImage = 'url("' + item.src + '")';
            }
          });
        };
        // Asked again while it is on its way, it is the same asking.
        const load = options => {
          if (shot_.state === 'here') return Promise.resolve();
          if (shot_.trying) return shot_.trying;
          if (shot_.lost && button.lastChild && button.lastChild.className === 'again') button.lastChild.textContent = 'Trying…';
          shot_.state = 'loading';
          if (!shot_.lost) {
            button.classList.add('coming');
            previewWhileLoading();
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
        // The small copy in the space of one still on its way is the one the trip has now.
        // `again`: it is not known that the photograph is the same one, so one that is shown is asked for anew.
        let preview = photo.smallId, address = photo.small;
        uses.push(again => {
          if (preview !== photo.smallId || address !== photo.small || again) {
            preview = photo.smallId;
            address = photo.small;
            if (button.classList.contains('coming')) previewWhileLoading();
          }
          if (again && shot_.state === 'here') { shot_.state = 'idle'; button.replaceChildren(); load({asIs: true}); return; }
          if (shot_.lost && !shot_.trying && shot_.failedAt !== photo.src) load({asIs: true});
        });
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
    $('journey').hidden = !trip.stops.length;
    // The heading has the sender's line and which visit this was; the journal says the rest of what their history knows.
    const account = words.firsts;
    if (account) { $('history').textContent = account; $('history').hidden = false; }
    // The countries are named in the heading. Where it has no room for all of them, the journal names every one.
    const through = () => {
      if (stage.classList.contains('full')) return;
      const cut = !$('lands').hidden && $('lands').scrollHeight > $('lands').clientHeight + 1;
      $('through').textContent = cut ? 'Through ' + words.countries + '.' : '';
      $('through').hidden = !cut;
      // A line too long for the heading is read whole in the journal.
      const more = Boolean(trip.line) && $('lead').scrollHeight > $('lead').clientHeight + 1;
      $('opening').textContent = more ? trip.line : '';
      $('opening').hidden = !more;
    };
    through();

    // ---- The trip in short: one row, as many figures as there are.
    const tiles = [[trip.length, trip.length === 1 ? 'day' : 'days'], [words.places, words.places === 1 ? 'place' : 'places'],
      [trip.photos || 0, trip.trimmed ? 'shared photos' : trip.photos === 1 ? 'photo' : 'photos']].filter(tile => tile[0]);
    for (const [figure, label] of tiles) {
      const tile = make('div', 'tile');
      tile.append(make('strong', '', figure.toLocaleString('en-GB')), make('span', '', label));
      $('tiles').appendChild(tile);
    }
    if (words.far) { $('far').textContent = words.far; $('far').hidden = false; }
    $('short').hidden = false;

    // ---- The cards over the map, place by place.
    const cards = [];
    // Cards without a small copy show the visit number.
    const thumb = (photo, mark) => {
      const made = make('span', 'thumb');
      if (photo) {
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
    const toPlace = i => {
      reading = i;
      if (layers.length) { readJournal(places[i]); return; }
      places[i].scrollIntoView({behavior: still() ? 'auto' : 'smooth', block: 'start'});
      const heading = places[i].querySelector('h2');
      heading.tabIndex = -1;
      heading.focus({preventScroll: true});
    };
    if (trip.stops.length) {
      const long = trip.stops.length > 10;
      trip.stops.forEach((stop, i) => {
        const photos = stop.photos || [], stay = tripLink.stay(trip, stop);
        const count = photos.length ? photos.length + (photos.length === 1 ? ' photo' : ' photos') : '';
        card('', thumb(photos[0], String(i + 1)), stop.name, stay,
          [stop.first ? 'First time here' : '', count].filter(Boolean).join(' · '),
          from => { if (film) film.open(from, {stop: i}); else toPlace(i); },
          // Only where the sender wrote something about the place.
          !stop.line && !photos.some(photo => photo.line) ? null : {label: 'Read about ' + stop.name, act: () => toPlace(i)}, long ? 'Stop ' + (i + 1) + ' of ' + trip.stops.length : '',
          [(typeof tripFilm === 'undefined' ? 'Read about ' : 'Play the trip from ') + (trip.stops.length > 1 ? 'stop ' + (i + 1) + ' of ' + trip.stops.length + ', ' : '') + stop.name, stay,
            stop.first ? 'first time here' : '', count].filter(Boolean).join(', ') + '.');
      });
      rail.hidden = false;
    }

    // The selected visit has a card of its own. Its town is the current pin on both maps.
    // -1 is the whole trip.
    let selected = -1, current = -1, apple = null;
    // `strayed`: the reader has moved the full-screen map since a place was last chosen. `inSight`: the places
    // that stand in the part of the map that can be seen, as the pins were last placed.
    // `arrival`: Apple's map has drawn and waits for the reader to be done with the drawing they moved.
    let strayed = false, inSight = new Set(), arrival = null, drawnCentre = null;
    const focus = i => {
      if (i === selected && !strayed) return;
      selected = i;
      current = townOf[i] ?? -1;
      strayed = false;
      cards.forEach((item, k) => item.classList.toggle('on', k === i));
      faces.forEach((face, k) => {
        face.classList.toggle('on', k === current);
        if (towns[k].visits.length > 1) describe(face, k, k === current ? trip.stops[i] : null);
      });
      if (arrival) arrival();
      if (apple) apple.go(current, false);
      aimDrawn(true);
    };
    // Where a card comes to rest: at the rail's own edge, which is further in beside a screen's cut-out.
    const edgeOf = () => parseFloat(getComputedStyle(rail).paddingLeft) || 16;
    // A pin pressed brings its card.
    let picked = -1;
    const choose = i => {
      picked = i;
      rail.scrollTo({left: cards[i].offsetLeft - edgeOf(), behavior: still() ? 'auto' : 'smooth'});
      focus(i);
    };
    // Each press on a shared pin brings the next visit to that town.
    const chooseTown = i => {
      const visits = towns[i].visits;
      choose(visits[(visits.indexOf(selected) + 1) % visits.length]);
    };
    // The cards at their start show the whole trip, unless the first place was chosen by its pin.
    let settle = null, movingRail = false;
    for (const event of ['pointerdown', 'wheel', 'keydown']) rail.addEventListener(event, () => { movingRail = true; }, {passive: true});
    rail.addEventListener('scroll', () => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (strayed && !movingRail) return;
        movingRail = false;
        const edge = rail.scrollLeft + edgeOf();
        let best = 0;
        cards.forEach((item, k) => { if (Math.abs(item.offsetLeft - edge) < Math.abs(cards[best].offsetLeft - edge)) best = k; });
        const kept = picked === best;
        picked = -1;
        focus(best || kept ? best : -1);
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
        const reach = Math.max(...['context', 'title', 'lead', 'visit', 'facts', 'lands', 'play'].filter(id => $(id).offsetHeight).map(id => { words.selectNodeContents($(id)); return words.getBoundingClientRect().right - from; }));
        // The round button, or Done, as wide as it is and where it is.
        const knob = stage.classList.contains('full') ? $('shrink') : $('expand');
        const right = knob.hidden ? 16 + inR : Math.max(16, across - (knob.getBoundingClientRect().left - from) + 8);
        if (across - reach - 16 - right >= 200) return {top: 4, bottom, left: reach + 16, right, low: true, beside: true};
      }
      return {top: $('head').offsetHeight, bottom, left: inL, right: inR, low: under < 260, beside: false};
    };
    // ---- The places on the map: one set of pins, placed by one rule, on whichever map is on screen.
    const lengthOf = stop => stop.length ? ' · ' + stop.length + (stop.length === 1 ? ' day' : ' days') : '';
    // A pin whose photograph came or went is another marker: measured again, and placed again.
    let refits = 0;
    const refit = () => { if (figures.length) { cancelAnimationFrame(refits); refits = requestAnimationFrame(() => { measure(); if (live && apple) apple.lay(); else layDrawn(); }); } };
    // A number's own marker is measured too, at each of its sizes: `figures` has, for each place, how wide and
    // how high it stands as an ordinary pin, a smaller one, a numbered dot of a long trip and the chosen one.
    let figures = [];
    const ordinary = {plain: 44, small: 36, dense: 24, on: 52};
    const describe = (pin, i, visit) => {
      const {stop, numbers} = towns[i], days = visit ? lengthOf(visit) : '';
      pin.setAttribute('aria-label', numbers + '. ' + stop.name + days.replace(' · ', ', '));
      pin.querySelector('.name i').textContent = days;
    };
    const faces = towns.map(({stop, photo, numbers, visits}, i) => {
      const pin = make('button', 'pin'), lift = make('span', 'lift'), face = make('span', 'face');
      pin.type = 'button';
      pin.classList.toggle('dot', !photo);
      pin.classList.toggle('shared', visits.length > 1);
      lift.append(face);
      if (photo) {
        const order = make('span', 'order', numbers);
        // A photograph that cannot be had leaves the place its number, until a fresh address brings it.
        little(photo, image => { face.classList.remove('figure'); face.replaceChildren(image); face.after(order); refit(); },
          () => { order.remove(); face.classList.add('figure'); face.textContent = numbers; refit(); }, true);
      } else {
        face.classList.add('figure');
        face.textContent = numbers;
      }
      const name = make('span', 'name', stop.name);
      // The chosen place also says how long the stay was.
      name.appendChild(make('i'));
      lift.append(name);
      pin.append(make('span', 'tie'), make('span', 'mark'), lift);
      describe(pin, i, visits.length === 1 ? stop : null);
      // Among crowded dots a press means the nearest face, whichever button it landed on. A key, or an
      // assistive activation, means this place.
      // A drag of the map that began on a pin was not a press.
      pin.onclick = event => { if (dragged) return; if (pin.classList.contains('dense') && event.detail > 0) near(event.pageX, event.pageY, i); else if (fresh()) chooseTown(i); };
      return pin;
    });
    // The room each name takes, as an ordinary pin and as the chosen one: measured on the page itself,
    // and again whenever the size of the text changes.
    let visitSizes = [];
    // The journal's numbers have the room of the widest of them.
    const column = () => { $('journey').style.setProperty('--n', Math.max(34, ...places.map(place => place.querySelector('.n').offsetWidth)) + 'px'); };
    const measure = () => {
      column();
      const rule = make('span', 'pin'), lift = rule.appendChild(make('span', 'lift'));
      rule.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0';
      stage.appendChild(rule);
      visitSizes = trip.stops.map(stop => {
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
      const face = lift.appendChild(make('span', 'face figure')), order = lift.appendChild(make('span', 'order'));
      figures = faces.map((pin, i) => {
        const bare = pin.querySelector('.face').classList.contains('figure'), sized = {};
        const {numbers, photo, visits} = towns[i];
        face.textContent = order.textContent = numbers;
        for (const [key, least] of Object.entries(ordinary)) {
          rule.className = 'pin' + (photo ? '' : ' dot') + (visits.length > 1 ? ' shared' : '') + (key === 'plain' ? '' : ' ' + key);
          const one = bare ? face : order, grown = bare && key === 'on' ? 1.18 : 1;
          const min = photo || key === 'on' ? least : 24;
          sized[key] = {w: Math.max(min, Math.ceil(one.offsetWidth * grown)), h: Math.max(min, Math.ceil(one.offsetHeight * grown))};
        }
        pin.style.setProperty('--wide', (sized.on.w - 52) / 2 + 'px');
        pin.style.setProperty('--high', (sized.on.h - 52) / 2 + 'px');
        return sized;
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
      const sizes = towns.map(({visits}, i) => visitSizes[i === current ? selected : visits[0]]);
      const box = stage.getBoundingClientRect(), {top, bottom, left, right} = covered();
      const safe = {left: box.left + scrollX + left + 6, right: box.right + scrollX - right - 6,
        top: box.top + scrollY + Math.max(top - 30, 8), bottom: box.bottom + scrollY - bottom - 4};
      // The way back to the trip, while it is offered, has room of its own: no marker, no name stands under it.
      const knob = $('recall').hidden ? null : (r => ({left: r.left + scrollX - 6, right: r.right + scrollX + 6, top: r.top + scrollY - 6, bottom: r.bottom + scrollY + 6}))($('recall').getBoundingClientRect());
      // The whole marker: its photograph or number, and its name on one or two lines under it.
      const room = (i, small) => {
        const on = i === current, face = figures[i][on ? 'on' : small ? 'small' : 'plain'], name = on ? sizes[i].on : sizes[i].plain;
        return {w: Math.max(face.w + 8, name.w) + 8, up: face.h / 2 + 4, down: (small && !on ? 20 : 27) + (on ? (face.h - 52) / 2 : 0) + name.h + 4};
      };
      const place = (set, small, dots) => {
        const rooms = new Map(set.map(i => [i, dots && i !== current ? {w: figures[i].dense.w + 6, up: figures[i].dense.h / 2 + 3, down: figures[i].dense.h / 2 + 3} : room(i, small)]));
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
      // Even at the smallest size every town keeps its numbers.
      const dense = towns.length > 10 || (tight && placed.left > 0);
      if (dense) placed = place(all, true, true);
      where = spots.map((p, i) => placed.moved.get(i) || {x: NaN, y: NaN});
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
          const size = figures[k][dense ? 'dense' : tight ? 'small' : 'plain'];
          const half = size.w / 2 + (dense ? 4 : 2), high = size.h / 2 + (dense ? 4 : 2);
          others.push([p.x - half, p.y - high, p.x + half, p.y + high]);
          if (!dense) { const n = sizes[k].plain, from = p.y + (tight ? 20 : 27); others.push([p.x - n.w / 2, from, p.x + n.w / 2, from + n.h]); }
        });
        if (logo) others.push([logo.left, logo.top, logo.right, logo.bottom]);
        if (knob) others.push([knob.left, knob.top, knob.right, knob.bottom]);
        const hits = (l, t, r, b, pad) => others.some(o => l < o[2] + pad && r > o[0] - pad && t < o[3] + pad && b > o[1] - pad);
        // How much the chosen marker is wider and higher than the usual one, on each side.
        const wide = (figures[current].on.w - 52) / 2, high = (figures[current].on.h - 52) / 2;
        const boxAt = (c, key) => {
          const [l, t] = key === 'above' ? [c.x - name.w / 2, c.y - 30 - high - name.h] : key === 'left' ? [c.x - 35 - wide - name.w, c.y - name.h / 2]
            : key === 'right' ? [c.x + 35 + wide, c.y - name.h / 2] : [c.x - name.w / 2, c.y + 27 + high];
          return [l, t, l + name.w, t + name.h];
        };
        const clear = ([l, t, r, b]) => {
          if (l < safe.left || r > safe.right || t < safe.top || b > safe.bottom) return false;
          if (hits(l, t, r, b, 3)) return false;
          for (const {from, to} of legs) if (crossed(spots[from].x, spots[from].y, spots[to].x, spots[to].y, l - 2, t - 2, r + 2, b + 2)) return false;
          return true;
        };
        const sides = ['', 'above', 'left', 'right'], home = where[current];
        const seek = () => {
          const key = sides.find(key => clear(boxAt(home, key)));
          if (key !== undefined) return {key, at: home};
          // A step aside, the nearest first: the face itself must stand clear there too.
          for (const far of [30, 46]) for (let turn = 0; turn < 8; turn++) {
            const c = {x: home.x + Math.cos(turn * Math.PI / 4) * far, y: home.y + Math.sin(turn * Math.PI / 4) * far};
            if (c.x - 30 - wide < safe.left || c.x + 30 + wide > safe.right || c.y - 30 - high < safe.top || c.y + 30 + high > safe.bottom || hits(c.x - 28 - wide, c.y - 28 - high, c.x + 28 + wide, c.y + 28 + high, 2)) continue;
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
          const on = i === current, size = on ? sizes[i].on : sizes[i].plain;
          // The chosen place's name is counted where it stands (above); under it is then only its face.
          const bare = on && (side || form === 'mute');
          const own = figures[i][on ? 'on' : dense ? 'dense' : 'plain'], more = on ? (own.h - 52) / 2 : 0;
          const across = bare ? own.w / 2 + 4 : dense && !on ? own.w / 2 + 6 : Math.max(52, own.w, size.w) / 2;
          const under = bare ? 34 + more : dense && !on ? own.h / 2 + 8 : 34 + more + size.h;
          return Math.abs(m.x - p.x) < half + across && p.y > m.y - 38 - more && p.y < m.y + under;
        });
      };
      return {safe, dense, fits};
    };
    // One press is one choice, also where the map and a pin both hear it.
    let pressed = 0;
    const fresh = () => { const now = performance.now(); if (now - pressed < 300) return false; pressed = now; return true; };
    // A finger between markers means the nearest one, when it is close.
    // A press on one of the crowded pins (`own`) means that pin unless another face is nearer.
    const near = (x, y, own = -1) => {
      if (!fresh()) return;
      const far = where.map(p => Math.hypot(p.x - x, p.y - y));
      let best = -1;
      far.forEach((d, i) => { if (d === d && (best < 0 || d < far[best])) best = i; });
      if (best >= 0 && far[best] < 34) chooseTown(best);
      else if (own >= 0) chooseTown(own);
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
        (current >= 0 ? !inSight.has(current) : inSight.size < towns.length);
      if (lost) {
        knob.textContent = current >= 0 ? 'Show ' + towns[current].stop.name : 'Show whole trip';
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
      if (arrival) arrival();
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
      if (strayed && !live && drawnCentre && stage.classList.contains('full')) {
        const {x, y, scale} = drawnCentre;
        chart = {left: x - scale * (wide + left - right) / 2, top: y - scale * (tall + top - bottom) / 2,
          width: wide * scale, height: tall * scale};
      } else chart = current >= 0 && points[current] ? closeUp(current) : whole;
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
        for (const [x, y] of points) test(x, y);
        for (const {path} of legs) for (let k = 1; k < path.length && least > 0; k++) {
          const [ax, ay] = path[k - 1], [bx, by] = path[k], parts = Math.min(400, Math.ceil(Math.hypot(bx - ax, by - ay) / grain));
          test(bx, by);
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
        movingRail = false;
        const {left, top, right, bottom} = covered(), unit = chart.width / wide;
        drawnCentre = {x: chart.left + unit * (wide + left - right) / 2, y: chart.top + unit * (tall + top - bottom) / 2, scale: unit};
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
      const moved = event => {
        if (live && stage.classList.contains('full') && event.target.closest('#apple')) {
          strayed = true;
          movingRail = false;
          drawnCentre = null;
        }
      };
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
    // The trip's displayed distance is rounded. Eligibility uses each leg's
    // straight distance before rounding, between the shared town centres.
    const drivable = ({from, to}) => {
      const a = towns[from].stop, b = towns[to].stop, rad = Math.PI / 180;
      const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
      const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
      return km >= 0.5 && km <= 500;
    };
    const requested = legs.filter(drivable).slice(0, 20);
    const routeLeg = async (leg, directions, at, until) => {
      const {from, to, start} = leg;
      leg.pending = true;
      trace(leg);
      let ticket;
      try {
        const answer = new Promise((resolve, reject) => {
          const transportType = mapkit.Directions.Transport?.Automobile ?? 'AUTOMOBILE';
          ticket = directions.route({origin: at[from], destination: at[to], transportType},
            (error, result) => error ? reject(error) : resolve(result));
          if (ticket?.then) ticket.then(resolve, reject);
        });
        const result = await bounded(answer, until - performance.now());
        const route = result?.routes?.[0], path = route?.polyline?.points || route?.path;
        if (gone || performance.now() > until || !Array.isArray(path) || path.length < 2 ||
            !path.every(p => Number.isFinite(p?.latitude) && Math.abs(p.latitude) <= 90 && Number.isFinite(p.longitude))) return;
        if (atlas) {
          // Keep the drawing on the same side of the date line as this leg.
          leg.path = path.map(p => project(p.latitude, p.longitude + 360 * Math.round((start - p.longitude) / 360)));
        }
        for (const line of leg.overlays || []) line.points = path;
      } catch (error) {
        // A failed or late leg keeps its original straight piece.
        if (error?.message === 'late' && ticket != null) directions.cancel?.(ticket);
      } finally {
        leg.pending = false;
        trace(leg);
        for (const line of leg.overlays || []) line.style.strokeOpacity = 1;
      }
    };
    const routeLegs = async at => {
      if (!requested.length) return;
      let directions;
      try { directions = new mapkit.Directions(); } catch { return; }
      const until = performance.now() + 4000;
      // A failure, even while cancelling, belongs to just that leg.
      await Promise.allSettled(requested.map(leg => routeLeg(leg, directions, at, until)));
      if (!atlas || gone) return;
      // Only the outer limits of the roads are needed to frame the drawing.
      let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
      for (const {path} of requested) for (const [x, y] of path) {
        west = Math.min(west, x); east = Math.max(east, x);
        north = Math.min(north, y); south = Math.max(south, y);
      }
      bounds.push([west, north], [east, south]);
    };
    const marker = (at, element, size) => new mapkit.Annotation(at, () => element,
      {anchorOffset: new DOMPoint(0, -size / 2), size: {width: size, height: size}, calloutEnabled: false, displayPriority: 1000});
    const aim = (map, marks, at, i, moving) => {
      // Room around the places for their pins, and under them for their names.
      const low = covered().low;
      if (i < 0) map.showItems(marks, {animate: moving, padding: new mapkit.Padding(low ? 26 : 44, low ? 30 : 48, low ? 40 : 64, low ? 30 : 48), minimumSpan: new mapkit.CoordinateSpan(reach * 2, reach * 2)});
      else map.setRegionAnimated(new mapkit.CoordinateRegion(at[i], new mapkit.CoordinateSpan(reach, reach)), moving);
    };
    let film = null;
    // The map full screen, while it is open.
    let fullLayer = null;
    const startApple = async () => {
      // Without Apple's map the drawing stays, under the same pins, and opens full screen too.
      const fail = () => {
        apple = null;
        live = false;
        if (film) film.mapLost();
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
          return;
        }
        $('expand').hidden = stage.classList.contains('full');
        drawStage();
      };
      mapkit.addEventListener('error', fail);
      mapkit.init({authorizationCallback: done => done(tripMapToken)});
      const at = towns.map(({stop}) => new mapkit.Coordinate(stop.lat, stop.lon));
      const routing = routeLegs(at);
      // Across the date line the drawing stays, with the same driving routes.
      if (wraps) {
        await routing;
        if (!gone && !printing) drawStage();
        return;
      }
      $('apple').hidden = false;
      const map = new mapkit.Map($('apple'), calm());
      // Frame the whole path, including any bends beyond the towns.
      const anchors = at.map(spot => new mapkit.Annotation(spot, () => make('span', 'anchor'),
        {size: {width: 2, height: 2}, calloutEnabled: false, enabled: false, displayPriority: 1000}));
      const marks = faces.map((face, i) => marker(at[i], face, 52));
      for (const leg of legs) {
        const path = [at[leg.from], at[leg.to]], opacity = leg.pending ? 0.35 : 1;
        leg.overlays = [stroke(path, 7, '#fffaf0', opacity), stroke(path, 3.5, '#d55d45', opacity)];
      }
      const casings = legs.map(leg => leg.overlays[0]);
      if (legs.length) map.addOverlays([...casings, ...legs.map(leg => leg.overlays[1])]);
      const extent = [...anchors, ...casings];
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
      // It ends by itself once the map has stood still for half a second with no finger on it.
      let where_ = '', stood = 0, finger = false;
      stage.addEventListener('pointerdown', () => { finger = true; if (live && !roll) roll = requestAnimationFrame(rolling); }, true);
      for (const kind of ['pointerup', 'pointercancel']) addEventListener(kind, () => { finger = false; stood = performance.now(); }, true);
      const rolling = now => {
        const seen = map.visibleMapRect, view = [seen.origin.x, seen.origin.y, seen.size.width].join(' ');
        if (view !== where_) { where_ = view; stood = now; if (live) part(true); }
        if (!finger && now - stood > 500) { roll = 0; if (live) part(); return; }
        if (roll) roll = requestAnimationFrame(rolling);
      };
      map.addEventListener('region-change-start', () => { stood = performance.now(); if (!roll) roll = requestAnimationFrame(rolling); });
      map.addEventListener('region-change-end', () => { cancelAnimationFrame(roll); roll = 0; if (live) part(); });
      map.addEventListener('single-tap', event => { if (live && event.pointOnPage) near(event.pointOnPage.x, event.pointOnPage.y); });
      // The drawing gives way only when the real map has drawn itself. Then the pins move to it.
      // A drawing the reader has moved, full screen, stays as they put it: Apple's map waits until another place is
      // chosen, the trip is shown whole again, or the full screen is closed.
      let complete = false, ready = false;
      const reveal = () => {
        if (!ready || !complete || !apple || live || gone) return;
        if (strayed && stage.classList.contains('full')) arrival = arrive; else arrive();
      };
      map.addEventListener('complete', () => { complete = true; reveal(); });
      const arrive = () => {
        arrival = null;
        if (!apple) return;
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
      };
      let layout = '';
      const pad = () => {
        const {top, bottom, left, right} = covered();
        const size = [stage.clientWidth, stage.clientHeight, top, bottom, left, right].join(' ');
        if (layout === size) return false;
        layout = size;
        // Under each pin stands its name: the map leaves room for it above the cards.
        map.padding = new mapkit.Padding(Math.max(0, top - 12), right + 12, bottom + 36, left + 12);
        return true;
      };
      apple = {
        pad,
        go(i, quick) {
          if (!ready) return;
          aim(map, extent, at, i, !still() && !quick);
          // The chosen pin changes at once; the others follow when the map has settled.
          if (live) part();
        },
        free(on) { map.isScrollEnabled = on; map.isZoomEnabled = on; },
        // The pins and the names placed again where the map stands, as when something came to stand over it.
        lay() { if (live) part(true); }
      };
      // A map that arrives while the stage is already full screen can be moved at once.
      apple.free(stage.classList.contains('full'));
      // The drawing shows each leg as it arrives. Only fit and reveal the
      // satellite map once the last leg has answered or timed out.
      await routing;
      if (!apple || gone) return;
      pad();
      ready = true;
      apple.go(current, true);
      reveal();
    };
    if (typeof tripMapToken === 'string' && tripMapToken && trip.stops.length && (!wraps || requested.length)) {
      let started = false;
      window.initMapKit = () => {
        if (started || gone) return;
        started = true;
        startApple().catch(() => { apple = null; $('apple').hidden = true; });
      };
      const script = make('script');
      script.src = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.core.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.callback = 'initMapKit';
      script.dataset.libraries = 'map,annotations,overlays' + (requested.length ? ',services' : '');
      document.head.appendChild(script);
    }
    // While the page is on its way to paper the map stays as it was drawn for paper.
    let again = null, printing = false;
    const relay = new ResizeObserver(() => {
      clearTimeout(again);
      again = setTimeout(() => {
        if (printing || gone) return;
        const keep = strayed && stage.classList.contains('full');
        if (!keep && arrival) arrival();
        measure();
        gauge();
        roomy();
        drawStage();
        if (apple) {
          const resized = apple.pad();
          if (!keep && resized) apple.go(current, true);
          else if (live) apple.lay();
        }
        through();
        recall();
      }, 150);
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
        if (arrival && !gone) arrival();
        recall();
        const to = none ? $('play') : $('expand');
        if (to && !toJournal && !gone) to.focus();
      }, 'body > header, .journal, #travels, #discover, #footnote, #to-map, body > footer');
      $('shrink').focus();
    };
    $('shrink').onclick = leave;

    // The way back to the map, while the journal is being read: it names the place being read.
    // It is offered between the map and the invitation, not over either.
    let above = true, within = false, inviting = false;
    const back = () => {
      $('to-map').hidden = gone || above || !within || inviting;
      // With no map there is no map to go back to: the way back leads to the trip's first screen.
      label = stage.classList.contains('mapless') ? '↑ Trip overview' : reading >= 0 ? '↑ ' + trip.stops[reading].name + ' on the map' : '↑ Map';
      $('to-map').setAttribute('aria-label', label.slice(2));
      clearOff(true);
    };
    // It never stands on the journal's words. Where it would, it takes the first clear spot, at the other side or a
    // little higher, and stays there while that is clear; with none it is put away until there is one.
    const written = [...document.querySelectorAll('#opening, #history, #through, .place .n, .place h2, .place .stay, .place .said, .journal figcaption, #short h2, .tile, #far, #print-row')];
    // Where the whole of what it says has no room, it says "↑ Map" alone; to whoever hears it, it says the whole.
    // While the page is scrolled it stays as it is as long as it can; when the page rests it takes the best spot.
    let berth = 0, label = '', brief = false, resting = null;
    const long = new Map();
    const clearOff = rest => {
      const button = $('to-map');
      if (button.hidden || layers.length) return;
      const high = innerHeight, reach_ = button.offsetHeight + 190, lines = [], ruler = document.createRange();
      for (const part of written) {
        const box = part.getBoundingClientRect();
        if (!box.height || box.bottom < high - reach_ || box.top > high) continue;
        if (part.matches('.n, .tile')) { lines.push(box); continue; }
        ruler.selectNodeContents(part);
        for (const line of ruler.getClientRects()) lines.push(line);
      }
      const short = stage.classList.contains('mapless') ? '↑ Trip' : '↑ Map', wide = document.documentElement.clientWidth;
      const says = text => { if (button.textContent !== text) button.textContent = text; };
      const size = text => { if (!long.has(text)) { says(text); long.set(text, {w: button.offsetWidth, h: button.offsetHeight}); } return long.get(text); };
      const style = getComputedStyle(button), edge = Math.max(14, edgeOf() - 2), low = parseFloat(style.bottom) - (parseFloat(style.getPropertyValue('--up')) || 0) || 16;
      const spots = [0, 44, 88, 132].flatMap(up => [{left: false, up}, {left: true, up}]);
      const free = ({left, up}, {w, h}) => {
        const x = left ? edge : wide - edge - w, y = high - low - up;
        return !lines.some(line => line.right > x - 4 && line.left < x + w + 4 && line.bottom > y - h - 4 && line.top < y + 4);
      };
      let found = !rest && free(spots[berth], size(brief ? short : label)) ? berth : -1;
      for (const less of found < 0 ? [false, true] : []) {
        found = spots.findIndex(spot => free(spot, size(less ? short : label)));
        if (found >= 0) { brief = less; break; }
      }
      says(brief ? short : label);
      // The reader who is on it with the keyboard keeps it.
      button.classList.toggle('away', found < 0 && document.activeElement !== button);
      if (found >= 0) berth = found;
      button.style.setProperty('--up', spots[berth].up + 'px');
      button.classList.toggle('left', berth % 2 === 1);
    };
    new ResizeObserver(() => { long.clear(); clearOff(true); }).observe($('trip'));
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
        if (now !== reading) { reading = now; back(); } else clearOff();
        clearTimeout(resting);
        resting = setTimeout(() => clearOff(true), 200);
      };
      addEventListener('scroll', () => { if (!asked) { asked = true; requestAnimationFrame(read); } }, {passive: true});
      addEventListener('resize', read);
      read();
    }
    const toMap = i => {
      scrollTo({top: 0, behavior: still() ? 'auto' : 'smooth'});
      if (i >= 0) choose(i);
      // The focus returns with the reader: to the card of the place that was being read, or to the first.
      const card = cards[i], main = i < 0 ? $('play') : card && (card.querySelector('.main') || card);
      if (main) main.focus({preventScroll: true});
    };
    $('to-map').onclick = () => toMap(reading);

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
    let pic = $('viewer-photo'), bare_ = null, viewerHint = null, viewerWait = null;
    const quietViewer = () => {
      for (const task of [bare_, calm_, viewerHint, viewerWait]) clearTimeout(task);
      $('viewer-hint').hidden = true;
    };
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
      clearTimeout(viewerWait);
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
          viewerHint = setTimeout(() => { $('viewer-hint').hidden = true; }, 3600);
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
        for (const near of [n + 1, n - 1]) if (shots[near]) request(shots[near].photo);
      };
      // With nothing on screen, or a photograph tried again, the wait is said at once; otherwise after a moment.
      if (looking < 0 || again) wait(again); else viewerWait = setTimeout(() => { if (ask === asked && looking !== n) wait(); }, 350);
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
        quietViewer();
        rest();
        asked++;
        // The journal is where it was, and so is the focus: on the photograph that was opened.
        if (!toJournal && !gone && shots[opened]) shots[opened].button.focus({preventScroll: true});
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
    // That one is given up: the viewer keeps the photograph and the words the player was opened from.
    $('viewer-play').onclick = () => {
      const on = shots[looking];
      if (!on || pic.hidden) return;
      view(looking);
      quietViewer();
      if (film) film.open($('viewer-play'), {stop: on.stop, shot: looking});
    };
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

    // ---- Play the trip: the film of the journey has a file of its own (film.js). It is given the trip, the way every
    // photograph is fetched, the maps and the page's layers; the journal keeps everything it leaves out.
    // The sender's own figures, when they sent them along: the same invitation a comparison link carries, read by the
    // same reader.
    const invite = typeof challenge === 'undefined' || !trip.compare ? null : challenge.decode('v2.' + trip.compare);
    const theirs = Boolean(invite && invite.id === 'countries' && (invite.name || '').normalize() === (trip.name || '').normalize());
    // Without the film nothing on the page says that it plays: a card leads to the place in the journal.
    if (typeof tripFilm === 'undefined') document.documentElement.classList.add('no-film');
    let sayPlay = () => {};
    if (trip.stops.length && typeof tripFilm !== 'undefined') {
      film = tripFilm({trip, words, shots, atlas, lons, wraps, request, fetched, copyOf, still, motion, calm, enter, leave,
        travels: theirs ? {count: invite.count, codes: invite.codes || []} : null,
        closed: () => sayPlay(), learned: () => sayPlay(), came: () => got(), waiting: (from, on) => { from.classList.toggle('waiting', on); if (on) from.setAttribute('aria-busy', 'true'); else from.removeAttribute('aria-busy'); },
        gone: () => gone, returning: () => Boolean(toJournal), maps: () => Boolean(apple),
        readJournal: () => readJournal(shots.length ? places[shots[0].stop]
          : ['opening', 'history', 'through'].map($).find(item => !item.hidden) || $('journey').firstElementChild)});
      uses.push(again => film.renewed(again));
      // The button that plays it says how long it is, on this screen.
      sayPlay = () => {
        const seconds = film.seconds();
        $('play-long').textContent = ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
        $('play').setAttribute('aria-label', 'Play the trip, ' + seconds + ' seconds');
      };
      sayPlay();
      let resized = null;
      addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => { if (!film.isOpen()) sayPlay(); }, 200); });
      motion.addEventListener('change', sayPlay);
      // The film's photographs are asked for as soon as the page is there. A thin line in the button shows how much of
      // the beginning has come; it goes when all of it has, or after eight seconds.
      let patient = true;
      const got = () => { const share = film.share(); $('play').style.setProperty('--got', share.toFixed(2)); $('play').classList.toggle('getting', patient && share < 1); };
      const fetchAll = () => { film.load(); got(); setTimeout(() => { patient = false; got(); }, 8000); };
      $('play').onclick = () => film.open($('play'));
      $('play').hidden = false;
      if (navigator.connection && navigator.connection.saveData) { /* asked for when Play is pressed */ }
      else if (!document.hidden) fetchAll();
      else document.addEventListener('visibilitychange', fetchAll, {once: true});
    }
    document.addEventListener('keydown', event => {
      if (!layers.length) return;
      if (event.key === 'Escape') { leave(); return; }
      if (film && film.isOpen()) { film.key(event); return; }
      const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (by && !viewer.hidden) view(wanted + by);
    });

    // ---- The sender's own travels, when they sent their figures along: the same invitation a comparison link
    // carries, read by the same reader. One that cannot be read is left out.
    if (theirs) {
      const name = invite.name || '';
      const codes = (invite.codes || []).filter(code => atlas && (atlas.paths[code] || atlas.dots[code]));
      const whole_ = codes.length === invite.count;
      $('travels-title').textContent = name ? name + '’s travels' : 'The sender’s travels';
      const regions = codes.map(code => atlas.continents?.[atlas.countries.indexOf(code)]);
      const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
      const figures_ = [[invite.count, invite.count === 1 ? 'country visited' : 'countries visited']];
      // Continents are counted from the whole list, never from a part of it.
      if (!whole_) figures_.push([codes.length, 'mapped']);
      else if (regions.every(Boolean)) {
        const continents = new Set(regions).size;
        figures_.push([continents, continents === 1 ? 'continent' : 'continents']);
      }
      if (trip.visit && trip.countries.length === 1) figures_.push([nth(trip.visit), 'time in ' + trip.countries[0].name]);
      for (const [figure, label] of figures_) {
        const tile = make('div', 'tile');
        tile.append(make('strong', '', String(figure)), make('span', '', label));
        $('travels-figures').appendChild(tile);
      }
      if (atlas && codes.length) {
        const svg = node('svg', {viewBox: '0 6 ' + atlas.width + ' ' + (atlas.height - 40), role: 'img'}, $('travels-map')), been = new Set(codes);
        svg.setAttribute('aria-label', 'World map showing ' + codes.length + ' of ' + invite.count + (invite.count === 1 ? ' country' : ' countries'));
        for (const code in atlas.paths) node('path', {class: been.has(code) ? 'been' : 'other', d: atlas.paths[code]}, svg);
        for (const code of codes) if (atlas.dots[code]) node('circle', {class: 'been', cx: atlas.dots[code][0], cy: atlas.dots[code][1], r: 5}, svg);
      } else $('travels-map').hidden = true;
      const to = '../compare/?shown=1#v2.' + trip.compare, ask = 'Compare with ' + (name || 'your friend');
      for (const id of ['travels-compare', 'story-compare']) { $(id).href = to; $(id).textContent = ask; $(id).hidden = false; }
      $('travels').hidden = false;
    }

    $('promise').textContent = 'This page shows only what ' + who + ' chose to share.' +
      (trip.kept ? ' ' + (trip.name || 'Your friend') + ' can disable this trip link at any time. Copies already saved will remain.' : '') +
      (trip.photos ? ' Shared places remain visible alongside the photos.' : '') +
      (trip.trimmed ? ' This selection includes up to 6 photos per place and 40 for the trip.' : '');
    if (trip.kept) {
      $('report').hidden = false;
      $('report').href = 'mailto:support@nomentra.app?subject=' + encodeURIComponent('Report a shared trip (reference ' + trip.ref + ')');
    }
  }
})();
