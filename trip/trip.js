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
    const little = (photo, show, without) => {
      let current;
      const mount = () => {
        const item = request(photo, true);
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
    const stage = $('stage'), rail = $('rail'), story = $('story'), viewer = $('viewer');
    document.title = words.title + ' | Nomentra';
    $('context').textContent = (trip.name ? 'From ' + trip.name + ' · ' : '') + words.when;
    $('title').textContent = words.title;
    // The person first: the sender's own line, then what their history knows, then the figures.
    $('lead').textContent = trip.line || '';
    $('lead').hidden = !trip.line;
    $('visit').textContent = words.visit.replace(/\.$/, '');
    $('visit').hidden = !words.visit;
    $('facts').textContent = words.flags + '  ' + words.line;
    $('play').hidden = !trip.stops.length;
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
    // and the days no place was shared for, in their order.
    const shots = [], places = [];
    const gaps = tripLink.gaps(trip);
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
    gaps.forEach(gap);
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
    // A place's card and its pin show the small copy of a photograph. A trip sent without small copies shows
    // numbers there.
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
    if (trip.stops.length) {
      const long = trip.stops.length > 10;
      trip.stops.forEach((stop, i) => {
        const photos = stop.photos || [], stay = tripLink.stay(trip, stop);
        const count = photos.length ? photos.length + (photos.length === 1 ? ' photo' : ' photos') : '';
        card('', thumb(photos[0], String(i + 1)), stop.name, stay,
          [stop.first ? 'First time here' : '', count].filter(Boolean).join(' · '),
          from => show(partFor(i), from, i),
          {label: 'Read about ' + stop.name, act: () => {
            reading = i;
            if (layers.length) readJournal(places[i]);
            else {
              places[i].scrollIntoView({behavior: still() ? 'auto' : 'smooth', block: 'start'});
              const heading = places[i].querySelector('h2');
              heading.tabIndex = -1;
              heading.focus({preventScroll: true});
            }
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
    // `arrival`: Apple's map has drawn and waits for the reader to be done with the drawing they moved.
    let strayed = false, inSight = new Set(), arrival = null, drawnCentre = null;
    const focus = i => {
      if (i === current && !strayed) return;
      current = i;
      strayed = false;
      cards.forEach((item, k) => item.classList.toggle('on', k === i));
      faces.forEach((face, k) => face.classList.toggle('on', k === i));
      if (arrival) arrival();
      if (apple) apple.go(i, false);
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
    const faces = trip.stops.map((stop, i) => {
      const photo = (stop.photos || [])[0], pin = make('button', 'pin'), lift = make('span', 'lift'), face = make('span', 'face');
      pin.type = 'button';
      pin.setAttribute('aria-label', (i + 1) + '. ' + stop.name + (stop.length ? ', ' + stop.length + (stop.length === 1 ? ' day' : ' days') : ''));
      lift.append(face);
      if (photo) {
        const order = make('span', 'order', String(i + 1));
        // A photograph that cannot be had leaves the place its number, until a fresh address brings it.
        little(photo, image => { face.classList.remove('figure'); face.replaceChildren(image); face.after(order); refit(); },
          () => { order.remove(); face.classList.add('figure'); face.textContent = String(i + 1); refit(); });
      } else {
        face.classList.add('figure');
        face.textContent = String(i + 1);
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
    // The journal's numbers have the room of the widest of them.
    const column = () => { $('journey').style.setProperty('--n', Math.max(34, ...places.map(place => place.querySelector('.n').offsetWidth)) + 'px'); };
    const measure = () => {
      column();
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
      const face = lift.appendChild(make('span', 'face figure')), order = lift.appendChild(make('span', 'order'));
      figures = faces.map((pin, i) => {
        const bare = pin.querySelector('.face').classList.contains('figure'), sized = {};
        face.textContent = order.textContent = String(i + 1);
        for (const [key, least] of Object.entries(ordinary)) {
          rule.className = 'pin' + (key === 'plain' ? '' : ' ' + key);
          // A photograph keeps its own size; in a long trip its number stands there without it.
          const one = bare ? face : key === 'dense' ? order : null, grown = key === 'on' ? 1.18 : 1;
          sized[key] = one ? {w: Math.max(least, Math.ceil(one.offsetWidth * grown)), h: Math.max(least, Math.ceil(one.offsetHeight * grown))} : {w: least, h: least};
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
          if (all.some(k => k !== n && !kept.includes(k) && Math.abs(spots[k].x - spots[n].x) < (figures[n].dense.w - 24) / 2 + 22 && Math.hypot(Math.max(0, Math.abs(spots[k].x - spots[n].x) - (figures[n].dense.w - 24) / 2), spots[k].y - spots[n].y) < (figures[n].dense.h - 24) / 2 + 22)) continue;
          const trial = place([...kept, n], true, true), stood = trial.moved.get(n);
          if (trial.left === 0 && Math.hypot(stood.x - spots[n].x, stood.y - spots[n].y) < 10) kept = [...kept, n];
        }
        placed = place(kept, true, true);
      }
      // A plain dot keeps its own spot, unless the way back to the trip stands on it: then it steps out from under
      // that button on its line, to the nearest side.
      const beside = p => {
        if (!knob || p.x + 9 < knob.left || p.x - 9 > knob.right || p.y + 9 < knob.top || p.y - 9 > knob.bottom) return {x: p.x, y: p.y};
        const ways = [[p.x, knob.bottom + 9], [p.x, knob.top - 9], [knob.left - 9, p.y], [knob.right + 9, p.y]]
          .filter(([x, y]) => x > safe.left && x < safe.right && y > safe.top && y < safe.bottom).sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y));
        return ways.length ? {x: ways[0][0], y: ways[0][1]} : {x: p.x, y: p.y};
      };
      where = spots.map((p, i) => !shown.has(i) ? {x: NaN, y: NaN} : placed.moved.get(i) || beside(p));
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
          const plain = dense && !kept.includes(k), size = figures[k][dense ? 'dense' : tight ? 'small' : 'plain'];
          const half = plain ? 9 : size.w / 2 + (dense ? 4 : 2), high = plain ? 9 : size.h / 2 + (dense ? 4 : 2);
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
          const own = figures[i][on ? 'on' : dense ? 'dense' : 'plain'], more = on ? (own.h - 52) / 2 : 0;
          const across = bare ? own.w / 2 + 4 : plain ? 10 : dense && !on ? own.w / 2 + 6 : Math.max(52, own.w, size.w) / 2;
          const under = bare ? 34 + more : plain ? 12 : dense && !on ? own.h / 2 + 8 : 34 + more + size.h;
          return Math.abs(m.x - p.x) < half + across && p.y > m.y - 38 - more && p.y < m.y + under;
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
    const marker = (at, element, size) => new mapkit.Annotation(at, () => element,
      {anchorOffset: new DOMPoint(0, -size / 2), size: {width: size, height: size}, calloutEnabled: false, displayPriority: 1000});
    const aim = (map, marks, at, i, moving) => {
      // Room around the places for their pins, and under them for their names.
      const low = covered().low;
      if (i < 0) map.showItems(marks, {animate: moving, padding: new mapkit.Padding(low ? 26 : 44, low ? 30 : 48, low ? 40 : 64, low ? 30 : 48), minimumSpan: new mapkit.CoordinateSpan(reach * 2, reach * 2)});
      else map.setRegionAnimated(new mapkit.CoordinateRegion(at[i], new mapkit.CoordinateSpan(reach, reach)), moving);
    };
    let film = null;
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
      let arrived = false;
      map.addEventListener('complete', () => {
        if (arrived || !apple) return;
        arrived = true;
        if (strayed && stage.classList.contains('full')) arrival = arrive; else arrive();
      });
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
      again = setTimeout(() => {
        if (printing || gone) return;
        const keep = strayed && stage.classList.contains('full');
        if (!keep && arrival) arrival();
        measure();
        gauge();
        roomy();
        drawStage();
        if (apple) {
          apple.pad();
          if (keep && live) apple.lay();
          else if (!keep) apple.go(current, true);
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
    const written = [...document.querySelectorAll('#opening, #history, #through, .place .n, .place h2, .place .stay, .place .said, .journal figcaption, .gap p, #short h2, .tile, #far, #print-row')];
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
    $('to-map').onclick = () => {
      scrollTo({top: 0, behavior: still() ? 'auto' : 'smooth'});
      if (reading >= 0) choose(reading);
      // The focus returns with the reader: to the card of the place that was being read, or to the first.
      const card = cards[reading >= 0 ? reading : 0], main = reading < 0 ? $('play') : card && (card.querySelector('.main') || card);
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
      show(partFor(on.stop, looking), $('viewer-play'));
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

    // ---- Play the trip: a short film of the journey. It opens on the trip's photograph, flies over the map from
    // place to place with the route growing under it, and shows the photographs filling the screen. It is a
    // highlight: the journal keeps everything.
    // Each selected photograph or written stay includes the flight leading to it.
    const LONGEST = 59000, wordsIn = text => text ? text.trim().split(/\s+/).length : 0;
    const dwell = text => text ? Math.min(7000, 5000 + Math.max(0, wordsIn(text) - 12) * 300) : 4000;
    // The place's words stay with its first photograph, where that has none of its own.
    const saidOf = shot => shot.photo.line || (shot.k === 0 ? trip.stops[shot.stop].line : '') || '';
    const apartKm = (a, b) => {
      const rad = Math.PI / 180, h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
      return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
    };
    // One second for a hop, rising to a second and a half at 300 km. Two stays at the same spot need no flight.
    const hop = (a, b) => { const km = apartKm(trip.stops[a], trip.stops[b]); return km < 1 ? 200 : km <= 50 ? 1000 : Math.min(1500, 1000 + (km - 50) * 2); };
    // From one place to another by way of all between them, which are flown through. -1 is the whole trip.
    const legsOf = (from, to, through) => {
      const made = [];
      if (from < 0) {
        const far = trip.stops.length > 1 ? Math.max(...trip.stops.map(s => apartKm(trip.stops[0], s))) : 0;
        made.push({from: -1, to: 0, ms: Math.min(1500, 1200 + far)});
        from = 0;
      }
      for (let i = from; i < to; i++) made.push({from: i, to: i + 1, ms: through || i + 1 < to ? Math.min(600, hop(i, i + 1)) : hop(i, i + 1)});
      const passed = made.length - (through ? 0 : 1);
      if (passed >= 3) {
        const total = made.reduce((sum, leg) => sum + leg.ms, 0);
        const minimum = Math.ceil(passed / 2) * 1240 + 350;
        if (total < minimum) for (const leg of made) leg.ms = Math.ceil(leg.ms * minimum / total);
      }
      return made;
    };
    // Prefer the sender's cover and captioned pictures within each stay.
    // Restore journal order after choosing the highlights.
    const coverShot = shots.find(shot => shot.photo === trip.cover);
    const pick = () => {
      const score = n => (trip.chosenCover && shots[n] === coverShot ? 4 : 0) + (shots[n].photo.line ? 2 : saidOf(shots[n]) ? 1 : 0);
      const ranked = (a, b) => score(b) - score(a) || a - b;
      const by = trip.stops.map((stop, i) => shots.map((shot, n) => n).filter(n => shots[n].stop === i).sort(ranked)).filter(list => list.length);
      const taken = spreadOver(by, 10).map(list => list[0]);
      const seconds = by.filter(list => list.length > 1).map(list => list[1]).sort(ranked);
      taken.push(...seconds.slice(0, Math.max(0, 7 - taken.length)));
      return taken.sort((a, b) => a - b);
    };
    const lay = (chosen, readings) => {
      const parts = [{kind: 'title', legs: [], hold: 0, arrive: 0, stay: trip.cover ? 2500 : 2000}], last = trip.stops.length - 1;
      let from = -1;
      for (const n of chosen) {
        const {stop, photo, k, of} = shots[n], same = stop === from, text = saidOf(shots[n]);
        parts.push({kind: 'photo', shot: n, stop, photo, k, of, legs: same ? [] : legsOf(from, stop), hold: from < 0 ? 400 : 0,
          arrive: same ? 0 : 900, stay: dwell(text), least: text ? 4000 : 3000});
        from = stop;
      }
      if (!chosen.length) for (const i of readings) {
        const stop = trip.stops[i];
        parts.push({kind: 'place', stop: i, legs: legsOf(from, i), hold: 0, words: Boolean(stop.line), arrive: stop.line ? 900 : 0,
          stay: stop.line ? dwell(stop.line) : 1600, least: stop.line ? 4000 : i === last ? 1150 : 600});
        from = i;
      }
      // The places after the last photograph are flown through on the way to the last screen.
      parts.push({kind: 'end', legs: chosen.length ? legsOf(from, last, true) : [], hold: 0, arrive: 0, stay: 0});
      return parts;
    };
    const flightOf = part => part.hold + part.legs.reduce((sum, leg) => sum + leg.ms, 0);
    const lengthOf_ = parts => parts.reduce((sum, part) => sum + flightOf(part) + part.arrive + part.stay, 0);
    // Keep both endpoints. If even the shortest stays do not fit, spread
    // fewer reading stops across the route and rebuild every intervening leg.
    const spreadOver = (list, n) => n >= list.length ? list :
      Array.from({length: n}, (_, i) => list[Math.round(i * (list.length - 1) / Math.max(1, n - 1))]);
    const shorten = (parts, over) => {
      if (over <= 0) return;
      const give = parts.reduce((sum, p) => sum + Math.max(0, p.stay - (p.least ?? p.stay)) + (p.arrive ? 300 : 0), 0);
      const share = Math.min(1, over / Math.max(1, give));
      for (const p of parts) {
        if (p.least) p.stay -= Math.ceil(Math.max(0, p.stay - p.least) * share);
        if (p.arrive) p.arrive -= Math.ceil(300 * share);
      }
    };
    const programme = (() => {
      const selected = pick(), stops = trip.stops.map((_, i) => i);
      let count = selected.length || stops.length;
      for (;;) {
        const parts = lay(spreadOver(selected, count), spreadOver(stops, count));
        const typical = selected.length && stops.length <= 6;
        shorten(parts, lengthOf_(parts) - (typical ? 45000 : LONGEST));
        // At most 60 stops, with only the first and last held, always fit.
        if (lengthOf_(parts) <= LONGEST) return parts;
        count--;
      }
    })();
    // Asked not to move, the film cuts from place to place: it is shorter by its flights.
    const filmLength = () => lengthOf_(programme) - (still() ? programme.reduce((sum, part) => sum + flightOf(part), 0) : 0);
    // Manual entry uses the complete journal. An extra stop or picture belongs only
    // to this showing. The next flight sets off from the place actually reached.
    let slides = programme;
    const partFor = (i, n = shots.findIndex(shot => shot.stop === i)) => {
      const index = programme.findIndex(part => part.kind === 'end' ||
        part.stop > i || (part.stop === i && (n < 0 || part.shot >= n)));
      const next = programme[index];
      if (next.stop === i && (n < 0 || next.shot === n)) {
        slides = programme;
      } else {
        const stop = trip.stops[i], previous = programme[index - 1].stop ?? -1;
        const extra = n < 0
          ? {kind: 'place', stop: i, words: Boolean(stop.line), arrive: stop.line ? 900 : 0, stay: stop.line ? dwell(stop.line) : 1600}
          : {kind: 'photo', shot: n, stop: i, photo: shots[n].photo, k: shots[n].k, of: shots[n].of,
            arrive: previous === i ? 0 : 900, stay: dwell(saidOf(shots[n]))};
        extra.hold = 0;
        extra.least = n < 0 ? (stop.line ? 4000 : 600) : saidOf(shots[n]) ? 4000 : 3000;
        extra.legs = legsOf(previous, i);
        const after = {...next, hold: 0, legs: legsOf(i, next.stop ?? trip.stops.length - 1, next.kind === 'end')};
        if (next.stop === i) after.arrive = 0;
        const tail = [extra, after, ...programme.slice(index + 1).map(part => ({...part}))];
        // Entry goes straight to this arrival, without its incoming flight.
        // Keep the same ceiling even when the first picture was an extra.
        const duration = () => lengthOf_(tail) - flightOf(extra);
        shorten(tail, duration() - LONGEST);
        if (duration() > LONGEST) {
          const reading = tail.reduce((total, part) => total + part.stay, 0);
          const fraction = (duration() - LONGEST) / reading;
          for (const part of tail) part.stay -= Math.ceil(part.stay * fraction);
        }
        slides = [...programme.slice(0, index), ...tail];
      }
      makeBars();
      return index;
    };
    const resetProgramme = () => { slides = programme; makeBars(); };

    // ---- The button that plays it says how long it is.
    const highlights = programme.filter(part => part.kind === 'photo').length < shots.length ||
      new Set(programme.filter(part => part.stop !== undefined).map(part => part.stop)).size < trip.stops.length;
    const sayPlay = () => {
      const seconds = Math.round(filmLength() / 1000);
      $('play-long').textContent = (highlights ? ' highlights' : '') + ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      $('play').setAttribute('aria-label', (highlights ? 'Play highlights, ' : 'Play the trip, ') + (seconds >= 60 ? '1 minute' + (seconds > 60 ? ' ' + (seconds - 60) + ' seconds' : '') : seconds + ' seconds'));
    };
    const prepare = photo => {
      if (!photo) return;
      request(photo, true);
      request(photo);
    };
    if (trip.stops.length) {
      sayPlay();
      $('play').onclick = () => { resetProgramme(); show(0, $('play')); };
      $('play').addEventListener('pointerdown', () => prepare(trip.cover));
      if (!document.hidden) prepare(trip.cover);
    }

    // `at` is the part asked for, at once; `onScreen` the one that is shown. `aloft`: it is on its way there, over the
    // map. Whatever acts on what the reader sees goes by the second.
    let at = 0, onScreen = -1, aloft = false, playing = false, paused = false, armed = false, timer = null, started = 0, left = 0, turn = 0, opener = null, hinted = false;
    let touching = false, taken = false, lostFilm = false, waiting = null, mayInset = false;
    // An arrival already has its own clock, even if only the map is ready.
    let pending = null, noteKept = false, span = 2;
    // The current spoken description can change when a photograph arrives.
    let saidOn = '', telling = () => '';
    const say = text => { if ($('story-status').textContent !== text) $('story-status').textContent = text; };
    // A finger lifted on a button or a link of the screen: the press the browser reports for it is still to come.
    let due = null;
    const held = () => hands.size > 0 || taken;
    const kindOn = () => aloft ? 'fly' : (slides[onScreen] || slides[at]).kind;
    const small = plain ? tracker($('story-inset-map'), 13, {lone: true}) : null;
    const bar = () => Math.max(0, story.querySelector('.story-top').getBoundingClientRect().bottom - story.getBoundingClientRect().top);
    // What stands at the top, measured: the bar, and "Photo unavailable" under it.
    const upper = () => $('story-missing').hidden ? bar() : Math.max(bar(), $('story-missing').getBoundingClientRect().bottom - story.getBoundingClientRect().top);
    // The wait stands beside the list of places or under "Photo unavailable". Gives where the last of them ends.
    const notices = listed => {
      const from = story.getBoundingClientRect().top, wait = $('story-loading');
      let low = upper();
      wait.classList.toggle('stacked', listed || !$('story-missing').hidden);
      if (!wait.hidden && wait.classList.contains('stacked')) {
        wait.style.setProperty('--told', Math.round(low + 8) + 'px');
        low = wait.getBoundingClientRect().bottom - from;
      }
      return low;
    };
    // The player's maps are pictures: nothing in them is to be reached.
    $('story-map').inert = true;
    $('story-map').setAttribute('aria-hidden', 'true');

    // ---- The camera. Both maps are flat pictures of the world: a place is a point on them, and what is seen is a
    // point (`x`, `y`), which stands in the middle of the screen a little above its centre, and a width (`w`).
    // The film moves it itself, frame by frame, and the end of the line goes with it.
    const HIGH = 0.46;
    const screenOf = () => ({wide: story.clientWidth || innerWidth || 1, tall: story.clientHeight || innerHeight || 1});
    const planeOf = (pts, least, nearest) => {
      const {wide, tall} = screenOf(), ratio = wide / tall;
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const whole_ = {x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max((x1 - x0) / 0.66, (y1 - y0) / 0.56 * ratio, least)};
      const near_ = Math.min(whole_.w * 0.72, nearest(whole_.w));
      return {pts, whole: whole_, near: near_, fit(a, b, km) {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        if (km >= 1 && km <= 50) return Math.max(Math.hypot(dx, dy) * 390 / 102, Math.abs(dy) * ratio / 0.58);
        return Math.max(near_, Math.abs(dx) / 0.7, Math.abs(dy) / 0.58 * ratio);
      }};
    };
    const flat = s => [(s.lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + Math.min(85, Math.max(-85, s.lat)) * Math.PI / 360)) / Math.PI) / 2];
    let planes = {};
    const plane = () => {
      const kind = onApple ? 'apple' : 'drawn';
      if (planes[kind]) return planes[kind];
      const satellite = () => planeOf(trip.stops.map(flat), 0.6 / 360, w => Math.max(0.16 / 360, Math.min(2 / 360, w * 0.3)));
      if (onApple) planes.apple = satellite();
      else if (!trip.cover && apple && !wraps) {
        // Match the route's north/south and east/west extents across the
        // two projections while the opening changes underneath the pins.
        const other = planes.apple || (planes.apple = satellite());
        const range = ys => Math.max(...ys) - Math.min(...ys);
        const ys = points.map(p => p[1]), middle = (Math.max(...ys) + Math.min(...ys)) / 2;
        const scale = range(ys) ? range(other.pts.map(p => p[1])) * atlas.width / range(ys) || 1 : 1;
        const aligned = points.map(([x, y]) => [x, middle + (y - middle) * scale]);
        planes.drawn = planeOf(aligned, atlas.width * 0.6 / 360, w => Math.max(9, Math.min(60, w * 0.5)));
        planes.drawn.vertical = y => middle + (y - middle) / scale;
      } else planes.drawn = planeOf(points, 14, w => Math.max(9, Math.min(60, w * 0.5)));
      return planes[kind];
    };
    // A soft start, an even middle, a soft end: how much of the way is done after `t` of `T`.
    const eased = (t, T) => {
      const r = Math.min(T / 2, 500), up = t => { const x = t / r; return r * (x * x * x - x * x * x * x / 2); };
      if (t <= 0) return 0;
      if (t >= T) return 1;
      return (t < r ? up(t) : t > T - r ? T - r - up(T - t) : r / 2 + t - r) / (T - r);
    };
    const gentle = x => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
    const REST = 0.93;
    // A flight: gives where the camera is and how far the line has come at every moment of it.
    const flightPlan = (map, legs, through = false) => {
      const enter = legs[0].from < 0 ? legs[0] : null, rest = enter ? legs.slice(1) : legs, {pts, near: near_, whole: all} = map;
      const lead = enter ? enter.ms : 0, long = rest.reduce((sum, leg) => sum + leg.ms, 0), T = lead + long;
      const wide = rest.map(leg => map.fit(pts[leg.from], pts[leg.to], apartKm(trip.stops[leg.from], trip.stops[leg.to])));
      const passing = legs.slice(0, through ? legs.length : -1).map(leg => trip.stops[leg.to].name);
      const groups = [];
      if (passing.length >= 3) {
        for (let i = 0; i < passing.length; i += 2) groups.push(passing.slice(i, i + 2).join(' · '));
      }
      // How high it flies: back just enough for the two places in the middle of each leg, and in again at the end.
      const knots = enter ? [[0, all.w], [lead, rest.length ? wide[0] : near_]] : [[0, near_ * REST]];
      let b = lead;
      rest.forEach((leg, i) => {
        const first = i === 0 && !enter, last = i === rest.length - 1, w = wide[i];
        if (first && last) knots.push([b + leg.ms * 0.4, w], [b + leg.ms * 0.6, w]);
        else if (first) knots.push([b + Math.min(leg.ms, 520), w]);
        else if (last) knots.push([b + leg.ms - Math.min(leg.ms, 520), w]);
        else knots.push([b + leg.ms / 2, w]);
        b += leg.ms;
      });
      if (rest.length) knots.push([T, near_]);
      const height = t => {
        let k = 0;
        while (k + 2 < knots.length && t > knots[k + 1][0]) k++;
        const [t0, w0] = knots[k], [t1, w1] = knots[k + 1], part = t1 > t0 ? gentle((t - t0) / (t1 - t0)) : 1;
        return Math.exp(Math.log(w0) + (Math.log(w1) - Math.log(w0)) * part);
      };
      // The line sets out a moment before the camera has quite come down to the first place.
      const over = enter && rest.length ? Math.min(250, lead / 3) : 0, run_ = long + over;
      const headAt = s => {
        let k = 0, done = Math.max(0, Math.min(long, s));
        while (k + 1 < rest.length && done > rest[k].ms) done -= rest[k++].ms;
        if (!rest.length) return {p: pts[legs[legs.length - 1].to], reached: legs[legs.length - 1].to, share: 0};
        const leg = rest[k], share = Math.min(1, done / leg.ms), a = pts[leg.from], z = pts[leg.to];
        return {p: [a[0] + (z[0] - a[0]) * share, a[1] + (z[1] - a[1]) * share], reached: share >= 1 ? leg.to : leg.from, share: share >= 1 ? 0 : share};
      };
      return {T, at(t) {
        const w = height(Math.max(0, Math.min(T, t))), s = rest.length ? eased(t - lead + over, run_) * long : 0, head = headAt(s);
        let [x, y] = head.p;
        // Where the way turns, the camera turns softly.
        if (rest.length > 1) {
          const reach_ = Math.min(170, s, long - s);
          x = y = 0;
          for (let k = -2; k <= 2; k++) { const p = headAt(s + k * reach_ / 2).p; x += p[0] / 5; y += p[1] / 5; }
        }
        let ahead = 0;
        if (enter && t < lead) {
          const w1 = knots[1][1], first = pts[0], part = Math.abs(all.w - w1) > w1 * 0.02 ? Math.max(0, Math.min(1, (w - w1) / (all.w - w1))) : 1 - gentle(t / lead);
          x += (all.x - first[0]) * part; y += (all.y - first[1]) * part;
          ahead = 1 - gentle(t / lead * 1.5);
        }
        return {x, y, w, reached: head.reached, share: head.share, ahead, named: enter && t < lead * 0.7 ? -1 : head.reached,
          departure: legs[0].from, names: groups.length ? groups[Math.min(groups.length - 1, Math.floor(Math.max(0, t - FADE) / (T - FADE) * groups.length))] : '',
          by: groups.length ? -1 : rest.length && head.reached !== rest[0].from && (head.share ? head.share < 0.75 : through) || enter && rest.length && t >= lead * 0.7 && head.reached === 0 && head.share < 0.75 ? head.reached : -1};
      }};
    };

    // ---- What the camera looks at: the drawing, made of the lands around the trip, or Apple's map; and over
    // either, on the page itself, the route travelled and its places.
    let onApple = false, sheet = null, board = null;
    const buildSheet = () => {
      if (sheet || !atlas || !points.length) return;
      const own = onApple; onApple = false;
      const all = plane().whole, {wide, tall} = screenOf(), w = all.w * 2.4, h = Math.max(all.w * 2.4 * tall / wide, w);
      onApple = own;
      sheet = base($('story-drawn'), {left: all.x - w / 2, top: all.y - h / 2, width: w, height: h}, '', true, false);
      // Only the lands that can come into view are kept, so that every frame is drawn quickly.
      for (const land of [...sheet.querySelectorAll('.land')]) {
        const box = land.getBBox(), shift = land.parentNode === sheet ? 0 : Number(/-?[0-9.]+/.exec(land.parentNode.getAttribute('transform') || '0')[0]);
        if (box.x + shift > all.x + w || box.x + box.width + shift < all.x - w || box.y > all.y + h || box.y + box.height < all.y - h) land.remove();
      }
    };
    const buildBoard = () => {
      if (board) return;
      const svg = $('story-route'), marks = $('story-marks');
      svg.replaceChildren();
      marks.replaceChildren();
      const line_ = kind => node('polyline', {class: kind, points: ''}, svg);
      board = {passing: marks.appendChild(make('span', 'passing')), context: marks.appendChild(make('span', 'departure')),
        ahead: line_('route faint'), casing: line_('route case'), done: line_('route'), head: node('circle', {class: 'head', r: 7, cx: -99, cy: -99}, svg),
        dots: trip.stops.map((stop, i) => {
          const dot = make('span', 'dot'), days = stop.length ? ' · ' + stop.length + (stop.length === 1 ? ' day' : ' days') : '';
          const name = make('span', 'name', stop.name);
          if (days) name.appendChild(make('i', '', days));
          if (stop.first) name.appendChild(make('span', 'first-time', 'First time here'));
          dot.append(make('b', '', String(i + 1)), name);
          marks.appendChild(dot);
          return {dot, name, kind: ''};
        })};
    };
    // How the maps stand at one moment. `named`: the place whose name is said over the map, large when the film has
    // arrived there (`here`), small while it flies through.
    let seen_ = null;
    // Measure the arrival against the controls, the actual number and the
    // other visible pins. For extreme type sizes the existing scrollable
    // caption can carry the name instead of clipping it inside the map.
    const fitArrival = () => {
      if (!seen_?.here || !seen_.spots || kindOn() === 'end') return;
      const {view, spots} = seen_, i = view.reached, {dot, name} = board.dots[i];
      const [x, y] = spots[i], rect = story.getBoundingClientRect(), controls = story.querySelector('.story-top').getBoundingClientRect();
      const left = Math.max(12, controls.left - rect.left), right = Math.min(rect.width - 12, controls.right - rect.left);
      const top = controls.bottom - rect.top + 12;
      const bottom = ($('story-hint').hidden ? rect.height : $('story-hint').getBoundingClientRect().top - rect.top) - 12;
      const gap = dot.firstChild.offsetHeight / 2 + 12;
      const obstacles = board.dots.flatMap((other, k) => {
        if (k === i || other.kind === 'off') return [];
        return [{x: spots[k][0], y: spots[k][1], w: other.dot.firstChild.offsetWidth / 2 + 6, h: other.dot.firstChild.offsetHeight / 2 + 6}];
      });
      story.classList.remove('arrival-words');
      name.style.visibility = '';
      name.style.maxWidth = Math.floor(right - left) + 'px';
      for (const size of ['', '1.5rem']) {
        name.style.fontSize = size;
        const w = name.offsetWidth, h = name.offsetHeight;
        const mid = Math.max(left + w / 2, Math.min(right - w / 2, x));
        for (const start of [y + gap, y - gap - h]) {
          if (start < top || start + h > bottom || w > right - left) continue;
          if (obstacles.some(p => Math.abs(p.x - mid) < w / 2 + p.w && Math.abs(p.y - start - h / 2) < h / 2 + p.h)) continue;
          name.style.left = (13 + mid - x) + 'px';
          name.style.top = (13 + start - y) + 'px';
          if (aloft || kindOn() === 'place') $('story-caption').hidden = true;
          return;
        }
      }
      name.style.visibility = 'hidden';
      story.classList.add('arrival-words');
      if (aloft) {
        const stop = trip.stops[i];
        $('story-place').textContent = stop.name;
        $('story-stay').textContent = tripLink.stay(trip, stop);
        $('story-visit').textContent = stop.first ? 'First time here' : '';
        $('story-visit').hidden = !stop.first;
        for (const id of ['story-n', 'story-location', 'story-said', 'story-note', 'story-noted']) $(id).hidden = true;
      }
      $('story-caption').hidden = false;
      fit();
    };
    const put = (view, {here = false, whole: all = false} = {}) => {
      const prior = seen_;
      seen_ = {view, here, all};
      if (!board) return;
      const {wide, tall} = screenOf(), high = view.w * tall / wide, left_ = view.x - view.w / 2, top_ = view.y - high * HIGH;
      let spots;
      if (onApple && film) {
        film.look(left_, top_, view.w, high);
        spots = film.spots();
      } else {
        if (sheet) {
          const vertical = plane().vertical;
          const top = vertical ? vertical(top_) : top_, height = vertical ? vertical(top_ + high) - top : high;
          sheet.setAttribute('preserveAspectRatio', 'none');
          sheet.setAttribute('viewBox', [left_, top, view.w, height].join(' '));
        }
        spots = plane().pts.map(p => [(p[0] - left_) / view.w * wide, (p[1] - top_) / high * tall]);
      }
      const passed = view.names || '';
      if (board.passing.textContent !== passed) board.passing.textContent = passed;
      // The drawing has no built-in place names. Keep the departure and
      // country separate from the changing names under the controls.
      let context = '';
      if (!onApple && view.departure !== undefined) {
        const land = trip.countries.length === 1 ? trip.countries[0] : lands.find(country =>
          country.tries.some(([x, y]) => x > left_ && x < left_ + view.w && y > top_ && y < top_ + high));
        context = [land?.name, trip.stops[view.departure]?.name].filter(Boolean).join(' · ');
      }
      if (board.context.textContent !== context) board.context.textContent = context;
      // Where the film is, for whoever measures it: places reached and the share of the way to the next, and the width seen.
      $('story-route').dataset.at = ((all ? -1 : view.reached) + (view.share || 0)).toFixed(4) + ' ' + view.w.toPrecision(5);
      const text = list => list.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      const ahead = all ? 1 : view.ahead || 0, reached = all ? -1 : view.reached;
      board.ahead.setAttribute('points', ahead > 0.01 && spots.length > 1 ? text(spots) : '');
      board.ahead.style.opacity = ahead * 0.9;
      let head = null;
      const road = reached < 0 ? [] : spots.slice(0, reached + 1);
      if (reached >= 0 && view.share > 0 && reached + 1 < spots.length) {
        const a = spots[reached], b = spots[reached + 1];
        head = [a[0] + (b[0] - a[0]) * view.share, a[1] + (b[1] - a[1]) * view.share];
        road.push(head);
      }
      const drawn_ = road.length > 1 ? text(road) : '';
      board.casing.setAttribute('points', drawn_);
      board.done.setAttribute('points', drawn_);
      board.head.setAttribute('cx', head ? head[0].toFixed(1) : -99);
      board.head.setAttribute('cy', head ? head[1].toFixed(1) : -99);
      const crowded = trip.stops.length > 10, now = all ? -1 : view.named === undefined ? reached : view.named;
      board.dots.forEach((one, i) => {
        const [x, y] = spots[i], out = x < -60 || y < -60 || x > wide + 60 || y > tall + 60;
        const kind = out ? 'off' : i === now ? (here ? 'now here' : i === view.by ? 'passed by' : 'passed')
          : i <= reached && now >= 0 ? 'passed' : ahead > 0.02 ? (crowded ? 'mini' : 'plain') : 'off';
        if (kind !== one.kind) {
          if (one.kind === 'now here') one.name.removeAttribute('style');
          one.kind = kind;
          one.dot.className = 'dot ' + kind;
        }
        if (kind !== 'off') one.dot.style.transform = 'translate(' + (x - 13).toFixed(1) + 'px,' + (y - 13).toFixed(1) + 'px)';
        one.dot.style.opacity = kind === 'mini' || kind === 'plain' ? ahead : '';
      });
      if (here) {
        seen_.spots = spots;
        // During the slight arrival zoom the label stays anchored to its
        // pin. Only remeasure when a marker has moved enough to matter.
        const last = prior?.layout;
        if (journey && prior?.here && prior.view.reached === view.reached && last &&
            spots.every(([x, y], i) => board.dots[i].kind === 'off' || Math.hypot(x - last[i][0], y - last[i][1]) < 4)) {
          seen_.layout = last;
        } else {
          seen_.layout = spots;
          fitArrival();
        }
      }
    };
    const SPARE = 0.25, PULL = 550;
    const startFilm = () => {
      const where = trip.stops.map(s => new mapkit.Coordinate(s.lat, s.lon));
      const map = new mapkit.Map($('story-apple'), calm());
      let ready = false, ended = false;
      // Apple's own mark stays in the corner of the screen.
      const pad = () => {
        const {wide, tall} = screenOf();
        map.padding = new mapkit.Padding(tall * SPARE, wide * SPARE, tall * SPARE, wide * SPARE);
      };
      pad();
      const made_ = {
        pad, drawn: () => ready,
        // The map is a quarter larger than the screen on every side, so that what comes into view was
        // fetched before; its padding keeps this view to the screen itself.
        look(x, y, w, h) { map.visibleMapRect = new mapkit.MapRect(x, y, w, h); },
        spots() {
          const box = story.getBoundingClientRect();
          return where.map(spot => { const p = map.convertCoordinateToPointOnPage(spot); return [p.x - scrollX - box.left, p.y - scrollY - box.top]; });
        },
        end() {
          if (ended) return;
          ended = true;
          clearTimeout(late);
          $('story-map').classList.remove('live');
          try { map.destroy(); } catch { /* already gone */ }
          $('story-apple').replaceChildren();
        }
      };
      // This map shows itself once it has drawn. If it never does, the drawing is the map.
      const late = setTimeout(() => { if (!ready && film === made_) { film = null; lostFilm = true; onApple = false; made_.end(); ground(); } }, 9000);
      map.addEventListener('complete', () => {
        if (ready || ended) return;
        ready = true;
        clearTimeout(late);
        if (film === made_) landApple();
      });
      return made_;
    };
    // Change behind an opaque photograph. With no pictures, the only
    // handover is on the stationary, whole-route opening.
    const landApple = () => {
      if (story.hidden || onApple || !film || !film.drawn() || kindOn() === 'end' || (onScreen >= 0 && !slides[onScreen])) return;
      if (sheet) {
        if (journey || paused || touching || fade || onScreen < 0) return;
        if (trip.cover ? $('story-photo').hidden :
          kindOn() !== 'title' || (timer && left - (performance.now() - started) < 400)) return;
      }
      onApple = true;
      if (mapOnScreen()) ground();
      else if (seen_) settleMap();
      $('story-map').classList.add('live');
      rehearse();
    };
    const charts = () => Boolean((atlas && points.length) || (onApple && film && film.drawn()));
    const readyMaps = () => {
      buildBoard();
      buildSheet();
      if (!film && apple && !lostFilm) {
        try {
          film = startFilm();
          film.look(...appleWhole());
        } catch {
          if (film) film.end();
          film = null;
          lostFilm = true;
        }
      }
      landApple();
    };
    const appleWhole = () => {
      const own = onApple; onApple = true;
      const all = plane().whole, {wide, tall} = screenOf(), high = all.w * tall / wide;
      onApple = own;
      return [all.x - all.w / 2, all.y - high * HIGH, all.w, high];
    };
    const mapOnScreen = () => onScreen >= 0 && kindOn() !== 'end' && $('story-photo').hidden;
    // The map at rest: at a place (with its name or without), or on the whole trip.
    let rested = {stop: -1, here: false};
    const settleMap = (stop = rested.stop, here = rested.here) => {
      rested = {stop, here};
      if (!trip.stops.length) return;
      const map = charts() ? plane() : null;
      if (!map) return;
      if (stop < 0) put({...map.whole, reached: -1, share: 0, ahead: 1}, {whole: true});
      else put({x: map.pts[stop][0], y: map.pts[stop][1], w: map.near * REST, reached: stop, share: 0}, {here});
    };
    // While a photograph covers the screen the map behind it flies the next flight once, slowly, so that every
    // part of it has been fetched when the viewer sees it.
    let practice = null;
    const rest_ = () => { clearTimeout(practice); practice = null; };
    const rehearse = () => {
      rest_();
      if (!onApple || !film || !playing || paused || touching || still() || story.hidden || journey || mapOnScreen() || kindOn() === 'end') return;
      const next = slides[onScreen + 1];
      if (!next || !next.legs.length) return;
      const plan_ = flightPlan(plane(), next.legs), mine = turn, stops = [0.08, 0.16, 0.24, 0.32, 0.4, 0.5, 0.6, 0.68, 0.76, 0.84, 0.92, 1];
      let k = 0;
      const go = () => {
        if (mine !== turn || journey || !film) return;
        if (k < stops.length) { const view = plan_.at(plan_.T * stops[k++]); put({...view, w: view.w * 1.18}); practice = setTimeout(go, 165); } else { practice = null; settleMap(); }
      };
      practice = setTimeout(go, 420);
    };

    // ---- One flight at a time, with its own clock: it stands still while the film does.
    let journey = null;
    const endJourney = () => { if (journey) cancelAnimationFrame(journey.frame); journey = null; };
    const step_ = now => {
      const j = journey;
      if (!j) return;
      j.t += Math.max(0, now - j.last);
      j.last = Math.max(j.last, now);
      showJourney(j);
      if (j.t >= j.whole) { endJourney(); j.landed(j.last - (j.t - j.whole)); return; }
      j.frame = requestAnimationFrame(step_);
    };
    const showJourney = j => {
      if (j.pull) { travelled(gentle(j.t / j.whole)); return; }
      if (still() && !j.legs.length) {
        if (charts() && j.map !== plane()) { j.map = plane(); settleMap(j.stop, j.here); }
        return;
      }
      if (!j.legs.length || !charts()) { if (charts()) glideIn(j, j.t); return; }
      if (j.map !== plane()) { j.map = plane(); j.plan = flightPlan(j.map, j.legs, j.through); }
      const t = j.t - j.hold;
      if (t < 0) put({...j.map.whole, reached: -1, share: 0, ahead: 1}, {whole: true});
      else if (t < j.plan.T) put(j.plan.at(t));
      else glideIn(j, t - j.plan.T);
    };
    // At the place the camera goes on coming closer, very slowly.
    const glideIn = (j, t) => {
      const map = plane(), p = map.pts[j.stop];
      put({x: p[0], y: p[1], w: map.near * (1 - (1 - REST) * (j.arrive ? gentle(t / j.arrive) : 1)), reached: j.stop, share: 0}, {here: j.here});
    };
    // Borrow the last 550 ms from the final stay, including a written one.
    const pullsBack = () => !trip.cover && !still();
    const stayTime = part => part.kind === 'place' && part.stop === trip.stops.length - 1 && pullsBack() ? part.stay - PULL : part.stay;
    const depart = (part, start, landed, since) => {
      rest_();
      landApple();
      const goal = part.stop === undefined ? trip.stops.length - 1 : part.stop, through = part.kind === 'end';
      const legs = still() ? [] : start === undefined ? part.legs : legsOf(start, goal, through);
      const hold = legs.length && legs[0].from < 0 ? part.hold : 0, flown = legs.reduce((sum, leg) => sum + leg.ms, 0);
      // Without a map the sequence gets the same time as the flight.
      const pull = through && pullsBack();
      const arrive = pull ? PULL : part.kind === 'place' && !part.words ? stayTime(part) : through ? 0 : part.arrive || (start === undefined ? 0 : 900);
      journey = {pull, legs, hold, arrive, whole: hold + flown + arrive, t: 0, last: since, landed, stop: goal, here: !through, through, map: null, plan: null, frame: 0};
      showJourney(journey);
      if (!paused && !touching) journey.frame = requestAnimationFrame(step_);
      return hold + flown + arrive;
    };

    // ---- The photographs. The complete frame and its background fade together.
    let moving_ = null, barRun = null, fade = null, captionFade = null;
    const stopCaptionFade = () => {
      if (!captionFade) return;
      captionFade.onfinish = null;
      captionFade.cancel();
      captionFade = null;
    };
    const FADE = 350;
    const shape = (image, photo, fixed, ms, begun = 0) => {
      if (moving_) { moving_.cancel(); moving_ = null; }
      const {wide, tall} = screenOf(), ratio = photo.w / photo.h;
      const w = Math.max(wide, tall * ratio), h = Math.max(tall, wide / ratio);
      const frame = image.parentNode, entire = wide / w < 0.4 || tall / h < 0.4;
      frame.querySelector('canvas')?.remove();
      const scale = entire ? Math.min(wide / w, tall / h) : 1;
      const dx = w * scale - wide, dy = h * scale - tall;
      if (entire) {
        // A dim copy from the decoded pixels. No second image request.
        const back = make('canvas');
        back.width = Math.round(wide / 2);
        back.height = Math.round(tall / 2);
        back.setAttribute('aria-hidden', 'true');
        back.getContext('2d')?.drawImage(image, (wide - w) / 4, (tall - h) / 4, w / 2, h / 2);
        frame.prepend(back);
      }
      image.style.width = w * scale + 'px';
      image.style.height = h * scale + 'px';
      const translate = (x, y) => 'translate(' + (x - dx / 2) + 'px,' + (y - dy / 2) + 'px)';
      const centre = translate(0, 0);
      image.style.transform = centre;
      if (entire || fixed || still()) return;
      let frames;
      if (ms > 1000 && (dx > wide * 0.25 || dy > tall * 0.25)) {
        // Centre to one side, then across: 3 offsets travelled in total.
        const side = onScreen % 2 ? 1 : -1, hold = 500 / ms;
        const x = side * Math.min(dx / 2, wide / 6), y = side * Math.min(dy / 2, tall / 6);
        const end = translate(x, y);
        frames = [{transform: centre, offset: 0}, {transform: centre, offset: hold, easing: 'ease-in-out'},
          {transform: translate(-x, -y), offset: hold + (1 - 2 * hold) / 3, easing: 'ease-in-out'},
          {transform: end, offset: 1 - hold}, {transform: end, offset: 1}];
      } else frames = [{transform: centre + ' scale(1)'}, {transform: centre + ' scale(1.08)'}];
      moving_ = image.animate(frames, {duration: ms, fill: 'both'});
      moving_.currentTime = begun;
      if (!playing || paused || touching) moving_.pause();
    };
    const finishFade = () => {
      if (fade) { fade.onfinish = null; fade.cancel(); fade = null; }
      $('story-photos').querySelector('.leaving')?.remove();
    };
    const swap = (image, animate) => {
      finishFade();
      const old = $('story-photo'), previous = old.hidden ? old : old.parentNode;
      if (moving_) {
        old.style.transform = getComputedStyle(old).transform;
        moving_.cancel();
        moving_ = null;
      }
      if (old === image) return;
      old.removeAttribute('id');
      previous.setAttribute('aria-hidden', 'true');
      previous.classList.add('leaving');
      image.id = 'story-photo';
      const layer = image.hidden ? image : make('div', 'picture');
      if (!image.hidden) layer.appendChild(image);
      $('story-photos').appendChild(layer);
      if (!animate || still() || paused || kindOn() === 'end') { previous.remove(); return; }
      fade = image.hidden ? previous.animate([{opacity: 1}, {opacity: 0}], {duration: FADE, fill: 'both'})
        : layer.animate([{opacity: 0}, {opacity: 1}], {duration: FADE, easing: 'ease-out'});
      fade.onfinish = () => { finishFade(); landApple(); };
    };
    const mount = (image, photo, kind, ms, begun) => {
      image.draggable = false;
      image.hidden = false;
      image.className = kind;
      swap(image, !$('story-photo').hidden || onScreen > 0);
      shape(image, photo, !playing || kindOn() === 'end', ms, begun);
      image.shown_ = {photo, ms};
    };
    const unmount = () => {
      if ($('story-photo').hidden) { finishFade(); return; }
      const empty = make('img');
      empty.hidden = true;
      empty.alt = '';
      swap(empty, true);
    };

    // One mark for each photograph, or for each place of a trip without any. A flight belongs to what follows it.
    let bars = [];
    const makeBars = () => {
      if (barRun) { barRun.cancel(); barRun = null; }
      $('story-bars').replaceChildren();
      bars = slides.map(part => part.kind === 'photo' || part.kind === 'place' ? $('story-bars').appendChild(make('span')) : null);
      for (const bar of bars) if (bar) bar.appendChild(make('i'));
    };
    const showBars = () => { if (barRun && !bars[onScreen]) { barRun.cancel(); barRun = null; } bars.forEach((bar, i) => { if (bar) bar.className = i < onScreen || (!playing && i === onScreen) ? 'done' : ''; }); };
    const runBar = (total, begun = 0) => {
      if (barRun) barRun.cancel();
      barRun = null;
      const bar = bars[onScreen];
      if (!bar || !playing) return;
      bar.className = 'run';
      barRun = bar.firstChild.animate([{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {duration: Math.max(1, total), fill: 'both'});
      barRun.currentTime = begun;
      if (paused || touching) barRun.pause();
    };
    // ---- The last screen.
    $('story-end-title').textContent = words.title;
    $('story-end-line').textContent = [words.when, words.line].filter(Boolean).join(' · ');
    $('story-all').textContent = trip.photos ? (trip.photos === 1 ? 'See the photo' : 'See all ' + trip.photos + (trip.trimmed ? ' shared photos' : ' photos')) : 'See the whole trip';
    $('story-all').onclick = () => {
      opener = null;
      const first = shots.length ? places[shots[0].stop]
        : ['opening', 'history', 'through'].map($).find(item => !item.hidden) || $('journey').firstElementChild;
      readJournal(first);
    };
    $('story-title').textContent = words.title;
    const noteName = trip.name ? trip.name + '’s note' : 'The note';
    // Carry the scheduled boundary into the next part. Layout and the
    // last fraction of a frame must not accumulate once per stop.
    const run = (since = performance.now()) => {
      clearTimeout(timer);
      started = since;
      const deadline = since + left;
      timer = setTimeout(() => move(1, deadline), Math.max(0, deadline - performance.now()));
      story.classList.remove('held');
    };
    // The clock stops, and with it everything that moves: a flight stands where it is.
    const freeze = () => {
      rest_();
      if (timer) { clearTimeout(timer); timer = null; left = Math.max(0, left - (performance.now() - started)); }
      if (journey) cancelAnimationFrame(journey.frame);
      if (moving_) moving_.pause();
      if (fade) fade.pause();
      if (captionFade) captionFade.pause();
      if (barRun) barRun.pause();
      story.classList.add('held');
    };
    const goOn = () => {
      if (moving_ && moving_.playState === 'paused') moving_.play();
      if (fade && fade.playState === 'paused') fade.play();
      if (captionFade && captionFade.playState === 'paused') captionFade.play();
      if (barRun && barRun.playState === 'paused' && (journey || armed)) barRun.play();
      if (journey) {
        cancelAnimationFrame(journey.frame);
        journey.last = performance.now();
        journey.frame = requestAnimationFrame(step_);
      }
      story.classList.remove('held');
      landApple();
    };
    const thaw = () => {
      if (touching || due) return;
      if (waiting && !noteKept && (!paused || pending?.manual)) {
        const accept = waiting;
        waiting = null;
        accept();
      }
      if (paused) return;
      if (!playing || (kindOn() === 'end' && !aloft)) return;
      goOn();
      // Only a clock that was stopped starts again: one that is running keeps the time it has left.
      if (armed && !timer) run();
    };
    const pause = hold => {
      if (!playing || (kindOn() === 'end' && !aloft)) return;
      paused = hold;
      if (!hold) noteKept = false;
      $('story-pause').textContent = hold ? 'Resume' : 'Pause';
      dismissHint();
      if (hold) freeze(); else thaw();
    };
    // With neither map, a place arrives in the trip's own order: the place before it, the place itself with its
    // number, the place after it. The first screen names where the trip begins.
    // `most` is how many names stand around the one that matters: both its neighbours, the next one only, or
    // none. Before the first place it is how many of the first names are said after the first.
    // `listed_`: the names the first screen shows, and how many it says are more.
    let listed_ = null;
    const sequence = (reached, most = 2) => {
      const list = $('story-sequence');
      list.hidden = reached === null;
      listed_ = null;
      if (reached === null) return;
      list.classList.toggle('opening', reached < 0);
      const all = trip.stops.length, whole = all > 4 ? 3 : all, first = most > 1 ? whole : Math.min(whole, most + 1);
      // Where not even the one name has room, its number stands alone: the words under it say the name whole.
      if (most < 0) { list.replaceChildren(make('li', 'now', reached < 0 ? all + (all === 1 ? ' stop' : ' stops') : (reached + 1) + ' of ' + all)); return; }
      listed_ = reached < 0 ? {names: trip.stops.slice(0, first).map(stop => stop.name), more: all - first} : null;
      const from = reached < 0 ? 0 : Math.max(0, reached - (most > 1 ? 1 : 0)), to = reached < 0 ? first : Math.min(all, reached + (most > 0 ? 2 : 1));
      list.replaceChildren(...trip.stops.slice(from, to).map((stop, k) =>
        make('li', from + k === reached ? 'now' : '', from + k === reached ? (reached + 1) + ' · ' + stop.name : stop.name)));
      if (reached < 0 && all > first) list.appendChild(make('li', 'more', 'and ' + (all - first) + ' more'));
    };
    const reachedOn = () => { const part = slides[onScreen]; return part.kind === 'title' ? -1 : part.stop === undefined ? trip.stops.length - 1 : part.stop; };
    const fit = () => {
      const box = $('story-words'), long = box.scrollHeight > box.clientHeight + 2;
      $('story-caption').classList.toggle('long', long);
      if (long) box.tabIndex = 0;
      else box.removeAttribute('tabindex');
    };
    // Where things stand on the screen as it is now: the dark under the words, the list of places, the way back at the end.
    const place_ = () => {
      if (onScreen < 0) return;
      const part = slides[onScreen], tall = story.clientHeight, end = part.kind === 'end' && !aloft;
      const from = story.getBoundingClientRect().top, listed = !$('story-sequence').hidden, box = $('story-words');
      $('story-inset').hidden = !mayInset;
      box.style.maxHeight = '';
      const captioned = !$('story-caption').hidden;
      let floor = end ? $('story-end').offsetTop : captioned ? $('story-caption').getBoundingClientRect().top - from : tall;
      if (captioned && listed) {
        const spare = floor - notices(true);
        if (spare < 140) {
          box.style.maxHeight = Math.max(72, box.clientHeight - (140 - spare)) + 'px';
          floor = $('story-caption').getBoundingClientRect().top - from;
        }
      }
      // The darkening belongs to the words: it starts just above them.
      const rise = 110;
      if (!aloft) story.style.setProperty('--shade', (floor < tall ? Math.round(tall - floor) + rise : 0) + 'px');
      story.style.setProperty('--rise', rise + 'px');
      // The list of places has the part between what stands at the top and the words for itself. It is measured
      // whole, again after each name taken away: where it does not fit fewer of the names around the one that
      // matters are shown, then that one alone, then its number alone.
      const top_ = notices(listed || !$('story-loading').hidden);
      story.style.setProperty('--controls', Math.ceil(bar()) + 'px');
      if (listed) {
        const list = $('story-sequence'), reached = reachedOn(), room = Math.max(0, floor - top_ - 16);
        list.style.setProperty('--from', Math.round(top_ + 8) + 'px');
        const tallOf = () => { list.style.setProperty('--room', 'auto'); return list.offsetHeight; };
        span = 2;
        sequence(reached, span);
        while (span > -1 && tallOf() > room) sequence(reached, --span);
        list.style.visibility = tallOf() > room ? 'hidden' : '';
        list.style.setProperty('--room', Math.round(room) + 'px');
      }
      fit();
      // At the end the screen above the last words leads back; with no room there, a button does.
      story.style.setProperty('--end-top', (end ? $('story-end').offsetTop : 0) + 'px');
      story.classList.toggle('way-back', end && $('story-end').offsetTop >= 96);
      $('story-previous').hidden = !end || $('story-end').offsetTop >= 96;
    };
    const placeTold = (stop, i) => (trip.stops.length > 1 ? 'Stop ' + (i + 1) + ' of ' + trip.stops.length + ', ' : '') + stop.name + '. '
      + (i > 0 ? 'From ' + trip.stops[i - 1].name + '. ' : '') + (i + 1 < trip.stops.length ? 'Next, ' + trip.stops[i + 1].name + '. ' : '');
    // The film is on its way over the map: no words but the names on it.
    const take_off = (mine, index, start, landed, since) => {
      const part = slides[index], stop = part.stop === undefined ? null : trip.stops[part.stop];
      onScreen = index;
      aloft = true;
      mayInset = false;
      showBars();
      story.className = 'is-fly playing' + (paused || touching ? ' held' : '');
      for (const id of ['story-end', 'story-missing', 'story-inset']) $(id).hidden = true;
      // The words leave with their photograph.
      const words_ = $('story-caption');
      if (start === undefined && part.legs.length && slides[index - 1].kind === 'photo' && !words_.hidden && !still()) {
        captionFade = words_.animate([{opacity: 1}, {opacity: 0}], {duration: 220, fill: 'forwards'});
        captionFade.onfinish = () => {
          if (mine === turn && aloft && !seen_?.here) words_.hidden = true;
          stopCaptionFade();
        };
      } else words_.hidden = true;
      $('story-pause').hidden = false;
      $('story-pause').textContent = 'Pause';
      $('story-hold').setAttribute('aria-label', 'Pause or resume');
      $('story-map').classList.toggle('off', !charts());
      const total = depart(part, start, landed, since);
      unmount();
      sequence(charts() || !trip.stops.length ? null : reachedOn(), 2);
      place_();
      runBar(total + (part.kind === 'photo' || part.words ? stayTime(part) : 0));
      if (stop) { telling = () => placeTold(stop, part.stop) + (tripLink.stay(trip, stop) ? tripLink.stay(trip, stop) + '.' : '') + (stop.first ? ' First time here.' : ''); saidOn = telling(); say(saidOn); }
      ahead_(index);
      return total;
    };
    // Preload through the same requests used on arrival.
    const ahead_ = index => {
      let ahead = 0;
      for (let i = index + 1; i < slides.length && ahead < 2; i++) {
        if (slides[i].kind === 'photo') { prepare(slides[i].photo); ahead++; }
      }
    };
    const screen = (mine, index, part, stop, photo, probe, flown, since) => {
      stopCaptionFade();
      onScreen = index;
      aloft = false;
      const live = playing && part.kind !== 'end';
      story.className = 'is-' + part.kind + (live ? ' playing' : '') + (live && (paused || touching) ? ' held' : '');
      showBars();
      $('story-hold').setAttribute('aria-label', playing ? 'Pause or resume' : 'Next');

      let place = words.title, stay = words.when, said = '', note = '';
      if (part.kind === 'place') {
        place = stop.name;
        stay = tripLink.stay(trip, stop);
        said = stop.line || '';
      }
      if (part.kind === 'photo') {
        place = stop.name;
        stay = [tripLink.stay(trip, stop), stop.first && (part.k === 0 || slides[index - 1].stop !== part.stop) ? 'First time here' : ''].filter(Boolean).join(' · ');
        // With a caption of its own on the place's first photograph, the place's words are one press away.
        said = saidOf(shots[part.shot]);
        note = (part.k === 0 || slides[index - 1].stop !== part.stop) && stop.line && said !== stop.line ? stop.line : '';
      }
      // A place that is named on the map is not named again under it.
      const named = part.kind === 'place' && charts() && !said;
      $('story-said').textContent = said;
      $('story-said').hidden = !said;
      $('story-caption').hidden = part.kind === 'end' || named;
      $('story-n').hidden = !stop;
      $('story-n').textContent = stop ? String(part.stop + 1) : '';
      $('story-place').textContent = place;
      $('story-stay').textContent = stay;
      const visit = part.kind === 'title' ? words.visit.replace(/\.$/, '') : part.kind === 'place' && stop.first ? 'First time here' : '';
      $('story-visit').textContent = visit;
      $('story-visit').hidden = !visit;
      $('story-location').textContent = part.kind === 'title' && coverShot ? 'Photo · ' + trip.stops[coverShot.stop].name : '';
      $('story-location').hidden = !$('story-location').textContent;
      // The place's note opens under the photograph's own words, and closes again. Reading it stops the clock.
      const noting = open => {
        $('story-note').hidden = !note;
        $('story-noted').hidden = !note || !open;
        $('story-noted').textContent = note;
        $('story-note').textContent = open ? 'Hide note' : noteName;
        $('story-note').setAttribute('aria-expanded', String(Boolean(note) && open));
        place_();
      };
      // A note keeps the current picture until explicit Resume or navigation.
      $('story-note').onclick = () => {
        const open = $('story-noted').hidden;
        if (open) { pause(true); noteKept = true; }
        noting(open);
      };
      $('story-words').scrollTop = 0;
      $('story-end').hidden = part.kind !== 'end';
      $('story-pause').hidden = !live;
      $('story-pause').textContent = paused ? 'Resume' : 'Pause';
      const missed = () => Boolean(photo) && !$('story-missing').hidden;
      telling = () => {
        const count = 'Screen ' + (index + 1) + ' of ' + slides.length + '.', lost = missed() ? 'Photo unavailable. ' : '';
        const before = stop && part.stop > 0 ? trip.stops[part.stop - 1].name : '';
        const after = stop && part.stop + 1 < trip.stops.length ? trip.stops[part.stop + 1].name : '';
        const opening = part.kind !== 'title' || !trip.stops.length ? '' : !listed_ ? 'First place, ' + trip.stops[0].name + '. '
          : (listed_.more ? 'First stop' + (listed_.names.length > 1 ? 's' : '') : listed_.names.length > 1 ? 'Stops' : 'One stop') + ', ' + tripLink.list(listed_.names) + (listed_.more ? ', and ' + listed_.more + ' more' : '') + '. ';
        return part.kind === 'photo' ? stop.name + '. Photo ' + (part.k + 1) + ' of ' + part.of + '. '
            + (missed() ? lost + (before ? 'From ' + before + '. ' : '') + (after ? 'Next stop, ' + after + '. ' : '') : '') + (said ? said + (/[.!?…]$/.test(said) ? ' ' : '. ') : '') + count
          : part.kind === 'place' ? placeTold(stop, part.stop) + [stay, visit, said].filter(Boolean).join('. ')
          : [words.title, stay, visit, !$('story-photo').hidden && $('story-location').textContent].filter(Boolean).join('. ') + '. ' + lost + opening + count;
      };

      // Start the reading time on the map, preview or full photograph.
      const arm = () => {
        if (mine !== turn) return;
        armed = true;
        if (!live) return;
        // The title's two seconds are counted from here.
        story.classList.add('timed');
        // A place already flown to and named has had its time, unless it has words to read.
        left = part.kind === 'place' && flown && !part.words ? 0 : stayTime(part);
        runBar(flown + left, flown);
        if (!paused && !touching) run(since);
      };
      const stage_ = $('story-map');
      $('story-missing').hidden = !photo || Boolean(probe) || Boolean(pending) || part.kind === 'end';
      stage_.classList.toggle('off', !charts() || (part.kind === 'end' && Boolean(probe)));
      span = 2;
      sequence(!charts() && !probe && part.kind !== 'end' && trip.stops.length ? (stop ? part.stop : -1) : null, span);
      if (probe) {
        probe.alt = part.kind === 'photo' ? (photo.line || stop.name) : words.title;
        mount(probe, photo, part.kind === 'photo' ? '' : 'cover', part.kind === 'end' ? 6000 : part.stay, 0);
      } else {
        unmount();
      }
      landApple();
      // Behind a photograph the map waits at its place; where it stands in for one, the place is marked on it.
      if (part.kind !== 'end') settleMap(stop ? part.stop : -1, named);
      mayInset = Boolean(probe && smallMapAvailable(part));
      if (small && stop) { small.go(part.stop); $('story-inset-name').textContent = stop.name; }
      noting(false);
      saidOn = telling();
      say(saidOn);
      arm();
      ahead_(index);
      if (live && !mapOnScreen()) rehearse();
      if (part.kind === 'end') {
        armed = false;
        dismissHint();
        stopDownloads();
        if (due) { clearTimeout(due.timer); due = null; }
        $('story-end').scrollTop = 0;
        // A visible route stays on its own provider, with no flight,
        // rehearsal, timeout or further handover. Close disposes of it.
        if (probe || !onApple) closeMaps();
        if (probe) seen_ = null;
        if (!probe) travelled();
      }
    };
    const travelled = (share = 1) => {
      if (!charts() || !trip.stops.length) return;
      const map = plane(), all = map.whole, {wide, tall} = screenOf(), width = all.w * 1.35;
      const last = trip.stops.length - 1, [x, y] = map.pts[last];
      const w = map.near * REST + (width - map.near * REST) * share;
      put({x: x + (all.x - x) * share, y: y + (all.y + width * tall / wide * 0.17 - y) * share,
        w, reached: last, share: 0});
    };
    const closeMaps = () => {
      rest_();
      endJourney();
      if (film) { film.end(); film = null; }
      onApple = false;
      $('story-map').classList.remove('live');
    };
    const stopDownloads = () => {
      for (const cache of [fullSize, previews]) for (const [photo, item] of cache) {
        if (!item.done && !item.readers) discard(cache, photo);
      }
    };
    // Once a flight has landed, a late image can only improve this screen.
    // It never starts another stay, changes the caption or closes a note.
    const resolvePicture = (mine, part, photo, manual) => {
      const full = request(photo), small = request(photo, true);
      const state = pending = {photo, manual, full, small};
      waiting = null;
      const improve = () => {
        if (gone || mine !== turn || pending !== state) return;
        const best = full.ok ? full : small?.ok ? small : null;
        const complete = full.ok || (full.done && (!small || small.done));
        if (best && best.image !== $('story-photo')) {
          if (held() || touching || due || noteKept || (paused && !state.manual)) {
            waiting = improve;
            return;
          }
          const elapsed = part.stay - left + (timer ? performance.now() - started : 0);
          best.image.alt = part.kind === 'photo' ? photo.line || trip.stops[part.stop].name : words.title;
          mount(best.image, photo, part.kind === 'photo' ? '' : 'cover', part.stay, Math.max(0, elapsed));
          sequence(null);
          mayInset = Boolean(smallMapAvailable(part));
          landApple();
          rehearse();
        }
        if (complete) { pending = null; waiting = null; }
        $('story-loading').hidden = Boolean(best) || complete;
        $('story-missing').hidden = Boolean(best) || !complete;
        place_();
        saidOn = telling();
        say(saidOn);
      };
      for (const item of [full, small]) if (item && !item.done) item.ready.then(improve);
      if (full.ok || (full.done && (!small || small.done))) pending = null;
      return full.ok ? full.image : small?.ok ? small.image : null;
    };
    const smallMapAvailable = part => small && part.kind === 'photo' && trip.stops.length > 1;
    const paint = ({fly = false, start, since = performance.now()} = {}) => {
      const mine = ++turn, index = at, part = slides[index], stop = part.stop === undefined ? null : trip.stops[part.stop];
      const photo = part.kind === 'photo' ? part.photo : part.kind === 'place' ? null : trip.cover;
      clearTimeout(timer);
      timer = null;
      armed = false;
      pending = waiting = null;
      noteKept = false;
      stopCaptionFade();
      rest_();
      endJourney();
      $('story-loading').hidden = true;
      if (part.kind !== 'end') {
        readyMaps();
        prepare(photo);
      }
      const flies = fly && playing && !paused && (start !== undefined || part.arrive > 0 || part.kind === 'place' || (part.kind === 'end' && pullsBack()) || (part.legs.length > 0 && !still()));
      let flown = 0;
      const landed = (boundary = since) => {
        if (mine !== turn || gone) return;
        let probe = null;
        if (photo && part.kind === 'end') {
          const full = fullSize.get(photo), preview = previews.get(photo);
          probe = full?.ok ? full.image : preview?.ok ? preview.image : null;
        } else if (photo) probe = resolvePicture(mine, part, photo, paused);
        $('story-loading').hidden = Boolean(probe) || !pending;
        screen(mine, index, part, stop, photo, probe, flown, boundary);
      };
      if (flies) flown = take_off(mine, index, start, landed, since);
      else landed();
    };
    // Forward flights start on the preceding deadline. Back and paused steps cut directly.
    const move = (by, since) => {
      // Accept this arrival before advancing past a held, still missing image.
      if (by > 0 && paused && pending && $('story-photo').hidden && (!pending.manual || waiting)) {
        noteKept = false;
        pending.manual = true;
        thaw();
        return;
      }
      const from = onScreen < 0 ? at : onScreen;
      if (aloft && by > 0 && journey?.here && slides[from].kind === 'place' && !slides[from].words &&
          journey.t >= journey.whole - journey.arrive) {
        at = from + 1;
        paint({fly: true});
        return;
      }
      if (aloft) {
        // A flight in progress ends at once: at the photograph it leads to, or at the one it came from.
        if (by > 0) { if (journey) { settleMap(journey.stop, journey.here); at = from; paint(); } return; }
        at = Math.max(0, from - 1);
        paint();
        return;
      }
      const next = from + by;
      if (next < 0) return;
      if (next >= slides.length) {
        // The player closes from its last screen, and from no screen that is still on its way.
        if (onScreen === slides.length - 1) leave();
        return;
      }
      at = next;
      paint({fly: by > 0, since});
    };
    // From place to place, from the screen the reader sees: the first photograph of the next place, or of the one
    // before. Before the first place is the opening, after the last one the ending. A pause stays a pause.
    const leap = by => {
      const part = slides[onScreen < 0 ? at : onScreen];
      let goal = (part.kind === 'title' ? -1 : part.stop ?? trip.stops.length) + by;
      if (journey?.legs.length && seen_ && charts()) {
        const first = journey.legs[0], {reached, share} = seen_.view;
        if (first.from < 0 && journey.t < journey.hold + first.ms) goal = by > 0 ? 0 : -1;
        else goal = reached + (by < 0 && share > 0 ? 0 : by);
      }
      if (goal < -1 || goal > trip.stops.length) return;
      if (goal === -1 || goal === trip.stops.length) {
        resetProgramme();
        at = goal < 0 ? 0 : slides.length - 1;
        paint();
      } else {
        at = partFor(goal);
        paint({fly: true, start: goal});
      }
    };
    // The map was lost, or came, while its screen is shown: the drawing, or the list of places, stands in for it at
    // once. The screen, its words, an open note and a pause stay as they are.
    const ground = () => {
      if (story.hidden || onScreen < 0 || !slides[onScreen]) return;
      const part = slides[onScreen], bare = $('story-photo').hidden, any = charts();
      if (!film) { onApple = false; $('story-map').classList.remove('live'); }
      $('story-map').classList.toggle('off', !any || (part.kind === 'end' && !aloft && !bare));
      sequence(!any && bare && !(part.kind === 'end' && !aloft) && trip.stops.length ? reachedOn() : null, span);
      if (journey) { if (any) { buildSheet(); showJourney(journey); } } else if (part.kind === 'end') travelled(); else settleMap();
      place_();
    };
    reground = ground;
    // A renewal can change just a preview. Replace that file in place,
    // without restarting the clock or losing a pause.
    uses.push(again => {
      if (again && !viewer.hidden && looking >= 0 && !pic.hidden && wanted === looking) { looking = -1; pic.hidden = true; view(wanted); }
      if (story.hidden || !armed || aloft || kindOn() === 'end') return;
      const part = slides[onScreen], photo = part.kind === 'title' ? trip.cover : part.photo;
      if (!photo || (!again && !pending && fullSize.get(photo)?.ok)) return;
      const shown = $('story-photo'), manual = pending?.manual || false;
      if (!shown.hidden && shown !== fullSize.get(photo)?.image && shown !== previews.get(photo)?.image) unmount();
      const ready = resolvePicture(turn, part, photo, manual);
      if (ready && ready !== $('story-photo')) {
        ready.alt = part.kind === 'title' ? words.title : photo.line || trip.stops[part.stop].name;
        mount(ready, photo, part.kind === 'title' ? 'cover' : '', part.stay, part.stay - left + (timer ? performance.now() - started : 0));
      }
      mayInset = Boolean(ready && smallMapAvailable(part));
      $('story-loading').hidden = Boolean(ready) || !pending;
      $('story-missing').hidden = Boolean(ready) || Boolean(pending);
      ground();
    });
    // `start`: the place the film begins at. Without it, it begins on the part itself.
    function show(index, from, start) {
      at = index;
      onScreen = -1;
      aloft = false;
      pending = waiting = null;
      taken = false;
      press = null;
      own = null;
      many = false;
      spent = null;
      if (due) { clearTimeout(due.timer); due = null; }
      playing = true;
      paused = false;
      opener = from || null;
      planes = {};
      seen_ = null;
      rested = {stop: start === undefined ? -1 : start, here: false};
      story.hidden = false;
      prepare(trip.cover);
      enter(() => {
        clearTimeout(timer);
        timer = null;
        playing = false;
        dismissHint();
        pending = waiting = null;
        stopDownloads();
        if (due) { clearTimeout(due.timer); due = null; }
        turn++;
        closeMaps();
        stopCaptionFade();
        finishFade();
        for (const one of [moving_, barRun]) if (one) one.cancel();
        moving_ = barRun = null;
        story.hidden = true;
        if (!toJournal && !gone && opener) opener.focus({preventScroll: true});
      }, 'body > header, main, #to-map, #viewer, body > footer');
      touching = false;
      hands.clear();
      // Nothing of an earlier showing is left on the screen while the first photograph is fetched.
      story.className = '';
      const empty = make('img');
      empty.id = 'story-photo';
      empty.alt = '';
      empty.hidden = true;
      $('story-photos').replaceChildren(empty);
      for (const id of ['story-caption', 'story-end', 'story-inset', 'story-missing', 'story-pause', 'story-sequence']) $(id).hidden = true;
      $('story-map').classList.add('off');
      showBars();
      paint({fly: start !== undefined, start});
      if (!hinted) {
        hinted = true;
        $('story-hint').hidden = false;
        hintTimer = setTimeout(dismissHint, 3000);
      }
      $('story-close').focus();
    }
    let hintTimer = null;
    function dismissHint() {
      clearTimeout(hintTimer);
      $('story-hint').hidden = true;
    }
    $('story-close').onclick = leave;
    $('story-pause').onclick = () => pause(!paused);
    // What a finger did is known when it lifts, and is done then: a tap acts where it landed and moves one
    // screen, a swipe moves to the next place or the one before, a hold only waited. Nothing waits for the press that the browser reports after a tap; that press
    // says nothing more. A press that is no finger's (a key, a switch, VoiceOver) acts by itself.
    // That report is known by what it is: it comes from a pointer, soon after, where the finger lifted.
    // `own`: the button or link, other than the three parts of the screen, that a finger landed on.
    let press = null, own = null, spent = null, many = false;
    const hear = event => { spent = {at: Date.now(), x: event.clientX, y: event.clientY}; };
    // A side tap steps through the current film. A swipe uses the full journal.
    const step = by => {
      dismissHint();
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
    story.addEventListener('click', event => { if (due && due.control.contains(event.target)) pressDone(); });
    $('story-previous').onclick = () => step(-1);
    $('story-back').onclick = keyed(() => step(-1));
    $('story-next').onclick = keyed(() => step(1));
    $('story-hold').onclick = keyed(centre);
    $('story-again').onclick = () => { resetProgramme(); at = 0; playing = true; paused = false; rested = {stop: -1, here: false}; paint(); $('story-close').focus(); };
    // Any finger on the screen stops the clock the moment it lands: on the photograph, on the words,
    // on the note. It starts again when the last finger has lifted. What one finger was is known when
    // it lifts: a tap acts, a swipe goes from place to place, a hold only waited. A pause asked for stays a pause.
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
      if (on && kindOn() !== 'end' && !hands.size && !taken && on.contains(document.elementFromPoint(event.clientX, event.clientY))) {
        if (due) clearTimeout(due.timer);
        due = {control: on, timer: setTimeout(pressDone, 700)};
        return;
      }
      let act = null;
      if (mine) {
        hear(event);
        const dx = event.clientX - mine.x, dy = event.clientY - mine.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) act = () => leap(dx < 0 ? 1 : -1);
        // A hold, or a finger that wandered, was not a tap.
        else if (Date.now() - mine.began < 280 && !mine.moved && mine.zone) act = mine.zone === 'story-back' ? () => step(-1) : mine.zone === 'story-next' ? () => step(1) : centre;
      }
      if (act || (mine && !mine.moved && Date.now() - mine.began >= 280)) dismissHint();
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
    // A screen that turns, or text made larger, is laid out again where it stands: the map, and the photograph at
    // the same moment of its movement.
    new ResizeObserver(() => {
      if (story.hidden) return;
      planes = {};
      if (film) film.pad();
      if (journey) { journey.map = null; showJourney(journey); }
      else if (kindOn() === 'end') { if ($('story-photo').hidden) travelled(); }
      else if (seen_) settleMap();
      if (film && !onApple) film.look(...appleWhole());
      const image = $('story-photo');
      if (!image.hidden && image.shown_) shape(image, image.shown_.photo, !playing || kindOn() === 'end', image.shown_.ms, moving_ ? moving_.currentTime : 0);
      place_();
    }).observe(story);
    // Words that take more or less room (a larger text size, a narrower screen) move what stands above them.
    const resizeWords = new ResizeObserver(() => {
      if (story.hidden) return;
      if (seen_?.here) fitArrival();
      place_();
    });
    for (const part of [$('story-caption'), story.querySelector('.story-top'), $('story-hint')]) resizeWords.observe(part);
    // Asked to stop moving while it plays, it cuts from there on: a flight ends at once, a photograph stands still.
    motion.addEventListener('change', () => {
      if (trip.stops.length) sayPlay();
      if (!still() || story.hidden) return;
      finishFade();
      if (captionFade) { stopCaptionFade(); $('story-caption').hidden = true; }
      rest_();
      if (journey) {
        if (journey.legs.length || journey.pull) { at = onScreen; paint(); }
        return;
      }
      if (moving_) { moving_.cancel(); moving_ = null; }
    });
    document.addEventListener('keydown', event => {
      if (!layers.length) return;
      if (event.key === 'Escape') { leave(); return; }
      const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      if (!by) return;
      if (!story.hidden) step(by); else if (!viewer.hidden) view(wanted + by);
    });

    // ---- The sender's own travels, when they sent their figures along: the same invitation a comparison link
    // carries, read by the same reader. One that cannot be read is left out.
    const invite = typeof challenge === 'undefined' || !trip.compare ? null : challenge.decode('v2.' + trip.compare);
    if (invite && invite.id === 'countries' && (invite.name || '').normalize() === (trip.name || '').normalize()) {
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
