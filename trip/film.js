// Play the trip: the film of a shared trip.
//
// One clock drives everything. The film is a list of scenes, each with a start and a length, and every scene can
// draw itself at any moment of its time. Playing moves the clock; a tap, a swipe, a pause and a screen that turns
// only move or stop it. Nothing runs after the film has ended or was closed.
//
// The map is the way through: the globe turns to the country, the whole route is drawn in one stroke, and every
// place's photograph opens out of its pin and folds back into it. Each photograph has one large moment; at the end
// all of them come back together as one picture, with the route among them.
const tripFilm = page => {
  const {trip, words, shots, atlas, request, fetched, copyOf, still, gone} = page;
  const $ = id => document.getElementById(id), ns = 'http://www.w3.org/2000/svg';
  const story = $('story'), scenery = $('story-scenes'), land = $('story-land'), canvasOf = () => document.createElement('canvas');
  const make = (name, className, text) => {
    const made = document.createElement(name);
    if (className) made.className = className;
    if (text !== undefined) made.textContent = text;
    return made;
  };
  const draw_ = (name, attributes, parent) => {
    const made = document.createElementNS(ns, name);
    for (const key in attributes) made.setAttribute(key, attributes[key]);
    parent.appendChild(made);
    return made;
  };
  // A style is written only when it changes: most of a frame stands still. A part that is seen says 'inherit', so that
  // it goes with the scene it belongs to.
  const put = (element, key, value) => {
    const kept = element.kept_ || (element.kept_ = {});
    if (kept[key] === value) return;
    kept[key] = value;
    element.style[key] = value;
  };

  // ---- Movement.
  const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x));
  const part = (t, from, ms) => clamp((t - from) / ms);
  const mix = (a, b, p) => a + (b - a) * p;
  const out = x => 1 - (1 - x) ** 4;
  const inOut = x => x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
  const spring = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.4 * x) * Math.cos(5 * x) * (1 - x * x * x);

  // ---- The screen. Its size decides which photographs fill it and which are set together.
  let W = 390, H = 844;
  const measure = () => {
    const wide = story.clientWidth || innerWidth || 390, tall = story.clientHeight || innerHeight || 844, changed = wide !== W || tall !== H;
    W = wide; H = tall;
    return changed;
  };
  const upright = () => H >= W;
  const inset = side => parseFloat(getComputedStyle(story).getPropertyValue('--' + side)) || 0;

  // ---- Large type: the largest size at which the words fit their room, and the lines they break into.
  const ruler = canvasOf().getContext('2d'), SERIF = (() => {
    // A drawing surface that does not know the page's letters would measure with its own, at its own size.
    const wanted = getComputedStyle(document.documentElement).getPropertyValue('--serif').trim();
    ruler.font = '600 37px ' + wanted;
    return wanted && ruler.font.includes('37px') ? wanted : 'Georgia, serif';
  })();
  const segments = text => typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter().segment(text)].map(one => one.segment) : [...text];
  const TIGHT = -0.028;
  const widthOf = (text, size, weight) => {
    ruler.font = weight + ' ' + size + 'px ' + SERIF;
    return segments(text).reduce((sum, letter) => sum + ruler.measureText(letter).width, 0) + TIGHT * size * [...text].length;
  };
  const broken = (text, size, room, weight) => {
    const lines = [];
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const last = lines[lines.length - 1], longer = last === undefined ? word : last + ' ' + word;
      if (last !== undefined && widthOf(longer, size, weight) <= room) lines[lines.length - 1] = longer; else lines.push(word);
    }
    return lines;
  };
  const fit = (text, room, tall, most, least, {weight = 600, leading = 1, loose = false} = {}) => {
    let size = most, lines = [];
    for (;;) {
      lines = broken(text, size, room, weight);
      if ((lines.every(line => widthOf(line, size, weight) <= room) && lines.length * size * leading <= tall) || size <= least) break;
      size = Math.max(least, Math.floor(size * 0.95));
    }
    // The same number of lines, as even as they can be: no word is left alone on the last one.
    for (let tight = room * 0.96; lines.length > 1 && tight > room * 0.5; tight -= room * 0.04) {
      const even = broken(text, size, tight, weight);
      if (even.length > lines.length || even.some(line => widthOf(line, size, weight) > tight)) break;
      lines = even;
    }
    // A single word longer than the screen is wide is broken by the browser, never cut.
    return {size, lines, weight, leading, loose: loose || lines.some(line => widthOf(line, size, weight) > room)};
  };
  // Letters rise one by one only where a letter stands by itself: a joined script rises word by word.
  const plainLetters = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{M}\s]+$/u;
  // Words that rise into place. `by`: 'letter' or 'word'. Gives how they stand `t` milliseconds after they began.
  const rising = (parent, className, fitted, by, {step = by === 'letter' ? 26 : 70, ms = 620} = {}) => {
    const block = make('div', 'rise ' + className), pieces = [];
    block.style.fontSize = fitted.size + 'px';
    block.style.lineHeight = fitted.leading;
    block.style.fontWeight = fitted.weight;
    for (const line of fitted.lines) {
      const row = make('span', fitted.loose ? 'row loose' : 'row');
      line.split(' ').forEach((word, n) => {
        if (n) row.append(' ');
        const cell = make('span', 'cell');
        for (const text of by === 'letter' && plainLetters.test(word) && !fitted.loose ? segments(word) : [word]) {
          const piece = make('i', '', text);
          cell.appendChild(piece);
          pieces.push(piece);
        }
        row.appendChild(cell);
      });
      block.appendChild(row);
    }
    parent.appendChild(block);
    const pace = Math.min(step, 520 / Math.max(1, pieces.length));
    return {block, long: ms + pace * pieces.length, at(t) {
      pieces.forEach((piece, n) => {
        const p = part(t, n * pace, ms);
        put(piece, 'transform', p >= 1 ? 'none' : 'translateY(' + ((1 - out(p)) * 118).toFixed(2) + '%)');
      });
    }};
  };
  // The shade under words on a photograph begins just above them, however many they are.
  const shadeFor = (el, block, colour) => {
    const shade = make('div', 'shade');
    // Over a drawing it is the drawing's own colour.
    if (colour) shade.style.background = 'linear-gradient(180deg, ' + colour + '00, ' + colour + 'e6 34%, ' + colour + ')';
    el.insertBefore(shade, block);
    shade.style.height = Math.min(H, H - block.offsetTop + Math.min(130, H * 0.16)) + 'px';
  };
  // The words as they were really laid out: while they reach the line at the top or the side of the screen, they are
  // set a little smaller.
  const highOf = block => { const list = [...block.children], end = list[list.length - 1]; return end ? end.offsetTop + end.offsetHeight - list[0].offsetTop : 0; };
  const trim = (block, fits) => {
    for (let k = 0; k < 14 && !(fits() && block.scrollWidth <= block.clientWidth + 1); k++) {
      for (const one of block.children) {
        const size = parseFloat(getComputedStyle(one).fontSize), least = one.classList.contains('main') ? 22 : 15;
        if (size > least) one.style.fontSize = Math.max(least, size * 0.93).toFixed(1) + 'px';
      }
    }
  };
  const below = block => () => block.offsetTop >= inset('top') + (upright() ? 66 : 30);
  const shown = (element, p, rise = 14) => {
    put(element, 'opacity', p.toFixed(3));
    put(element, 'transform', p >= 1 ? 'none' : 'translateY(' + ((1 - p) * rise).toFixed(1) + 'px)');
  };

  // ---- The words of the trip.
  // Writing without spaces has no words to count: about two of its letters are read in the time of one word.
  const unspaced = text => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(text);
  const countWords = text => !text ? 0 : unspaced(text) ? Math.ceil(segments(text.trim()).length / 2.2) : text.trim().split(/\s+/).length;
  const reading = text => clamp(600 + 250 * countWords(text), 1900, 5600);
  // A long note is read in the journal. The film says its first sentence, or as many of its words as can be read,
  // and shows that there is more.
  const brief = text => {
    if (!text || countWords(text) <= 18) return text || '';
    const first = (text.match(/^.*?[.!?…。！？](?=\s|\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana})/u) || [''])[0];
    if (first && countWords(first) >= 3 && countWords(first) <= 18) return first + ' …';
    if (unspaced(text)) return segments(text.trim()).slice(0, 34).join('') + '…';
    return text.trim().split(/\s+/).slice(0, 16).join(' ').replace(/[,;:.–-]+$/, '') + '…';
  };
  const quoted = text => '“' + text + '”';
  const stops = trip.stops, last = stops.length - 1, lineOf = n => shots[n].photo.line || '';
  const shotsAt = stops.map((stop, i) => shots.map((shot, n) => n).filter(n => shots[n].stop === i));
  const figures = [[trip.length, trip.length === 1 ? 'day' : 'days'], [words.places, words.places === 1 ? 'place' : 'places'],
    [words.km, 'km in straight lines']].filter(one => one[0]);

  // ---- The programme. Photographs that fill this screen are shown on their own; those that would lose too much are
  // set together, two or three to a screen, or on a page in the place's own colour. A place's words get the time it
  // takes to read them. A long trip shows less of each place, then fewer places: the others are passed on the map,
  // and every photograph is in the last picture.
  const fills = photo => { const a = photo.w / photo.h, r = W / H; return Math.min(a / r, r / a) >= 0.58; };
  const spreadOver = (list, n) => n >= list.length ? list :
    Array.from({length: n}, (_, i) => list[Math.round(i * (list.length - 1) / Math.max(1, n - 1))]);
  const coverShot = trip.cover ? shots.findIndex(shot => shot.photo === trip.cover) : -1;
  const titleShot = (() => {
    if (!shots.length) return -1;
    if (trip.chosenCover && coverShot >= 0) return coverShot;
    const free = shots.map((shot, n) => n).filter(n => !lineOf(n) && shotsAt[shots[n].stop].length > 1);
    return free.find(n => { const {w, h} = shots[n].photo; return h > w; }) ?? free[0] ?? Math.max(0, coverShot);
  })();
  const teasers = spreadOver(shots.map((shot, n) => n).filter(n => n !== titleShot), 3);
  const scenesOf = (i, level, wanted, state) => {
    const note = brief(stops[i].line), made = [];
    // The photograph the film opens on is not shown again at its place, unless it is all there is or it has words.
    const list = shotsAt[i].filter(n => n !== titleShot || lineOf(n) || shotsAt[i].length === 1 || n === wanted);
    const quiet = list.filter(n => !lineOf(n)), told = list.filter(lineOf);
    const large = quiet.filter(n => fills(shots[n].photo)), small = quiet.filter(n => !fills(shots[n].photo));
    const name = {kind: 'name', stop: i, shots: [], words: note, look: 'field'};
    // A wide photograph stands on a page of the place's colour, above its words or under them, by turns.
    const page_ = n => ({look: 'page', shots: [n], flip: state.turn++ % 2 === 1});
    // A place that gets one photograph gets the one its sender wrote under. Where the place has words of its own and
    // every photograph has some too, each keeps its own: the place first, on its map, then the photographs.
    const spoken = level === 2 && !note && told.length > 0;
    if (large.length && !spoken) Object.assign(name, {look: 'full', shots: [large.shift()]});
    else if (small.length > 1 && !note && !spoken) Object.assign(name, {look: 'between', shots: small.splice(0, 2)});
    else if (small.length && !spoken) Object.assign(name, page_(small.shift()));
    else if (told.length && (level === 2 || !note)) {
      const n = told.shift();
      Object.assign(name, fills(shots[n].photo) ? {look: 'full', shots: [n]} : page_(n), {words: note || lineOf(n)});
    }
    made.push(name);
    const rest = [];
    if (level === 0) {
      for (const n of large) rest.push({look: 'full', shots: [n], words: ''});
      while (small.length) {
        const n = small.length === 3 || small.length > 4 ? 3 : small.length === 1 ? 1 : 2;
        rest.push({look: n > 1 ? 'stack' : 'pan', shots: small.splice(0, n), words: ''});
      }
      for (const n of told) rest.push({...(fills(shots[n].photo) ? {look: 'full', shots: [n]} : page_(n)), words: lineOf(n)});
    } else if (level === 1) {
      if (told.length) { const n = told.shift(); rest.push({...(fills(shots[n].photo) ? {look: 'full', shots: [n]} : page_(n)), words: lineOf(n)}); }
      const others = [...large, ...small, ...told].sort((a, b) => a - b).slice(0, 6);
      if (others.length) rest.push({look: others.length > 1 ? 'tiles' : fills(shots[others[0]].photo) ? 'full' : 'pan', shots: others, words: ''});
    }
    rest.sort((a, b) => a.shots[0] - b.shots[0]);
    if (wanted >= 0 && ![name, ...rest].some(scene => scene.shots.includes(wanted))) {
      rest.push({...(fills(shots[wanted].photo) ? {look: 'full', shots: [wanted]} : page_(wanted)), words: lineOf(wanted)});
    }
    for (const scene of rest) made.push({kind: 'shot', stop: i, ...scene});
    return made;
  };
  // The whole route is drawn in this time.
  const drawing = () => last > 0 ? 900 + Math.min(600, last * 50) : 500;
  const LOOKS = {name: {full: 1850, pan: 2150, between: 2100, page: 2100, field: 1400}, shot: {full: 850, pan: 1600, stack: 1350, page: 1700, tiles: 1800}};
  const lasting = scene => {
    const least = LOOKS[scene.kind][scene.look] + (scene.look === 'stack' && scene.shots.length > 2 ? 750 : scene.look === 'tiles' ? scene.shots.length * 90 : 0);
    if (!scene.words) return least;
    return scene.kind === 'name' ? Math.max(least, 250 + reading(scene.words)) : Math.max(least, 100 + reading(scene.words));
  };
  const isPlace = scene => scene.kind === 'name' || Boolean(scene.arrive);
  const compose = (level, featured, must) => {
    const calm = still(), scenes = [], state = {turn: 0}, add = scene => scenes.push(scene);
    if (!calm && teasers.length > 1 && titleShot >= 0) add({kind: 'flash', shots: teasers, dur: teasers.length * 300});
    add({kind: 'title', shots: titleShot < 0 ? [] : [titleShot], dur: trip.line ? reading(brief(trip.line)) : 1900});
    if (atlas && !calm) add({kind: 'globe', shots: [], dur: 1350});
    add({kind: 'route', shots: [], dur: 200 + drawing() + 900 + (words.visit ? 250 : 0)});
    // One photograph at one place has been seen: the trip's title was on it.
    const one = shots.length === 1 && stops.length === 1 && !stops[0].line && !lineOf(0) && !must;
    let at = -1;
    for (const i of one ? [] : featured) {
      if (!shots.length) {
        // Without photographs the film stays on the map: each place is flown to and named where it is.
        const note = brief(stops[i].line);
        add({kind: 'hop', from: at, to: i, stop: i, arrive: true, words: note, shots: [], dur: (at < 0 ? 700 : 850 + Math.min(700, (i - at - 1) * 140)) + (note ? reading(note) : 950)});
        at = i;
        continue;
      }
      const near = at >= 0 && page.apart(stops[at], stops[i]) < 1;
      if (at < 0) add({kind: 'hop', from: -1, to: i, shots: [], dur: calm ? 0 : 420});
      else if (!near) add({kind: 'hop', from: at, to: i, shots: [], dur: (calm ? 1100 : 1000) + Math.min(800, (i - at - 1) * 140)});
      for (const scene of scenesOf(i, level, must && must.stop === i ? must.shot : -1, state)) {
        scene.dur = lasting(scene);
        add(scene);
      }
      at = i;
    }
    add({kind: 'end', shots: [], from: at, dur: calm ? 1200 : 2500});
    let start = 0;
    const kept = scenes.filter(scene => scene.dur > 0);
    for (const scene of kept) { scene.start = start; start += scene.dur; }
    return {scenes: kept, long: start, featured};
  };
  // Around half a minute for a usual trip, three quarters for a long one, and never more than a minute.
  const programme = must => {
    const asked = must && must.stop >= 0 ? must.stop : -1;
    const worth = stops.map((stop, i) => i).filter(i => !shots.length || shotsAt[i].length || stops[i].line || i === asked);
    const list = worth.length ? worth : stops.map((stop, i) => i), limit = 42000;
    let made = null;
    for (const level of [0, 1, 2]) {
      made = compose(level, list, must);
      if (made.long <= limit) return made;
    }
    // Fewer places: the first and the last stay, then those the sender wrote about or saw for the first time, then
    // others from along the way.
    const chosen = n => {
      const kept = new Set([list[0], list[list.length - 1], ...(asked >= 0 ? [asked] : [])]);
      const rather = i => stops[i].line || stops[i].first || shotsAt[i].some(lineOf);
      for (const which of [rather, i => !rather(i)]) {
        const from = list.filter(i => !kept.has(i) && which(i));
        for (const i of spreadOver(from, clamp(n - kept.size, 0, from.length))) kept.add(i);
      }
      return [...kept].sort((a, b) => a - b);
    };
    for (let n = list.length - 1; n > 1; n--) {
      made = compose(2, chosen(n), must);
      if (made.long <= limit) break;
    }
    return made;
  };

  // ---- The maps: Apple's from above, and under it a drawing of the same land, in the same projection. The film never
  // drives Apple's map while it is seen: the view for the next flight is set while a photograph covers it, and
  // the whole picture is then moved, with its route and its pins.
  const merc = lat => (1 - Math.log(Math.tan(Math.PI / 4 + clamp(lat, -84, 84) * Math.PI / 360)) / Math.PI) / 2;
  const at = stops.map((stop, i) => [(page.lons[i] + 180) / 360, merc(stop.lat)]);
  // The map keeps Apple's own mark this far inside the screen, so that it stays in sight while the picture moves.
  const SPARE = 0.25, EDGE = 18, UNIT = 1000;
  const shapes = atlas ? (() => {
    // The country shapes of the site, from their flat drawing to the projection of Apple's map.
    const made = {};
    for (const code in atlas.paths) {
      made[code] = atlas.paths[code].replace(/(-?[0-9.]+),(-?[0-9.]+)/g, (whole, x, y) =>
        (x / atlas.width * UNIT).toFixed(3) + ',' + (merc(84 - y * 142 / atlas.height) * UNIT).toFixed(3));
    }
    return made;
  })() : null;
  const here = new Set(trip.countries.map(country => country.code));
  let sheet = null, apple = null, frame = null, spots = [], paths = [], cam = {s: 1, x: 0, y: 0};
  const frameOf = (list, {top, bottom, side, least}) => {
    const xs = list.map(p => p[0]), ys = list.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = Math.max((x1 - x0) / (1 - 2 * side), (y1 - y0) / (1 - top - bottom) * W / H, least), h = w * H / W;
    return {x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h * (top + (1 - top - bottom) / 2), w, h};
  };
  const views = {
    whole: () => frameOf(at, upright() ? {top: 0.2, bottom: 0.36, side: 0.2, least: (last > 0 ? 0.6 : 2.4) / 360} : {top: 0.2, bottom: 0.34, side: 0.28, least: (last > 0 ? 1.2 : 4) / 360}),
    hop: (from, to) => frameOf(at.slice(Math.max(0, from), to + 1), upright() ? {top: 0.24, bottom: 0.3, side: 0.24, least: 0.1 / 360} : {top: 0.28, bottom: 0.3, side: 0.3, least: 0.2 / 360})
  };
  const place = p => [(p[0] - frame.x) / frame.w * W, (p[1] - frame.y) / frame.h * H];
  const buildLand = () => {
    if (sheet || !shapes) return;
    sheet = draw_('svg', {preserveAspectRatio: 'none'}, $('story-drawn'));
    draw_('rect', {class: 'sea', x: -UNIT, y: -UNIT, width: UNIT * 3, height: UNIT * 3}, sheet);
    for (const shift of page.wraps ? [-UNIT, 0, UNIT] : [0]) {
      const lands = draw_('g', {transform: 'translate(' + shift + ' 0)'}, sheet);
      for (const code in shapes) draw_('path', {class: here.has(code) ? 'land here' : 'land', d: shapes[code], 'vector-effect': 'non-scaling-stroke'}, lands);
    }
  };
  const lostApple = () => {
    const had = apple;
    apple = null;
    $('story-map').classList.remove('live');
    if (had) { clearTimeout(had.late); clearTimeout(had.clear); try { had.map.destroy(); } catch { /* already gone */ } }
    $('story-apple').replaceChildren();
  };
  const buildApple = () => {
    if (apple || !page.maps() || page.wraps) return;
    try {
      const map = new mapkit.Map($('story-apple'), page.calm()), made = {map, ready: false, rect: ''};
      apple = made;
      map.padding = new mapkit.Padding(H * SPARE + EDGE, W * SPARE + EDGE, H * SPARE + EDGE, W * SPARE + EDGE);
      made.late = setTimeout(() => { if (apple === made && !made.ready) lostApple(); }, 15000);
      map.addEventListener('complete', () => {
        clearTimeout(made.late);
        clearTimeout(made.clear);
        // Apple says this when it has drawn the last of its picture. The browser is given a moment to take it over.
        made.clear = setTimeout(() => { made.ready = true; if (apple === made && !flying()) reveal(); }, 80);
      });
    } catch { lostApple(); }
  };
  // A view taller than the world is only drawn. A flight that began on one of the two maps ends on it.
  let flying = () => false;
  const reveal = () => $('story-map').classList.toggle('live', Boolean(apple && apple.ready && frame && frame.h < 0.96));
  // The line from place to place is a low arc, always bowed to the same side.
  const legOf = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy), side = dx >= 0 ? 1 : -1;
    const c = [(a[0] + b[0]) / 2 + dy * 0.16 * side, (a[1] + b[1]) / 2 - dx * 0.16 * side];
    return {a, b, c, long, d: 'M' + a.map(v => v.toFixed(1)) + 'Q' + c.map(v => v.toFixed(1)) + ' ' + b.map(v => v.toFixed(1)),
      at: u => [0, 1].map(k => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * c[k] + u * u * b[k])};
  };
  const route = $('story-route'), pins = $('story-pins');
  let legs = [], head = null, faces = [];
  const buildRoute = () => {
    if (paths.length || faces.length) return;
    const under = draw_('g', {}, route), over = draw_('g', {}, route);
    for (let i = 0; i < last; i++) {
      const set = {pathLength: 1, 'stroke-dasharray': '1 1.01'};
      paths.push([draw_('path', {class: 'case', ...set}, under), draw_('path', {class: 'way', ...set}, over)]);
    }
    head = draw_('circle', {class: 'head', r: 6.5}, route);
    faces = stops.map((stop, i) => {
      const pin = make('div', 'pinned'), mark = make('span', 'mark'), label = make('span', 'called', stop.name);
      pin.append(mark, label);
      pins.appendChild(pin);
      return {pin, mark, label, shot: undefined, side: '', state: null};
    });
  };
  // A place's pin carries the photograph that opens out of it, and later the one that folds back into it.
  const faceOf = (i, n) => {
    const face = faces[i];
    if (n === undefined || face.shot === n) return;
    const item = request(shots[n].photo, true) || request(shots[n].photo);
    if (!item) return;
    face.shot = n;
    item.readers++;
    item.ready.then(() => {
      item.readers--;
      if (face.shot !== n) return;
      if (!item.ok || gone()) { face.shot = undefined; return; }
      const image = copyOf(item);
      image.alt = '';
      face.mark.replaceChildren(image);
    });
  };
  const dress = scene => {
    if (!scene || scene.kind !== 'hop' || !shots.length) return;
    const k = scenes().indexOf(scene), next = scenes()[k + 1], past = scenes()[k - 1];
    if (next && next.shots.length) faceOf(scene.to, next.shots[0]);
    if (scene.from >= 0 && past && past.shots.length) faceOf(scene.from, past.shots[past.shots.length - 1]);
  };
  // Where the names of the whole route stand: beside their dot, on the first side that is free.
  const label = (names, from, to, pictures = []) => {
    for (const face of faces) face.side = '';
    const taken = pictures.map(i => ({x0: spots[i][0] - 34, x1: spots[i][0] + 34, y0: spots[i][1] - 34, y1: spots[i][1] + 34})).concat(names.map(i => ({x0: spots[i][0] - 11, x1: spots[i][0] + 11, y0: spots[i][1] - 11, y1: spots[i][1] + 11})));
    // The place that is flown to is named in large letters under its photograph: that room is taken too.
    if (pictures.length) {
      const [x, y] = spots[pictures[pictures.length - 1]];
      ruler.font = '600 22px ui-serif, Georgia, serif';
      const long = ruler.measureText(stops[pictures[pictures.length - 1]].name).width, wide = Math.min(W * 0.46, long) / 2 + 6;
      taken.push({x0: x - wide, x1: x + wide, y0: y + 30, y1: y + 36 + 26 * Math.ceil(long / (W * 0.44))});
    }
    ruler.font = '650 15px -apple-system, system-ui, sans-serif';
    for (const i of names) {
      const [x, y] = spots[i], w = ruler.measureText(stops[i].name).width + 6;
      const sides = {right: [x + 13, y - 11], left: [x - 13 - w, y - 11], over: [x - w / 2, y - 34], under: [x - w / 2, y + 12]};
      const order = x > W * 0.56 ? ['left', 'right', 'over', 'under'] : ['right', 'left', 'over', 'under'];
      const side = order.find(key => {
        const [x0, y0] = sides[key], box = {x0, y0, x1: x0 + w, y1: y0 + 22};
        return x0 > 8 && box.x1 < W - 8 && y0 > from && box.y1 < to &&
          !taken.some(other => box.x0 < other.x1 && box.x1 > other.x0 && box.y0 < other.y1 && box.y1 > other.y0);
      });
      const twice = stops.findIndex(stop => stop.name === stops[i].name) < i;
      faces[i].side = twice ? '' : side || '';
      if (side && !twice) { const [x0, y0] = sides[side]; taken.push({x0, y0, x1: x0 + w, y1: y0 + 22}); }
    }
  };
  const setFrame = (key, view) => {
    if (frame && frame.key === key) return;
    frame = {...view(), key};
    if (sheet) sheet.setAttribute('viewBox', [frame.x * UNIT, frame.y * UNIT, frame.w * UNIT, frame.h * UNIT].map(v => v.toFixed(4)).join(' '));
    if (apple) {
      const rect = [frame.x + frame.w * EDGE / W, frame.y + frame.h * EDGE / H, frame.w * (1 - 2 * EDGE / W), frame.h * (1 - 2 * EDGE / H)], said = rect.join(' ');
      if (apple.rect !== said) {
        // The new view is shown once Apple says that all of it is there. Until then the drawn map stands in its place.
        apple.ready = false;
        clearTimeout(apple.clear);
        apple.rect = said;
        try { apple.map.visibleMapRect = new mapkit.MapRect(...rect); } catch { lostApple(); }
      }
      reveal();
    }
    spots = at.map(place);
    legs = spots.slice(1).map((b, i) => legOf(spots[i], b));
    legs.forEach((leg, i) => paths[i].forEach(path => path.setAttribute('d', leg.d)));
    faces.forEach((face, i) => { put(face.pin, 'transform', 'translate(' + spots[i].map(v => v.toFixed(1) + 'px').join(',') + ')'); face.state = null; });
    if (key === 'whole') label(stops.map((stop, i) => i), H * 0.1, H * 0.68);
    else { const [from, to] = key.split(' ').slice(1).map(Number); label(stops.map((stop, i) => i).filter(i => i > from && i < to), H * 0.08, H * 0.94, [from, to]); }
  };
  // The line as far as it has come: `done` counts legs, with the share of the one being drawn.
  const drawLine = (done, first = 0) => {
    paths.forEach((pair, i) => {
      const p = clamp(done - i), off = p <= 0 || legs[i].long < 0.5;
      for (const path of pair) {
        put(path, 'visibility', off ? 'hidden' : 'inherit');
        if (!off) put(path, 'strokeDashoffset', (1 - p).toFixed(4));
        put(path, 'opacity', i < first ? '.45' : '1');
      }
    });
    const n = Math.floor(done), share = done - n, moving = share > 0.001 && share < 0.999 && legs[n];
    if (moving) { const p = legs[n].at(share); head.setAttribute('cx', p[0].toFixed(1)); head.setAttribute('cy', p[1].toFixed(1)); }
    put(head, 'visibility', moving ? 'inherit' : 'hidden');
  };
  // How a pin stands: 'dot' with its name beside it, 'face' with its photograph, or not at all.
  const pinAs = (i, state, p = 1, named = true) => {
    const face = faces[i], kind = p <= 0 ? '' : state + (state === 'face' ? (named ? ' named' : '') + (shotsAt[i].length ? '' : ' bare') : ' to-' + (named && face.side || 'none'));
    if (face.state !== kind) { face.state = kind; face.pin.className = 'pinned ' + (kind || 'off'); if (state === 'face' && face.shot === undefined) faceOf(i, shotsAt[i][0]); }
    if (kind) { put(face.mark, 'transform', 'scale(' + (spring(p) / cam.s).toFixed(3) + ')'); put(face.label, 'opacity', clamp(p * 2 - 0.6).toFixed(2)); }
  };
  const moveMap = (s, x, y) => {
    cam = {s, x, y};
    put(land, 'transform', 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')');
  };
  // The map closer by `s`, with the point `p` of it moved `k` of the way to the middle of the screen.
  const near = (p, s, k) => moveMap(s, mix(p[0], W / 2, k) - p[0] * s, mix(p[1], H * 0.46, k) - p[1] * s);
  const seen = i => [spots[i][0] * cam.s + cam.x, spots[i][1] * cam.s + cam.y];
  const reached = p => {
    // The share of the whole way, as legs: long legs take longer than short ones.
    const all = legs.reduce((sum, leg) => sum + leg.long, 0);
    if (!all) return p * legs.length;
    let left = all * p;
    for (let i = 0; i < legs.length; i++) { if (left <= legs[i].long && legs[i].long) return i + left / legs[i].long; left -= legs[i].long; }
    return legs.length;
  };

  // ---- A photograph in its room. It always fills the room it is given; how much it may lose was decided when the
  // room was chosen. It is never still and never drifts far: it comes a little closer, or the view crosses it.
  // A small copy is drawn no wider than this, in points.
  const SOFT = 300;
  const pane = (n, box, {move = 'push', close = 1, from = 0, to = 1, eager = false} = {}) => {
    const {photo} = shots[n], el = make('div', 'pane'), own = {el, n, image: null, state: 'waiting', box};
    const lay = () => {
      put(el, 'left', own.box.x + 'px'); put(el, 'top', own.box.y + 'px'); put(el, 'width', own.box.w + 'px'); put(el, 'height', own.box.h + 'px');
      const cover = Math.max(own.box.w / photo.w, own.box.h / photo.h) * close;
      own.iw = photo.w * cover; own.ih = photo.h * cover;
      if (own.image) { own.image.kept_ = null; put(own.image, 'width', own.iw + 'px'); put(own.image, 'height', own.ih + 'px'); }
    };
    // What takes the place of something else on the screen comes over it softly.
    const mount = (image, small) => {
      if (small && own.whole) return;
      own.whole = !small;
      image.alt = '';
      image.draggable = false;
      const under = [...el.childNodes], scene = el.closest('.scene'), clean = () => { for (const one of under) one.remove(); };
      own.image = image;
      el.appendChild(image);
      own.state = 'here';
      lay();
      own.at(own.p || 0);
      if (under.length && scene && scene.style.visibility === 'visible' && !still()) image.animate([{opacity: 0}, {opacity: 1}], {duration: 320, easing: 'ease-out'}).finished.then(clean, clean);
      else clean();
      if (scheduled) scheduled();
    };
    // Where a large photograph cannot be had, its room shows the place on the trip's own map, like a place without one.
    // One that is only late gets the same until it comes.
    own.stand = () => { if (!own.image && !el.firstChild && own.box.w > W * 0.5 && own.box.h > H * 0.3) drawChart(el, own.box.w, own.box.h, shots[n].stop); };
    const lost = () => { own.state = 'lost'; own.stand(); };
    own.lay = lay;
    own.at = p => {
      own.p = p;
      if (!own.image) return;
      const {w, h} = own.box, {iw, ih} = own, z = move === 'push' ? 1.01 + 0.065 * p : move === 'pull' ? 1.1 - 0.08 * p : 1.01;
      // Most subjects stand in the middle, a little above it. Where the view crosses the photograph, it passes them.
      const fx = move === 'pan' ? mix(from, to, p) : 0.5, fy = 0.4;
      const x = clamp(iw * z * fx - w * fx, 0, iw * z - w), y = clamp(ih * z * fy - h * fy, 0, ih * z - h);
      put(own.image, 'transform', 'translate(' + (-x).toFixed(2) + 'px,' + (-y).toFixed(2) + 'px) scale(' + z.toFixed(4) + ')');
    };
    // A small room has the small copy until the photograph is there. A large one waits for the photograph itself: its
    // small copy would stand soft on the screen, and is taken only when the film has waited long enough (`late`).
    // A photograph that cannot be had is asked for once more, at a fresh address.
    const turn = own.turn = {};
    let small = null, given = false;
    const little = () => {
      if (own.turn !== turn || own.image || gone() || !small || !small.ok) return false;
      mount(copyOf(small), true);
      return true;
    };
    own.late = () => {
      if (own.image) return;
      given = true;
      if (!little()) own.stand();
    };
    own.load = () => {
      small = request(photo, true);
      const full = request(photo);
      own.held = full;
      if (full) full.readers++;
      if (small) small.ready.then(() => { if (given || own.iw <= SOFT) little(); });
      const none = () => {
        if (own.turn !== turn || own.image) return;
        if (!little()) lost();
        if (scheduled) scheduled();
      };
      if (!full) { if (small) small.ready.then(none); else lost(); return; }
      full.ready.then(async () => {
        if (own.turn !== turn || gone()) return;
        if (!full.ok) return fetched(photo, {total: 6000, fresh: true}).then(image => { if (own.turn === turn) mount(image); }, none);
        const image = copyOf(full);
        try { await image.decode(); } catch { /* shown as it comes */ }
        if (own.turn === turn && !gone()) mount(image);
      });
    };
    own.drop = () => { own.turn = null; if (own.held) { own.held.readers--; own.held = null; } };
    lay();
    own.load();
    return own;
  };
  let scheduled = null;

  // ---- Photographs set together: rows that fill the room exactly, each photograph near its own shape.
  const pack = (ratios, wide, tall, gap) => {
    const n = ratios.length, total = ratios.reduce((sum, a) => sum + a, 0);
    let best = null;
    for (let rows = 1; rows <= n; rows++) {
      const lines = [];
      let line = [], sum = 0, left = total;
      ratios.forEach((a, i) => {
        const share = left / (rows - lines.length);
        if (line.length && sum + a / 2 > share && lines.length < rows - 1) { lines.push(line); left -= sum; line = []; sum = 0; }
        line.push(i); sum += a;
      });
      lines.push(line);
      const heights = lines.map(one => (wide - gap * (one.length - 1)) / one.reduce((s, i) => s + ratios[i], 0));
      const f = (tall - gap * (lines.length - 1)) / heights.reduce((s, h) => s + h, 0), miss = Math.abs(Math.log(f));
      if (!best || miss < best.miss) best = {miss, lines, heights: heights.map(h => h * f)};
    }
    const boxes = [];
    let y = 0;
    best.lines.forEach((one, r) => {
      const room = wide - gap * (one.length - 1), sum = one.reduce((s, i) => s + ratios[i], 0);
      let x = 0;
      for (const i of one) { const w = room * ratios[i] / sum; boxes[i] = {x, y, w, h: best.heights[r]}; x += w + gap; }
      y += best.heights[r] + gap;
    });
    return boxes;
  };

  // ---- A scene that opens out of its pin, or folds back into it: a round photograph on the map that becomes the
  // whole screen, and the other way round. Only its place, its size and its cut change.
  const bubble = (element, p, spot) => {
    if (p >= 1) { put(element, 'transform', 'none'); put(element, 'clipPath', 'none'); return; }
    const side = Math.min(W, H), s0 = 56 / side, s = s0 * (1 / s0) ** p, q = (s - s0) / (1 - s0), c = clamp(1 - p * 1.2);
    put(element, 'transform', 'translate(' + (mix(spot[0], W / 2, q) - W / 2).toFixed(2) + 'px,' + (mix(spot[1], H / 2, q) - H / 2).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')');
    put(element, 'clipPath', 'inset(' + ((H - side) / 2 * c).toFixed(1) + 'px ' + ((W - side) / 2 * c).toFixed(1) + 'px round ' + (side / 2 * c).toFixed(1) + 'px)');
  };

  const FIELDS = ['#0c3238', '#93402b', '#1b5366', '#7a5a1d', '#4b5a30', '#663a4c'];
  const colourOf = i => FIELDS[i % FIELDS.length];
  // How near the view comes to a place that has no photograph to open.
  const OPEN = 460, FOLD = 380, CLOSE = 1.9;
  // How a scene comes over the one before it at the same place.
  const WAYS = ['cut', 'left', 'cut', 'up'];

  // ---- What each kind of scene is made of. `at(t)` draws it `t` milliseconds after it began; `rest` is a moment at
  // which it can be read whole.
  // A photograph with words beside it takes all the room they leave, up to what its shape asks for.
  const beside = (scene, block, el) => {
    const n = scene.shots[0], tall = upright(), own = shots[n].photo.w / shots[n].photo.h, free = 58 + inset('bottom');
    const least = H * 0.36, most = clamp(W / own, W * 1.2, W * 1.5);
    let cut = {x: 0, y: 0, w: Math.round(W * 0.56), h: H};
    if (tall) {
      trim(block, () => H - highOf(block) - free >= least);
      const high = Math.round(Math.max(least, Math.min(most, H - highOf(block) - free)));
      cut = {x: 0, y: scene.flip ? H - high : 0, w: W, h: high};
      if (scene.flip) block.classList.add('flip');
      block.style.setProperty('--edge', high + 'px');
    } else {
      block.style.setProperty('--edge', cut.w + 'px');
      trim(block, () => highOf(block) <= H - 48);
    }
    const one = pane(n, cut, {move: 'pan', from: 0.42, to: 0.58});
    el.insertBefore(one.el, block);
    return one;
  };
  const el_ = () => $('story-end');
  const builders = {
    flash(scene, el) {
      const each = scene.dur / scene.shots.length;
      const panes = scene.shots.map((n, k) => pane(n, {x: 0, y: 0, w: W, h: H}, {move: 'pull', close: [1.4, 1.2, 1.5][k % 3]}));
      el.append(...panes.map(one => one.el));
      return {panes, rest: each * 0.8, at(t) {
        panes.forEach((one, k) => {
          const p = t / each - k;
          put(one.el, 'visibility', (p >= 0 || !k) && (p < 1 || k === panes.length - 1) ? 'inherit' : 'hidden');
          if (p >= 0) one.at(out(clamp(p * 0.8)));
        });
      }};
    },
    title(scene, el) {
      const photo = scene.shots.length ? pane(scene.shots[0], {x: 0, y: 0, w: W, h: H},
        fills(shots[scene.shots[0]].photo) ? {} : {move: 'pan', from: 0.4, to: 0.6}) : null;
      el.style.background = FIELDS[0];
      if (photo) el.append(photo.el);
      const chart = photo ? null : drawChart(el, W, H, -1);
      const block = make('div', 'words'), kicker = make('p', 'kicker', (trip.name && !words.title.includes(trip.name) ? 'From ' + trip.name + ' · ' : '') + words.when);
      const lead = words.title.endsWith(words.where) ? words.title.slice(0, -words.where.length).trim() : '', line = brief(trip.line);
      const room = W - 44, high = H * (upright() ? 0.34 : 0.4);
      block.appendChild(kicker);
      const first = lead ? rising(block, 'lead', fit(lead, room, high * 0.4, upright() ? 46 : 34, 22), 'word') : null;
      const main = rising(block, 'main', fit(lead ? words.where : words.title, room, high, upright() ? 128 : 84, 30, {leading: 0.98}), 'letter');
      const said = line ? make('p', 'said', quoted(line)) : null;
      if (said) block.appendChild(said);
      el.appendChild(block);
      trim(block, below(block));
      shadeFor(el, block, photo ? '' : FIELDS[0]);
      return {panes: photo ? [photo] : [], rest: 1500, at(t) {
        if (photo) photo.at(t / scene.dur); else put(chart, 'transform', 'scale(' + (1 + 0.05 * t / scene.dur).toFixed(4) + ')');
        shown(kicker, part(t, 60, 340));
        if (first) first.at(t - 60);
        main.at(t - (first ? 150 : 60));
        if (said) shown(said, part(t, 330, 340));
      }};
    },
    globe(scene, el) {
      const canvas = canvasOf(), pen = canvas.getContext('2d'), scale = Math.min(2, devicePixelRatio || 1);
      canvas.width = W * scale; canvas.height = H * scale;
      el.appendChild(canvas);
      const rings = globeRings(), target = views.whole(), lon = (target.x + target.w / 2) * 360 - 180;
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (target.y + target.h / 2)))) * 180 / Math.PI;
      const small = Math.min(W, H) * 0.41, large = W / (target.w * 2 * Math.PI * Math.cos(lat * Math.PI / 180));
      return {panes: [], rest: 900, under: true, at(t) {
        const turn = inOut(part(t, 0, 780)), dive = part(t, 600, 730), q = dive * dive * (3 - 2 * dive);
        globeDraw(pen, canvas, scale, rings, lon - 78 * (1 - turn), lat * mix(0.35, 1, turn), small * mix(0.9, 1, out(part(t, 0, 420))) * Math.max(1, large / small) ** q, 1 - part(q, 0.02, 0.2));
        put(el, 'opacity', (1 - part(q, 0.62, 0.36)).toFixed(3));
        // The map under it is still without its route.
        moveMap(1.08, -W * 0.04, -H * 0.0368);
        drawLine(0);
        stops.forEach((stop, i) => pinAs(i, 'dot', 0));
      }};
    },
    route(scene, el) {
      el.appendChild(make('div', 'shade map'));
      const row = make('div', 'counts'), cells = figures.map(([value, name]) => {
        const cell = make('div'), number = make('strong', '', '0');
        cell.append(number, make('span', '', name));
        row.appendChild(cell);
        return {cell, number, value, first: /^(day|place)/.test(name) ? 1 : 0};
      });
      const foot = make('div', 'words foot'), visit = words.visit ? make('p', 'visit', words.visit.replace(/\.$/, '')) : null;
      foot.appendChild(row);
      if (visit) foot.appendChild(visit);
      el.appendChild(foot);
      // The figures as they will stand decide their size: a long trip has a long number.
      for (const {number, value} of cells) number.textContent = value.toLocaleString('en-GB');
      const room = foot.clientWidth, needed = row.scrollWidth;
      if (needed > room) { row.style.gap = '14px'; const left = cells.reduce((sum, {cell}) => sum + cell.offsetWidth, 0) + 14 * (cells.length - 1); if (left > room) for (const {number} of cells) number.style.fontSize = Math.max(26, parseFloat(getComputedStyle(number).fontSize) * room / left).toFixed(1) + 'px'; }
      for (const {number, first} of cells) number.textContent = String(first);
      const long = drawing();
      return {panes: [], under: true, rest: 9999, at(t) {
        const p = last > 0 ? inOut(part(t, 200, long)) : part(t, 100, long), done = last > 0 ? reached(p) : 0;
        near([W / 2, H * 0.46], 1.08 - 0.08 * out(part(t, 0, scene.dur)), 1);
        drawLine(done);
        stops.forEach((stop, i) => pinAs(i, 'dot', i === 0 ? part(t, 60, 420) : i === last ? part(done, i - 0.2, 0.2) : part(done, i - 0.04, 0.32)));
        cells.forEach(({cell, number, value, first}, k) => {
          shown(cell, part(t, 80 + k * 60, 300));
          const text = Math.max(first, Math.round(value * (p >= 1 ? 1 : p))).toLocaleString('en-GB');
          if (number.textContent !== text) number.textContent = text;
        });
        if (visit) shown(visit, part(t, long - 200, 340));
      }};
    },
    hop(scene, el) {
      const {from, to} = scene;
      let ready_ = false;
      const face = () => { if (!ready_) { ready_ = true; dress(scene); } };
      // Without photographs the place is named where it lies, large, and the film goes on from there.
      let words_ = null, title = null, kicker = null, said = null;
      if (scene.arrive) {
        const stop = stops[to], stay = [tripLink.stay(trip, stop), stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');
        words_ = make('div', 'words foot');
        kicker = make('p', 'kicker', stay);
        if (stay) words_.appendChild(kicker);
        title = rising(words_, 'main', fit(stop.name, W - 46, H * (upright() ? 0.24 : 0.34), upright() ? 112 : 78, 26), 'letter');
        if (scene.words) { said = make('p', 'said', quoted(scene.words)); words_.appendChild(said); }
        const shade = make('div', 'shade map');
        el.append(shade, words_);
        trim(words_, () => words_.offsetTop > H * 0.5);
        shade.style.height = Math.min(H, H - words_.offsetTop + 120) + 'px';
      }
      const flight = scene.arrive ? (from < 0 ? 700 : scene.dur - (scene.words ? reading(scene.words) : 950)) : scene.dur;
      const say = t => {
        if (!words_) return;
        const begin = flight - 420;
        shown(kicker, part(t, begin + 180, 300));
        title.at(t - begin);
        if (said) shown(said, part(t, begin + 380, 360));
        put(el, 'opacity', (scenes()[scenes().indexOf(scene) + 1] || {}).arrive ? (1 - part(t, scene.dur - 160, 160)).toFixed(2) : '1');
      };
      if (from < 0) {
        return {panes: [], under: true, rest: scene.arrive ? scene.dur * 0.8 : 0, at(t) {
          face();
          const p = inOut(part(t, 0, scene.arrive ? flight + 200 : scene.dur + OPEN));
          near(spots[to], 1 + (scene.arrive ? CLOSE - 1 : 0.9) * p + (scene.arrive ? 0.06 * part(t, flight, scene.dur - flight) : 0), p * 0.8);
          drawLine(last);
          stops.forEach((stop, i) => pinAs(i, i === to ? 'face' : 'dot', i === to ? part(t, 0, 360) : 1, i === to ? !scene.arrive : t < 160));
          say(t);
        }};
      }
      return {panes: [], under: true, rest: scene.arrive ? scene.dur * 0.85 : scene.dur * 0.9, at(t) {
        face();
        const lead = scene.arrive ? 60 : 170, p = inOut(part(t, lead, flight - lead - 160)), all = legs.slice(from, to).reduce((sum, leg) => sum + leg.long, 0);
        let left = all * p, done = from;
        for (let i = from; i < to; i++) { if (left >= legs[i].long) { left -= legs[i].long; done = i + 1; } else { done = i + left / Math.max(1, legs[i].long); break; } }
        const here_ = [mix(spots[from][0], spots[to][0], p), mix(spots[from][1], spots[to][1], p)];
        if (scene.arrive) {
          // One picture of the whole trip, and the view goes from place to place over it: back a little on a long way.
          const back = Math.min(0.5, Math.hypot(spots[to][0] - spots[from][0], spots[to][1] - spots[from][1]) / W);
          near(here_, CLOSE + 0.06 * (t < flight ? 1 - p : part(t, flight, scene.dur - flight)) - back * Math.sin(Math.PI * p), 0.8);
        } else {
          const late = inOut(part(t, scene.dur - 160, OPEN));
          near(here_, 1.1 - 0.1 * Math.sin(Math.PI * p) + late * 0.5, 0.22 + late * 0.4);
        }
        drawLine(done, from);
        stops.forEach((stop, i) => {
          if (i === from || i === to) pinAs(i, 'face', i === from ? 1 : part(done, to - 0.28, 0.28), i === to && !scene.arrive);
          else if (i > from && i < to) pinAs(i, 'by', part(done, i - 0.3, 0.3));
          else pinAs(i, 'dot', i < from ? 1 : 0, false);
        });
        say(t);
      }};
    },
    name(scene, el) {
      const stop = stops[scene.stop], colour = colourOf(scene.stop), panes = [], tall = upright();
      el.style.background = colour;
      const stay = [tripLink.stay(trip, stop), stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');
      const block = make('div', 'words ' + scene.look), kicker = make('p', 'kicker', stay);
      const said = scene.words ? make('p', 'said', quoted(scene.words)) : null;
      const box = {x: 0, y: 0, w: W, h: H}, title = room => rising(block, 'main', room, 'letter');
      let name = null, extra = null;
      if (scene.look === 'between') {
        // Two photographs, and the place's name on its colour between them.
        const share = 0.355, gap = 0;
        const boxes = tall ? [{...box, h: H * share}, {...box, y: H * (1 - share) + gap, h: H * share}] : [{...box, w: W * 0.34}, {...box, x: W * 0.66, w: W * 0.34}];
        scene.shots.forEach((n, k) => panes.push(pane(n, boxes[k], {move: 'pan', from: k ? 0.62 : 0.38, to: k ? 0.44 : 0.56})));
        name = title(fit(stop.name, tall ? W - 46 : W * 0.32 - 30, H * (tall ? 0.18 : 0.4), tall ? 120 : 72, 24));
        extra = t => panes.forEach((one, k) => {
          const p = (1 - out(part(t, k * 60, 900))) * 0.24;
          put(one.el, 'transform', p ? (tall ? 'translateX(' + ((k ? 1 : -1) * p * W).toFixed(1) + 'px)' : 'translateY(' + ((k ? 1 : -1) * p * H).toFixed(1) + 'px)') : 'none');
        });
      } else if (scene.look === 'page') {
        // One wide photograph, whole enough to be itself, and the name on the place's colour beside it.
        name = title(fit(stop.name, tall ? W - 46 : W * 0.44 - 52, H * (tall ? 0.22 : 0.4), tall ? 132 : 72, 26));
      } else {
        if (scene.shots.length) {
          panes.push(pane(scene.shots[0], box));
        }
        name = title(fit(stop.name, W - 46, H * (tall ? 0.34 : 0.42), tall ? 138 : 92, 28));
      }
      // Without a photograph the place stands on the trip's own map, in the place's colour.
      const chart = scene.look === 'field' ? drawChart(el, W, H, scene.stop) : null;
      el.append(...panes.map(one => one.el));
      if (stay) block.prepend(kicker);
      if (said) block.appendChild(said);
      el.appendChild(block);
      if (scene.look === 'page') {
        panes.push(beside(scene, block, el));
      } else if (scene.look !== 'between') trim(block, below(block));
      if (scene.look === 'full' || scene.look === 'field') shadeFor(el, block, scene.look === 'field' ? colour : '');
      return {panes, rest: Math.min(scene.dur - 100, 1700), at(t) {
        panes.forEach(one => one.at(t / scene.dur));
        if (extra) extra(t);
        if (chart) put(chart, 'transform', 'scale(' + (1 + 0.07 * t / scene.dur).toFixed(4) + ')');
        name.at(t - 200);
        shown(kicker, part(t, 380, 300));
        if (said) shown(said, part(t, 480, 380));
      }};
    },
    shot(scene, el, index) {
      const colour = colourOf(scene.stop), tall = upright(), panes = [], line = scene.words;
      el.style.background = colour;
      let extra = null;
      if (scene.look === 'stack') {
        const count = scene.shots.length, gap = 4, each = ((tall ? H : W) - gap * (count - 1)) / count;
        scene.shots.forEach((n, k) => panes.push(pane(n, tall ? {x: 0, y: k * (each + gap), w: W, h: each} : {x: k * (each + gap), y: 0, w: each, h: H},
          count > 2 ? {} : {move: 'pan', from: k % 2 ? 0.62 : 0.38, to: k % 2 ? 0.46 : 0.54})));
        extra = t => panes.forEach((one, k) => {
          const p = 1 - out(part(t, k * 110, 520)), far = (k % 2 ? 1 : -1) * p * 100;
          put(one.el, 'transform', p ? (tall ? 'translateX(' + far.toFixed(2) + '%)' : 'translateY(' + far.toFixed(2) + '%)') : 'none');
        });
      } else if (scene.look === 'tiles') {
        const edge = 10, top = tall ? Math.max(58, inset('top') + 50) : 14, boxes = pack(scene.shots.map(n => clamp(shots[n].photo.w / shots[n].photo.h, 0.6, 1.9)), W - 2 * edge, H - top - (tall ? 26 : 14), 7);
        scene.shots.forEach((n, k) => panes.push(pane(n, {...boxes[k], x: boxes[k].x + edge, y: boxes[k].y + top})));
        el.classList.add('tiled');
        extra = t => panes.forEach((one, k) => {
          const p = part(t, k * 85, 620), s = spring(p);
          put(one.el, 'opacity', part(t, k * 85, 120).toFixed(2));
          put(one.el, 'transform', p >= 1 ? 'none' : 'translateY(' + ((1 - s) * 60).toFixed(1) + 'px) scale(' + (0.72 + 0.28 * s).toFixed(4) + ')');
        });
      } else if (scene.look !== 'page') {
        const side = index % 2;
        panes.push(pane(scene.shots[0], {x: 0, y: 0, w: W, h: H}, scene.look === 'pan' ? {move: 'pan', from: side ? 0.68 : 0.32, to: side ? 0.4 : 0.6} : {}));
      }
      el.append(...panes.map(one => one.el));
      let said = null, who = null;
      if (line) {
        const sided = scene.look === 'page', block = make('div', 'words told ' + scene.look);
        who = make('p', 'kicker', [trip.name, stops[scene.stop].name].filter(Boolean).join('\u00a0· '));
        block.appendChild(who);
        said = rising(block, 'said', sided ? fit(line, tall ? W - 48 : W * 0.42 - 52, H * (tall ? 0.3 : 0.62), tall ? 46 : 32, 18, {weight: 500, leading: 1.14})
          : fit(line, W - 48, H * (tall ? 0.34 : 0.62), tall ? 40 : 32, 18, {weight: 500, leading: 1.14}), 'word', {step: 40, ms: 480});
        el.appendChild(block);
        if (sided) panes.push(beside(scene, block, el)); else { trim(block, below(block)); shadeFor(el, block); }
      }
      return {panes, rest: Math.min(scene.dur - 80, 1500), at(t) {
        panes.forEach(one => one.at(clamp(t / scene.dur)));
        if (extra) extra(t);
        if (said) { said.at(t - 160); shown(who, part(t, 160, 300)); }
      }};
    },
    end(scene, el) {
      // Every photograph flies out of its pin into one picture. The route is one of its tiles.
      const board = $('story-mosaic'), card = $('story-card'), panel = $('story-actions');
      board.replaceChildren();
      for (const part_ of [card, panel]) put(part_, 'transform', 'none');
      const rect = board.getBoundingClientRect(), ours = story.getBoundingClientRect(), wide = rect.width, tall = rect.height, gap = 5;
      const list = shots.map((shot, n) => n), middle = Math.floor((list.length + 1) / 2);
      const ratios = list.map(n => clamp(shots[n].photo.w / shots[n].photo.h, 0.62, 1.8));
      ratios.splice(middle, 0, list.length ? 1 : wide / tall);
      const boxes = pack(ratios, wide, tall, gap), tiles = [], heavy = [];
      const chart = make('div', 'piece chart'), mapBox = boxes.splice(middle, 1)[0];
      Object.assign(chart.style, {left: mapBox.x + 'px', top: mapBox.y + 'px', width: mapBox.w + 'px', height: mapBox.h + 'px'});
      drawChart(chart, mapBox.w, mapBox.h);
      board.appendChild(chart);
      list.forEach((n, k) => {
        const box = boxes[k], tile = make('div', 'piece');
        Object.assign(tile.style, {left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px', background: colourOf(shots[n].stop)});
        board.appendChild(tile);
        tiles.push({tile, box, stop: shots[n].stop});
        // The small copy is enough for a small tile. A large one takes the photograph itself.
        const {photo} = shots[n], large = Math.max(box.w, box.h) > 190 && list.length < 10;
        const show = (item, small) => {
          if (!item) return;
          item.readers++;
          item.ready.then(() => {
            item.readers--;
            if (gone() || !tile.isConnected) return;
            if (!item.ok) { if (small && !large) heavy.push([photo, show]), lane(); return; }
            const image = copyOf(item);
            image.alt = '';
            if (tile.firstChild && tile.firstChild.naturalWidth > image.naturalWidth) return;
            tile.replaceChildren(image);
          });
        };
        // A tile as wide as the screen waits for the photograph itself, which the film has just shown.
        const wide_ = box.w > SOFT, full = large || wide_ ? request(photo) : null;
        if (photo.small && !wide_) show(request(photo, true), true);
        if (full) { show(full); if (wide_ && photo.small) full.ready.then(() => { if (!full.ok) show(request(photo, true), true); }); }
        else if (!photo.small) heavy.push([photo, show]);
      });
      // Without small copies the photographs themselves are asked for, three at a time.
      const lane = async () => { while (heavy.length && tiles.length && tiles[0].tile.isConnected && !gone()) { const [photo, show] = heavy.shift(), item = request(photo); show(item); if (item) await item.ready; } };
      for (let k = 0; k < 3; k++) lane();
      const texts = [...card.querySelectorAll('.late')], buttons = [...panel.children].filter(one => !one.hidden);
      const left = rect.left - ours.left, top = rect.top - ours.top, step = Math.min(40, 420 / Math.max(1, tiles.length)), ground = $('story-ground');
      story.classList.toggle('scrolls', el_().scrollHeight > el_().clientHeight + 2);
      return {panes: [], under: true, rest: 9999, at(t) {
        const from = Math.max(0, scene.from), back = inOut(part(t, 60, 740));
        near(spots[from], mix(shots.length ? 2.1 : CLOSE + 0.06, 1, back), mix(shots.length ? 0.75 : 0.8, 0, back));
        drawLine(last);
        const gone_ = part(t, 900, 400);
        stops.forEach((stop, i) => pinAs(i, 'dot', 1, back > 0.7));
        put(ground, 'opacity', gone_.toFixed(3));
        const come = out(part(t, 860, 500));
        put(chart, 'opacity', come.toFixed(3));
        put(chart, 'transform', come >= 1 ? 'none' : 'scale(' + mix(1.7, 1, come).toFixed(4) + ')');
        tiles.forEach(({tile, box, stop}, k) => {
          const p = part(t, 560 + k * step, 700), s = spring(p), spot = seen(stop);
          if (p >= 1) { put(tile, 'transform', 'none'); put(tile, 'opacity', '1'); return; }
          const size = mix(Math.min(1, 26 / box.w), 1, s), x = mix(spot[0] - left - box.x - box.w / 2, 0, s), y = mix(spot[1] - top - box.y - box.h / 2, 0, s);
          put(tile, 'opacity', p > 0 ? '1' : '0');
          put(tile, 'transform', 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + size.toFixed(4) + ')');
        });
        texts.forEach((one, k) => shown(one, part(t, 1180 + k * 80, 380), 16));
        buttons.forEach((one, k) => { shown(one, part(t, 1700 + k * 60, 380), 20); });
        put(panel, 'visibility', t > 1650 ? 'inherit' : 'hidden');
      }};
    }
  };

  // The trip's own land with its route, drawn: a tile of the last picture, and the ground of a screen that has no
  // photograph. `centre` is the place it stands closer to; without one it is the whole trip.
  const drawChart = (parent, wide, tall, centre) => {
    const ground = centre !== undefined, one = ground && centre >= 0;
    const svg = draw_('svg', {class: ground ? 'chart ground' : 'chart', width: wide, height: tall, viewBox: '0 0 ' + wide.toFixed(1) + ' ' + tall.toFixed(1)}, parent);
    const xs = at.map(p => p[0]), ys = at.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const all = Math.min(wide * 0.6 / Math.max(w, 2.6 / 360), tall * (ground ? 0.44 : 0.62) / Math.max(h, 2.6 / 360)), scale = one ? Math.min(all * 2, wide / (1.6 / 360)) : all;
    const mid = one ? at[centre] : [x0 + w / 2, y0 + h / 2], high = tall * (ground ? 0.36 : 0.5);
    const x = v => wide / 2 + (v - mid[0]) * scale, y = v => high + (v - mid[1]) * scale, k = scale / UNIT;
    if (shapes) {
      for (const shift of page.wraps ? [-UNIT, 0, UNIT] : [0]) {
        const lands = draw_('g', {transform: 'matrix(' + [k, 0, 0, k, x(shift / UNIT), y(0)].join(' ') + ')'}, svg);
        for (const code in shapes) draw_('path', {class: here.has(code) ? 'land here' : 'land', d: shapes[code], 'vector-effect': 'non-scaling-stroke'}, lands);
      }
    }
    const dots = at.map(p => [x(p[0]), y(p[1])]), crowd = dots.length > 12;
    dots.slice(1).forEach((b, i) => draw_('path', {class: 'way', d: legOf(dots[i], b).d}, svg));
    dots.forEach(([cx, cy], i) => draw_('circle', {class: i === centre ? 'stop now' : 'stop', cx, cy, r: i === centre ? 11 : crowd ? 2.6 : ground ? 5 : 4}, svg));
    return svg;
  };

  // ---- The globe: the site's country shapes on a ball.
  let rings = null;
  const globeRings = () => rings || (rings = Object.keys(atlas.paths).map(code => ({code, rings: atlas.paths[code].split(/[Mm]/).filter(Boolean).map(ring =>
    (ring.match(/-?[0-9.]+,-?[0-9.]+/g) || []).map(pair => {
      const [x, y] = pair.split(',').map(Number), lon = (x * 360 / atlas.width - 180) * Math.PI / 180, lat = (84 - y * 142 / atlas.height) * Math.PI / 180;
      return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
    }))})));
  const globeDraw = (pen, canvas, scale, lands, lon, lat, radius, glow) => {
    const cx = canvas.width / 2, cy = canvas.height / 2, r = radius * scale, a = lon * Math.PI / 180, b = lat * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = '#071c21';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    if (glow > 0) {
      const light = pen.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.22);
      light.addColorStop(0, 'rgba(169,221,208,' + (0.3 * glow).toFixed(3) + ')');
      light.addColorStop(1, 'rgba(169,221,208,0)');
      pen.fillStyle = light;
      pen.fillRect(0, 0, canvas.width, canvas.height);
    }
    const sea = pen.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r);
    sea.addColorStop(0, '#1d5a63'); sea.addColorStop(1, '#0b2f37');
    pen.fillStyle = sea;
    pen.beginPath(); pen.arc(cx, cy, r, 0, 7); pen.fill();
    pen.lineWidth = scale * 0.7;
    pen.lineJoin = 'round';
    const paint = only => {
      pen.fillStyle = only ? '#d55d45' : '#3f8a7f';
      pen.strokeStyle = only ? '#ffd9cf' : '#0b2f37';
      pen.beginPath();
      for (const country of lands) {
        if (here.has(country.code) !== only) continue;
        for (const ring of country.rings) {
          let any = false;
          const line = ring.map(([x, y, z]) => {
            const u = x * ca + y * sa, across = -x * sa + y * ca, front = u * cb + z * sb, up = z * cb - u * sb;
            if (front >= 0) { any = true; return [across, up]; }
            // Behind the ball: kept on its edge.
            const d = Math.hypot(across, up) || 1;
            return [across / d, up / d];
          });
          if (!any) continue;
          line.forEach(([x, y], n) => { const px = cx + x * r, py = cy - y * r; if (n) pen.lineTo(px, py); else pen.moveTo(px, py); });
          pen.closePath();
        }
      }
      pen.fill(); pen.stroke();
    };
    paint(false); paint(true);
  };

  // ---- The film on screen.
  let film = null, base = null, T = 0, open_ = false, paused = false, held = false, waited = 0, frameAsked = 0, before = 0, opener = null, told = '';
  const live = new Map();
  const scenes = () => film.scenes;
  const indexAt = t => { let k = 0; while (k + 1 < scenes().length && scenes()[k + 1].start <= t) k++; return k; };
  const build = k => {
    const scene = scenes()[k];
    if (!scene) return null;
    if (live.has(k)) return live.get(k);
    const el = make('section', 'scene is-' + scene.kind);
    if (scene.kind === 'end') { $('story-end').hidden = false; $('story-end').scrollTop = 0; } else scenery.appendChild(el);
    put(el, 'visibility', 'hidden');
    const made = builders[scene.kind](scene, el, k);
    made.el = el;
    put(el, 'zIndex', String(k + 1));
    live.set(k, made);
    if (made.rest !== undefined && !made.under) made.at(0);
    return made;
  };
  const drop = k => {
    const made = live.get(k);
    if (!made) return;
    for (const one of made.panes) one.drop();
    made.el.remove();
    if (scenes()[k] && scenes()[k].kind === 'end') $('story-end').hidden = true;
    live.delete(k);
  };
  const isMap = scene => scene && ['globe', 'route', 'hop', 'end'].includes(scene.kind);
  const viewFor = k => {
    const scene = scenes()[k];
    return scene.kind === 'hop' && scene.from >= 0 && !scene.arrive ? ['hop ' + scene.from + ' ' + scene.to, () => views.hop(scene.from, scene.to)] : ['whole', views.whole];
  };
  // A scene can be shown when each of its photographs is there, large or small, or cannot be had.
  const ready = k => { const made = build(k); return made.panes.every(one => one.state !== 'waiting'); };
  const empty = k => { const made = live.get(k), scene = scenes()[k]; return scene.kind === 'shot' && !scene.words && made.panes.length > 0 && made.panes.every(one => one.state === 'lost'); };
  let mapOf = null, flown = false, homeless = false;
  flying = () => open_ && flown;
  const render = () => {
    const k = indexAt(T), scene = scenes()[k], t = T - scene.start, calm = still(), made = build(k), prior = scenes()[k - 1];
    const covered = !isMap(scene);
    // The map is set for the next flight while a photograph covers it.
    let map = k;
    if (covered) {
      const opening = prior && isMap(prior) && !calm && t < OPEN;
      if (opening) map = k - 1;
      else { map = k + 1; while (map < scenes().length && !isMap(scenes()[map])) map++; }
      if (!opening && map < scenes().length) dress(scenes()[map]);
    }
    setFrame(...viewFor(Math.min(map, scenes().length - 1)));
    // Which of the two maps a flight is on is settled before it is seen.
    const seenMap = scene.kind === 'globe' ? t > 900 : !covered || (prior && isMap(prior) && !calm && t < OPEN);
    if (!seenMap || (!covered && scene !== mapOf)) reveal();
    mapOf = covered ? mapOf : scene;
    flown = seenMap && running() && t > 400;
    const show = new Set([k]);
    let leaving = -1, base_ = -1;
    if (!calm && covered && prior) {
      if (isMap(prior) && t < OPEN) base_ = k - 1;
      else if (!isMap(prior) && t < 520) leaving = k - 1;
    }
    if (!calm && !covered && prior && !isMap(prior) && t < FOLD) leaving = k - 1;
    // Under a scene that opens, the map goes on from where the flight ended.
    if (base_ >= 0) { build(base_).at(T - scenes()[base_].start); show.add(base_); }
    made.at(calm ? made.rest : t);
    if (covered) {
      const opens = !calm && base_ >= 0 && scene.kind === 'name';
      if (opens) bubble(made.el, out(part(t, 0, OPEN)) * 0.94 + part(t, 0, OPEN) * 0.06, seen(scene.stop));
      else if (!calm && leaving >= 0) enter(made.el, k, t);
      else { put(made.el, 'transform', 'none'); put(made.el, 'clipPath', 'none'); }
    }
    if (leaving >= 0) {
      const old = build(leaving), from = scenes()[leaving];
      old.at(from.dur + (covered ? Math.min(t, 520) * 0.4 : 0));
      if (!covered) {
        const p = 1 - inOut(part(t, 0, FOLD)), stop = from.stop;
        bubble(old.el, p * 0.999, scene.kind === 'globe' ? [W / 2, H / 2] : seen(stop === undefined ? 0 : stop));
        put(old.el, 'opacity', (scene.kind === 'globe' ? part(p, 0.04, 0.1) : 1).toFixed(2));
      } else { put(old.el, 'transform', 'none'); put(old.el, 'clipPath', 'none'); put(old.el, 'opacity', '1'); }
      // What folds away into the globe is over it.
      put(old.el, 'zIndex', String(covered ? leaving + 1 : k + 2));
      show.add(leaving);
    }
    if (scene.kind !== 'globe' && !scene.arrive) put(made.el, 'opacity', '1');
    put(made.el, 'zIndex', String(k + 1));
    for (const [n, one] of live) put(one.el, 'visibility', show.has(n) ? 'visible' : 'hidden');
    // Behind the photographs the map is covered, not hidden: a browser does not refresh what is hidden, and shows
    // the old, unfinished picture for a moment when it comes back.
    const shut = covered && base_ < 0;
    if (shut) put($('story-ground'), 'opacity', '1');
    put($('story-ground'), 'visibility', shut || scene.kind === 'end' ? 'visible' : 'hidden');
    put($('story-end'), 'visibility', scene.kind === 'end' ? 'visible' : 'hidden');
    story.classList.toggle('is-end', scene.kind === 'end');
    story.classList.toggle('is-map', !covered);
    // What comes next is made ready; what is past goes.
    for (const n of [k + 1, k + 2]) if (scenes()[n]) build(n);
    for (const n of [...live.keys()]) if (n < k - 2 || n > k + 3) drop(n);
    if (fedAt !== k) feed(scenes(), k);
    // Nothing comes after the last picture. Whoever stood on a control that goes stands on the first action once
    // that is there.
    const on = document.activeElement, over = T >= film.long;
    if (scene.kind === 'end' && on === $('story-next')) { homeless = true; $('story-close').focus({preventScroll: true}); }
    if (over && (on === $('story-hold') || (homeless && on === $('story-close')))) $('story-all').focus({preventScroll: true});
    if (over || scene.kind !== 'end') homeless = false;
    $('story-next').hidden = scene.kind === 'end';
    $('story-hold').hidden = over;
    bars();
    speak(k);
  };
  // At the same place one photograph follows another on the beat: a cut that lands, or a sweep.
  const enter = (el, k, t) => {
    const scene = scenes()[k], way = scene.kind === 'title' || scene.look === 'stack' ? 'cut' : scene.look === 'page' || scene.look === 'tiles' ? 'up' : WAYS[k % WAYS.length];
    const p = out(part(t, 0, 460));
    put(el, 'transform', way !== 'cut' || p >= 1 || scene.look === 'stack' ? 'none' : 'scale(' + mix(1.09, 1, p).toFixed(4) + ')');
    put(el, 'clipPath', way === 'cut' || p >= 1 ? 'none' : way === 'left' ? 'inset(0 0 0 ' + ((1 - p) * 100).toFixed(2) + '%)' : 'inset(' + ((1 - p) * 100).toFixed(2) + '% 0 0 0)');
    if (scene.look === 'stack') put(el, 'background', 'transparent');
  };

  // ---- Where the film is: one thin line, a part for each place.
  let marks = [];
  const buildBars = () => {
    const starts = scenes().filter((scene, k) => k === 0 || isPlace(scene) || scene.kind === 'end').map(scene => scene.start);
    const cut = starts.length > 14 ? [0] : starts;
    $('story-bars').replaceChildren();
    marks = cut.map((from, i) => {
      const bar = make('span'), fill = make('i'), to = cut[i + 1] ?? film.long;
      bar.style.flexGrow = to - from;
      bar.appendChild(fill);
      $('story-bars').appendChild(bar);
      return {fill, from, to};
    });
  };
  const bars = () => { for (const {fill, from, to} of marks) put(fill, 'transform', 'scaleX(' + part(T, from, to - from).toFixed(4) + ')'); };
  // Said once for each scene, for whoever hears the film.
  const speak = k => {
    const scene = scenes()[k], stop = scene.stop === undefined ? null : stops[scene.stop];
    const text = scene.kind === 'title' || scene.kind === 'flash' ? words.title + '. ' + words.when + '. ' + brief(trip.line)
      : scene.kind === 'route' ? figures.map(([value, name]) => value + ' ' + name).join(', ') + '. ' + words.visit
      : isPlace(scene) ? [stop.name, tripLink.stay(trip, stop), stop.first ? 'First time here' : '', scene.words].filter(Boolean).join('. ')
      : scene.kind === 'shot' ? (scene.shots.length > 1 ? scene.shots.length + ' photos' : 'Photo ' + (shotsAt[scene.stop].indexOf(scene.shots[0]) + 1) + ' of ' + shotsAt[scene.stop].length) + ', ' + stop.name + (scene.words ? '. ' + scene.words : '')
      : scene.kind === 'end' ? 'The end. ' + words.title + '.' : '';
    if (text && text !== told) { told = text; $('story-status').textContent = text; }
  };

  // ---- The clock.
  const running = () => open_ && !paused && !held && T < film.long;
  const ask = () => { if (!frameAsked && running()) { before = 0; frameAsked = requestAnimationFrame(tick); } };
  const tick = now => {
    frameAsked = 0;
    if (!running() || gone()) return;
    const passed = before ? Math.min(120, now - before) : 0, k = indexAt(T);
    before = now;
    // A photograph still on its way is waited for on the screen before it, not on an empty or a soft one.
    if (entering) {
      if (!ready(k) && waited < patience(k)) { waited += passed; $('story-wait').hidden = waited < 700; frameAsked = requestAnimationFrame(tick); return; }
      entered();
    }
    let next = Math.min(film.long, T + passed);
    const ahead = indexAt(next);
    if (ahead !== k && !ready(ahead) && waited < patience(ahead)) {
      waited += passed;
      next = T;
      $('story-wait').hidden = waited < 700;
    } else if (ahead !== k) {
      arrive(ahead);
      if (empty(ahead)) next = Math.min(film.long, scenes()[ahead].start + scenes()[ahead].dur);
    }
    T = next;
    render();
    if (running()) frameAsked = requestAnimationFrame(tick);
  };
  // A moment that was chosen, and not come to by playing, may ask for a photograph that is not there yet.
  let entering = false, delayed = 0;
  // The film waits two and a half seconds for a photograph, and less once it has waited often. Its title waits half
  // a second: it begins on the trip's map, and the photograph comes when it is there.
  const patience = k => scenes()[k].kind === 'title' ? 500 : delayed > 6000 ? 700 : 2500;
  // The waiting is over: whatever did not come has its small copy, or the map.
  const arrive = k => {
    for (const one of build(k).panes) if (one.state === 'waiting') { if (scenes()[k].kind === 'title') one.stand(); else one.late(); }
    delayed += waited;
    waited = 0;
    $('story-wait').hidden = true;
  };
  const entered = () => { entering = false; arrive(indexAt(T)); };
  // Something changed while nothing moves: the screen is drawn again where it stands.
  scheduled = () => {
    if (!open_ || running() || gone()) return;
    requestAnimationFrame(() => {
      if (!open_ || gone()) return;
      if (entering && ready(indexAt(T))) entered();
      if (!entering || !shownOnce) render();
    });
  };
  let shownOnce = false, taught = false;
  // Everything that says whether the film plays is said here.
  const playing = on => {
    paused = !on;
    story.classList.toggle('paused', paused);
    $('story-pause').textContent = paused ? 'Play' : 'Pause';
    $('story-hold').setAttribute('aria-label', paused ? 'Play' : 'Pause');
  };
  const pause = on => {
    if (T >= film.long) return;
    playing(!on);
    // The first time, how to move about is said in a line. It goes when the film goes on.
    $('story-hint').hidden = !on || taught;
    if (!on) taught = true;
    if (!entering) render();
    ask();
  };
  const seek = t => {
    T = clamp(t, 0, film.long);
    waited = 0;
    entering = !ready(indexAt(T));
    $('story-wait').hidden = true;
    // The screen that is there stays until the one that was asked for can be shown.
    if (!entering || !shownOnce) render();
    shownOnce = true;
    ask();
  };
  // A pause stands on a moment at which the screen can be read, and the film goes on from that moment.
  const goTo = scene => { const made = build(scenes().indexOf(scene)); seek(scene.start + (paused ? clamp(made.rest || 0, 0, scene.dur - 1) : 0)); };
  // A tap goes from one thing to look at to the next; flights are not stopped at.
  const steps = () => scenes().filter(scene => ['title', 'route', 'name', 'shot', 'end'].includes(scene.kind) || scene.arrive);
  const step = by => {
    const k = indexAt(T), scene = scenes()[k];
    if (by > 0) { const next = steps().find(one => one.start > scene.start); if (next) goTo(next); return; }
    const past = steps().filter(one => one.start < scene.start);
    goTo(past.length ? past[past.length - 1] : scenes()[0]);
  };
  const leap = by => {
    const list = scenes().filter(isPlace), scene = scenes()[indexAt(T)], now = scene.start;
    if (by > 0) { const next = list.find(one => one.start > now) || scenes()[scenes().length - 1]; if (next.start > now) goTo(next); return; }
    // Back from inside a place is the place before it; back from a flight, or from the end, is the place just left.
    const past = list.filter(one => one.start <= now);
    if (isPlace(scene) || scene.kind === 'shot') past.pop();
    goTo(past.length ? past[past.length - 1] : scenes()[0]);
  };

  // ---- Opening and closing.
  const clear = () => {
    for (const k of [...live.keys()]) drop(k);
    scenery.replaceChildren();
    frame = null;
  };
  const stageUp = () => {
    measure();
    buildLand();
    buildRoute();
    buildApple();
    buildBars();
  };
  // The photographs are fetched in the order of the film, a few at a time, and the next ones are always asked for
  // before they are needed. One that does not answer does not keep the others waiting.
  const AHEAD = 5, LANES = 3, onTheWay = new Map();
  let fedAt = -1;
  const feed = (list, k, most = AHEAD) => {
    if (!list[k]) return;
    fedAt = k;
    // On the last screen, those of the opening: the film may be played again.
    const coming = list[k].kind === 'end' ? list : list.slice(k), order = coming.flatMap(scene => scene.shots);
    // The film can begin without its first cuts, and not without its title.
    if (titleShot >= 0 && coming[0].kind === 'flash') order.unshift(titleShot);
    const want = [...new Set(order)].slice(0, most), now = performance.now();
    for (const [n, one] of [...onTheWay]) if (!want.includes(n)) { one.item.readers--; onTheWay.delete(n); }
    let busy = [...onTheWay.values()].filter(({item, since}) => !item.done && now - since < 4000).length;
    for (const n of want) {
      if (onTheWay.has(n)) continue;
      if (busy >= LANES) break;
      const item = request(shots[n].photo);
      if (!item) continue;
      item.readers++;
      onTheWay.set(n, {item, since: now});
      if (item.done) continue;
      busy++;
      // When it has come, or has not answered for a while, the next one is asked for.
      const more = () => { if (fedAt >= 0 && !gone()) feed(open_ ? film.scenes : list, fedAt, open_ ? AHEAD : most); };
      item.ready.then(more);
      setTimeout(() => { if (!item.done && onTheWay.has(n)) more(); }, 4100);
    }
  };
  const letGo = () => { for (const {item} of onTheWay.values()) item.readers--; onTheWay.clear(); fedAt = -1; };
  // The first cuts are only shown when they are there: a film never waits for its opening.
  const beginning = () => scenes()[0].kind === 'flash' && scenes()[0].shots.some(n => { const one = onTheWay.get(n); return !one || !one.item.ok; }) ? scenes()[0].dur : 0;
  let asked = null;
  const chapter = ({stop, shot}) => scenes().find(scene => shot >= 0 ? scene.shots.includes(shot) && ['name', 'shot'].includes(scene.kind) : isPlace(scene) && scene.stop === stop);
  const open = (from, {stop = -1, shot = -1} = {}) => {
    if (!stops.length || gone()) return;
    opener = from || null;
    story.hidden = false;
    story.className = '';
    measure();
    base = programme();
    film = base;
    asked = null;
    let start = -1;
    if (stop >= 0) {
      if (!chapter({stop, shot})) { asked = {stop, shot}; film = programme(asked); }
      const scene = chapter({stop, shot}) || chapter({stop, shot: -1});
      if (scene) start = scene.start + (scene.kind === 'name' ? OPEN : 0);
    }
    if (start < 0) start = beginning();
    // The programme may be another than the one its first photographs were asked for by.
    fedAt = -1;
    delayed = 0;
    held = shownOnce = false;
    told = '';
    waited = 0;
    T = start;
    open_ = true;
    playing(true);
    $('story-hint').hidden = true;
    page.enter(close, 'body > header, main, #to-map, #viewer, body > footer');
    stageUp();
    seek(start);
    $('story-close').focus();
  };
  function close() {
    open_ = false;
    cancelAnimationFrame(frameAsked);
    frameAsked = 0;
    clear();
    lostApple();
    letGo();
    for (const face of faces) { face.mark.replaceChildren(); face.shot = undefined; face.state = null; }
    $('story-mosaic').replaceChildren();
    hands.clear();
    press = null;
    story.hidden = true;
    if (!page.returning() && !gone() && opener) opener.focus({preventScroll: true});
    if (page.closed) page.closed();
  }

  // ---- The hand: a tap at the sides steps, in the middle it pauses; a swipe goes from place to place; a finger
  // that rests holds the film.
  const hands = new Set();
  let press = null, spent = 0;
  const middle = () => { if (T >= film.long) return; pause(!paused); };
  const zones = {'story-back': () => step(-1), 'story-hold': middle, 'story-next': () => step(1)};
  // A key, a switch or VoiceOver presses a part of the screen as a button; the press a finger's tap also makes says nothing more.
  for (const id in zones) $(id).onclick = event => { if (event.detail > 0 && Date.now() - spent < 700) return; zones[id](); };
  story.addEventListener('pointerdown', event => {
    const zone = event.target.closest('.zone');
    if (!zone) return;
    hands.add(event.pointerId);
    held = true;
    press = hands.size > 1 ? null : {id: event.pointerId, x: event.clientX, y: event.clientY, began: Date.now(), zone: zone.id};
    try { zone.setPointerCapture(event.pointerId); } catch { /* followed without it */ }
  });
  const lift = event => {
    if (!hands.delete(event.pointerId)) return;
    const mine = press && press.id === event.pointerId && event.type === 'pointerup' ? press : null;
    if (press && press.id === event.pointerId) press = null;
    if (hands.size) return;
    held = false;
    spent = Date.now();
    if (mine) {
      const dx = event.clientX - mine.x, dy = event.clientY - mine.y;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) leap(dx < 0 ? 1 : -1);
      else if (Date.now() - mine.began < 300 && Math.hypot(dx, dy) < 14) zones[mine.zone]();
    }
    ask();
  };
  story.addEventListener('pointerup', lift);
  story.addEventListener('pointercancel', lift);
  const release = () => { if (!held) return; hands.clear(); press = null; held = false; ask(); };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden && open_ && !paused) pause(true); });
  $('story-close').onclick = () => page.leave();
  $('story-pause').onclick = middle;
  $('story-again').onclick = () => {
    if (film !== base) { clear(); fedAt = -1; film = base; asked = null; buildBars(); }
    told = '';
    playing(true);
    delayed = 0;
    seek(beginning());
    $('story-close').focus();
  };
  const key = event => {
    if (!open_) return false;
    if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
    else if (event.key === ' ' && !event.target.closest('button, a')) { event.preventDefault(); middle(); }
    else return false;
    return true;
  };
  // A screen that turns, or text made larger, is laid out again at the same moment of the film.
  let turning = null;
  const relay = () => {
    if (!open_ || !measure()) return;
    const scene = scenes()[indexAt(T)], share = (T - scene.start) / scene.dur, ended = T >= film.long, stop = scene.stop, shot = scene.shots[0];
    clear();
    fedAt = -1;
    base = programme();
    film = asked ? programme(asked) : base;
    const same = scenes().find(one => one.kind === scene.kind && one.stop === stop && one.to === scene.to && one.from === scene.from && (shot === undefined || one.shots.includes(shot))) ||
      (shot === undefined ? null : scenes().find(one => ['name', 'shot'].includes(one.kind) && one.shots.includes(shot))) ||
      scenes().find(one => one.stop === stop && isPlace(one)) || scenes().filter(one => isPlace(one) && one.stop <= stop).pop() || scenes()[0];
    lostApple();
    stageUp();
    T = ended ? film.long : same.start + share * same.dur;
    waited = 0;
    entering = !ready(indexAt(T));
    render();
    ask();
  };
  new ResizeObserver(() => { if (!open_) return; clearTimeout(turning); turning = setTimeout(relay, 120); }).observe(story);
  page.motion.addEventListener('change', () => { if (!open_) return; W = 0; relay(); });

  // ---- The last screen's words.
  $('story-end-title').textContent = words.title;
  $('story-end-when').textContent = words.when;
  $('story-end-line').textContent = figures.map(([value, name]) => value.toLocaleString('en-GB') + ' ' + name).join(' · ');
  $('story-end-visit').textContent = words.visit.replace(/\.$/, '');
  $('story-end-visit').hidden = !words.visit;
  $('story-all').textContent = trip.photos ? (trip.photos === 1 ? 'See the photo' : 'See all ' + trip.photos + (trip.trimmed ? ' shared photos' : ' photos')) : 'See the whole trip';
  $('story-all').onclick = () => { opener = null; page.readJournal(); };

  return {
    open, key,
    isOpen: () => open_,
    // How long the film is on this screen.
    seconds() { if (!open_) measure(); return Math.round(programme().long / 1000); },
    // Its first photographs, asked for before they are needed: the one of its title, or the first of them.
    prepare(title) { if (!open_) { measure(); feed(programme().scenes, 0, title ? 1 : AHEAD); } },
    mapLost() { if (open_) { lostApple(); render(); } },
    // Fresh addresses have come. One that could not be had is asked for again; where it is not certain that a
    // photograph is the same one, every photograph on the screen is.
    renewed(again) {
      const from = fedAt;
      letGo();
      if (!open_) { if (from >= 0) feed(programme().scenes, 0); return; }
      for (const [k, made] of [...live]) if (again || made.panes.some(one => one.state === 'lost')) drop(k);
      render();
    }
  };
};
