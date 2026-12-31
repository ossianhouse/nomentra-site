// Play the trip: the film of a shared trip.
//
// Straight cuts on a beat, from photograph to photograph, in the order of the journey. There is one map moment, near
// the beginning, and one picture of everything at the end. Two movements are the film's own: the first photograph
// opens out of its pin on the map, and the last one folds into the final picture. Everything else is a cut.
//
// Nothing is waited for. The photographs are fetched as soon as the page opens, and Play waits for the first ones. A
// photograph that has not come when its turn comes is left out: the one before it stays a little, or the film goes on
// to the next that is there. So the film never stops, never shows a stand-in, and is never longer than Play says.
//
// One clock drives everything: every scene can draw itself at any moment of its time, and playing moves the clock.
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
  const rising = (parent, className, fitted, by, {step = by === 'letter' ? 26 : 70, ms = 620, over = 520} = {}) => {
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
    const pace = Math.min(step, over / Math.max(1, pieces.length));
    return {block, long: ms + pace * pieces.length, at(t) {
      pieces.forEach((piece, n) => {
        const p = part(t, n * pace, ms);
        put(piece, 'transform', p >= 1 ? 'none' : 'translateY(' + ((1 - out(p)) * 118).toFixed(2) + '%)');
      });
    }};
  };
  // The shade under words. It rises softly above them and is full where they begin: with it the small lines have more
  // than four and a half times the light of what is behind them, on a white photograph too. Over a drawing it is the
  // drawing's own colour. Over the map it ends under the words, so that Apple's own mark stands free.
  const NIGHT = '6, 19, 26', FULL = 0.7;
  const shadeFor = (el, block, colour, over = '') => {
    const shade = make('div', 'shade'), head = over === 'head', from = block.offsetTop, to = from + block.offsetHeight;
    const soft = Math.min(130, H * 0.16), top = head ? 0 : Math.max(0, from - 10 - soft), end = head ? Math.min(H, to + 10 + soft) : H;
    const at_ = y => Math.max(0, y - top).toFixed(0) + 'px', night = a => colour ? 'color-mix(in srgb, ' + colour + ' ' + Math.round(a * 100) + '%, transparent)' : 'rgba(' + NIGHT + ', ' + a + ')';
    const full = colour ? 0.94 : FULL, stops_ = head ? [night(full) + ' 0', night(full) + ' ' + at_(to + 6), night(full * 0.45) + ' ' + at_(to + 10 + soft * 0.5), night(0) + ' 100%']
      : [night(0) + ' 0', night(full * 0.45) + ' ' + at_(from - 10 - soft * 0.5), night(full) + ' ' + at_(from - 6), ...(over ? [night(full) + ' ' + at_(to + 4), night(0.12) + ' ' + at_(to + 24), night(0.12) + ' 100%'] : [night(Math.min(0.96, full + 0.06)) + ' 100%'])];
    shade.style.top = top + 'px';
    shade.style.height = end - top + 'px';
    shade.style.background = 'linear-gradient(180deg, ' + stops_.join(', ') + ')';
    // On a wide screen it is only where the words are: the rest of the photograph, or of the map, keeps its light.
    if (!upright()) {
      const left = block.classList.contains('right'), edge = left ? W - block.offsetLeft : block.offsetLeft + block.offsetWidth, mask = 'linear-gradient(' + (left ? 270 : 90) + 'deg, #000 ' + Math.round(edge + 16) + 'px, #0000 ' + Math.round(edge + W * 0.24) + 'px)';
      shade.style.webkitMaskImage = mask;
      shade.style.maskImage = mask;
    }
    el.insertBefore(shade, block);
    return shade;
  };
  // The words as they were really laid out: while they reach the line at the top or the side of the screen, they are
  // set a little smaller.
  const highOf = block => { const list = [...block.children], end = list[list.length - 1]; return end ? end.offsetTop + end.offsetHeight - list[0].offsetTop : 0; };
  const trim = (block, fits) => {
    for (let k = 0; k < 14 && !(fits() && block.scrollWidth <= block.clientWidth + (upright() || block.classList.contains('page') ? 1 : 24)); k++) {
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
  const reading = text => clamp(500 + 230 * countWords(text), 1750, 4500);
  // A long note is read in the journal. The film says its first sentence, or as many of its words as can be read,
  // and shows that there is more.
  const brief = text => {
    if (!text || countWords(text) <= 18) return text || '';
    // It ends at a word, with one sign that it goes on.
    const cut = words_ => words_.replace(/[\s\p{P}]+$/u, '') + '…';
    const first = (text.match(/^.*?[.!?…。！？](?=\s|\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana})/u) || [''])[0];
    if (first && countWords(first) >= 3 && countWords(first) <= 18) return cut(first);
    if (unspaced(text)) return cut(segments(text.trim()).slice(0, 34).join(''));
    return cut(text.trim().split(/\s+/).slice(0, 16).join(' '));
  };
  const quoted = text => '“' + text + '”';
  const stops = trip.stops, last = stops.length - 1, lineOf = n => shots[n].photo.line || '';
  const shotsAt = stops.map((stop, i) => shots.map((shot, n) => n).filter(n => shots[n].stop === i));

  // The figures of the film are the days and the places.
  const figures = [[trip.length, 'day', 'days'], [words.places, 'place', 'places']].filter(one => one[0]);
  const named = (value, one) => value === 1 ? one[1] : one[2], figure = one => one[0].toLocaleString('en-GB') + ' ' + named(one[0], one);
  const spotOf = stop => stop.name + '|' + stop.lat + '|' + stop.lon;
  // The date of a stay, small, and whether it was the first one there. How long it was is said on the page.
  const dated = stop => [trip.day ? tripLink.span(trip, stop) : '', stop.first ? 'First time here' : ''].filter(Boolean).join(' · ');

  // ---- What only the sender's own history knows, for the film to end on: which visit this was, what was seen for the
  // first time, how many countries there have been. Only what the trip holds is said; one that holds none of it says
  // where the film came from, and no more.
  const knows = (() => {
    const lands = trip.countries.map(country => country.name), fresh = [...new Set(stops.filter(stop => stop.first).map(stop => stop.name))], been = page.travels;
    const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    const fact = words.visit ? words.visit.replace(/\.$/, '')
      : fresh.length ? 'First time in ' + (fresh.length > 3 ? fresh.length + ' places' : list(fresh))
      : been && been.count > lands.length && trip.countries.every(country => been.codes.includes(country.code))
        ? (lands.length === 1 ? 'One of ' : lands.length + ' of ') + been.count + ' countries ' + (trip.name || 'the sender') + ' has been to' : '';
    const phone = fact && trip.name && fact.includes(trip.name) ? 'their phone' : trip.name ? trip.name + '’s phone' : 'the sender’s phone';
    return fact ? fact + '. Nomentra knew it from the photos on ' + phone + '.' : 'Made by Nomentra from photos already on ' + phone + '.';
  })();

  // ---- The photographs, large. They are fetched in the order of the film from the moment the page opens, a few at a
  // time; one that does not answer does not keep the others waiting. One that fails is asked for once more, at a fresh
  // address. The small copies are for the pins and for the small tiles of the last picture.
  const stock = shots.map(() => null), took = [];
  let queue = [], watching = 0, first = [];
  const state = n => stock[n] ? stock[n].state : '';
  const here = n => state(n) === 'here', lost = n => state(n) === 'lost';
  // One is late when it has been asked for much longer than the others took. The film is then made without it. When it
  // does come it is taken in again, as far as its place has not gone by.
  const patience = () => took.length ? clamp(3 * took.slice().sort((a, b) => a - b)[took.length >> 1], 1500, 7000) : 7000;
  // Two at a time until it is known how fast they come: on a slow line four at once arrive all late. While none has
  // come, a late one is a slow line and not a lost photograph: no others are asked for beside it.
  const lanes = () => took.length && took.slice().sort((a, b) => a - b)[took.length >> 1] < 2500 ? 4 : 2;
  const waited = n => performance.now() - stock[n].since > patience(), late = n => state(n) === 'asked' && (stock[n].passed || waited(n)), out_ = n => lost(n) || late(n);
  const get = n => {
    if (stock[n]) return stock[n];
    const {photo} = shots[n], one = stock[n] = {state: 'asked', image: null, since: performance.now()}, image = new Image();
    const came = (found, how) => { if (stock[n] !== one || gone()) return; one.image = found; one.state = how; if (how === 'here') took.push(performance.now() - one.since); pump(); if (page.came) page.came(); if (scheduled) scheduled(); };
    image.decoding = 'async';
    one.ready = new Promise(done => {
      image.onload = async () => {
        // The first ones are made ready to be shown at once; the others when their scene is near.
        if (first.includes(n)) try { await image.decode(); } catch { /* shown as it comes */ }
        came(image, 'here');
        done();
      };
      image.onerror = () => { if (stock[n] !== one || gone()) { done(); return; } fetched(photo, {total: 9000, fresh: true}).then(copy => came(copy, 'here'), () => came(null, 'lost')).then(done); };
    });
    if (first.includes(n)) image.fetchPriority = 'high';
    image.src = photo.src;
    return one;
  };
  const pump = () => {
    if (gone()) return;
    // Where some do not come, others of the journey are asked for in their place.
    if (!queue.length && shots.some((shot, n) => stock[n] && out_(n))) queue = shots.map((shot, n) => n).filter(n => !stock[n]).slice(0, 8);
    while (queue.length && stock.filter((one, n) => one && one.state === 'asked' && !(late(n) && (took.length || performance.now() - one.since > 15000))).length < lanes()) get(queue.shift());
    clearTimeout(watching);
    if (stock.some(one => one && one.state === 'asked')) watching = setTimeout(pump, 500);
  };
  const small = n => { const item = request(shots[n].photo, true); return item && item.ok ? item : null; };
  // What the film begins with: its title, the first glimpses and the photographs that follow the map.
  const load = (only = 0) => {
    const {scenes} = programme(), title = scenes.filter(scene => scene.kind === 'title').flatMap(scene => scene.shots);
    const all = [...new Set([...title, ...scenes.flatMap(scene => scene.shots)])];
    first = all.slice(0, title.length + 3 * scenes.filter(scene => scene.kind === 'flash').length + 3);
    queue = (only ? all.slice(0, only) : all).filter(n => !stock[n]);
    pump();
    if (only) return;
    learn();
    // The small copies of the last picture come after the photographs the film begins with, and not too late for it.
    const light = shots.map((shot, n) => n).filter(n => shots[n].photo.small), since = performance.now(), begun = () => performance.now() - since > 8000 || first.slice(0, 4).every(n => here(n) || out_(n));
    const lane = async () => { while (!begun() && !gone()) await new Promise(done => setTimeout(done, 200)); while (light.length && !gone()) { const item = request(shots[light.shift()].photo, true); if (item) await item.ready; } };
    lane(); lane();
  };
  const settled = list => list.filter(n => here(n) || lost(n)).length;

  // ---- Photographs of one place that look alike never follow each other: one has the screen, the other is in the last
  // picture. Their colours say it where the page may read them, from the small copies. Where it may not, two that
  // follow each other in the trip and have the same shape are taken for alike.
  const looks = new Map();
  let reading_ = null, guarded = false;
  const colours = image => {
    const canvas = canvasOf(), pen = canvas.getContext('2d', {willReadFrequently: true}), n = 24, table = new Float32Array(64);
    canvas.width = canvas.height = n;
    pen.drawImage(image, 0, 0, n, n);
    // Refused by the browser where the photograph's address does not allow it.
    const data = pen.getImageData(0, 0, n, n).data;
    for (let k = 0; k < data.length; k += 4) {
      const v = [0, 1, 2].map(a => data[k + a] / 85), low = v.map(x => Math.min(2, Math.floor(x)));
      for (let q = 0; q < 8; q++) {
        let share = 1, at_ = 0;
        for (let a = 0; a < 3; a++) { const up = q >> a & 1, rest = v[a] - low[a]; share *= up ? rest : 1 - rest; at_ = at_ * 4 + low[a] + up; }
        table[at_] += share / (n * n);
      }
    }
    return table;
  };
  const look = async photo => {
    const item = request(photo, true);
    if (!item) return;
    item.readers++;
    await item.ready;
    item.readers--;
    if (!item.ok || guarded || gone()) return;
    try { looks.set(photo, colours(item.image)); return; } catch { /* asked for once more, in the way that allows reading */ }
    try {
      const open = new Image();
      open.crossOrigin = 'anonymous';
      open.src = photo.small;
      await open.decode();
      looks.set(photo, colours(open));
    } catch { guarded = true; }
  };
  // One first: where it may not be read, none of the others is asked for.
  const learn = () => reading_ || (reading_ = (async () => {
    const wanted = shotsAt.filter(list => list.length > 1).flat().map(n => shots[n].photo).filter(photo => photo.small);
    if (wanted.length) await look(wanted.shift());
    const lane = async () => { while (wanted.length && !guarded && !gone()) await look(wanted.shift()); };
    await Promise.all([lane(), lane(), lane()]);
    if (looks.size && !open_) { load(); if (page.learned) page.learned(); }
  })());
  const shapeOf = n => shots[n].photo.w / shots[n].photo.h;
  const likeness = (a, b) => {
    const one = looks.get(shots[a].photo), other = looks.get(shots[b].photo);
    return one && other ? one.reduce((sum, v, k) => sum + Math.min(v, other[k]), 0) : undefined;
  };
  const alike = (a, b) => {
    const like = likeness(a, b), list = shotsAt[shots[a].stop];
    if (like !== undefined) return like > 0.8;
    return shots[a].stop === shots[b].stop && Math.abs(list.indexOf(a) - list.indexOf(b)) === 1 && Math.abs(Math.log(shapeOf(a) / shapeOf(b))) < 0.03 && !(lineOf(a) && lineOf(b));
  };
  // Of those that look alike stays the one that was asked for, or has words, or fills the screen.
  const distinct = (list, wanted) => {
    const kept = [], rank = n => n === wanted ? 0 : lineOf(n) ? 1 : fills(shots[n].photo) ? 2 : 3;
    for (const n of [...list].sort((a, b) => rank(a) - rank(b) || a - b)) if (!kept.some(one => alike(one, n))) kept.push(n);
    return kept.sort((a, b) => a - b);
  };

  // ---- The programme: a cut list on a beat. How long a photograph has goes by what it is worth: half a second for a
  // detail, a little over one for most, nearly three for the best, and longer where there are words to read.
  const BEAT = 250, TIMES = [500, 1250, 1750, 2750], beat = ms => Math.ceil(ms / BEAT) * BEAT;
  const fills = photo => { const a = photo.w / photo.h, r = W / H; return Math.min(a / r, r / a) >= 0.58; };
  const spreadOver = (list, n) => n >= list.length ? list :
    Array.from({length: n}, (_, i) => list[Math.round(i * (list.length - 1) / Math.max(1, n - 1))]);
  const coverShot = trip.cover ? shots.findIndex(shot => shot.photo === trip.cover) : -1;
  const tall = n => shots[n].photo.h > shots[n].photo.w;
  const titleShot = (() => {
    if (!shots.length) return -1;
    if (trip.chosenCover && coverShot >= 0) return coverShot;
    const free = shots.map((shot, n) => n).filter(n => !lineOf(n) && shotsAt[shots[n].stop].length > 1);
    return free.find(tall) ?? free[0] ?? Math.max(0, coverShot);
  })();
  // What a photograph is worth, 0 to 3. The app may say it (`k`). Until it does, the record does: the sender's words,
  // the cover, the only photograph of a place, one that is higher than it is wide. After the first two of a place its
  // silent ones are details.
  const points = n => { const {photo, stop} = shots[n]; return (lineOf(n) ? 1.2 : 0) + (photo === trip.cover && trip.chosenCover ? 1.1 : 0) + (shotsAt[stop].length === 1 ? 1 : 0) + (tall(n) ? 1 : 0); };
  const worth = n => {
    const {photo, stop} = shots[n];
    if (photo.k !== undefined) return photo.k;
    const at_ = shotsAt[stop], score = Math.floor(points(n));
    if (!lineOf(n) && at_.length > 3 && at_.filter(m => !lineOf(m)).indexOf(n) > 1) return 0;
    return score > 1 ? 2 : score || at_.length < 3 ? 1 : 0;
  };
  // Two that the app wants cut next to each other (`m`), or that have the same shape and colours not far apart.
  const beside_ = (a, b) => shots[a].photo.beside === shots[b].photo.id || shots[b].photo.beside === shots[a].photo.id;
  const kin = (a, b) => beside_(a, b) || (shots[a].stop === shots[b].stop && Math.abs(Math.log(shapeOf(a) / shapeOf(b))) < 0.06 && (likeness(a, b) ?? 0) > 0.5);
  // The photographs of one place in the order they are cut: the journey's own order, and those that belong together
  // next to each other. A place never begins with a detail.
  const orderOf = (i, title, wanted) => {
    const own = shotsAt[i].filter(n => !out_(n)), list = distinct(own.filter(n => n !== title || lineOf(n) || own.length === 1 || n === wanted), wanted);
    if (list.length < 2) return list;
    const note = Boolean(stops[i].line), lead = list.find(n => worth(n) > 0 && !(note && lineOf(n))) ?? list.find(n => worth(n) > 0) ?? list[0];
    const made = [lead], rest = list.filter(n => n !== lead);
    while (rest.length) {
      const before_ = made[made.length - 1], next = rest.find(n => beside_(before_, n)) ?? rest[0];
      made.push(next);
      rest.splice(rest.indexOf(next), 1);
    }
    return made;
  };
  const scenesOf = (i, title, wanted) => {
    const made = [], list = orderOf(i, title, wanted), note = brief(stops[i].line);
    if (!list.length) return note && !shotsAt[i].length ? [{kind: 'shot', stop: i, shots: [], look: 'field', first: true, words: note, k: 1}] : [];
    for (const n of list) {
      const first_ = !made.length, said = (first_ && note) || lineOf(n), k = worth(n), full = fills(shots[n].photo), prior = made[made.length - 1];
      // Two silent photographs that would each lose too much share the screen.
      if (!first_ && !said && !full && prior && !prior.first && prior.look === 'wide' && !prior.words && prior.shots.length === 1) { prior.shots.push(n); prior.look = 'pair'; prior.k = Math.max(1, prior.k, k); continue; }
      made.push({kind: 'shot', stop: i, shots: [n], first: first_, words: said || '', k, look: full ? 'full' : said ? 'page' : 'wide', match: Boolean(prior && kin(prior.shots[prior.shots.length - 1], n))});
    }
    return made;
  };
  const lengthOf = scene => beat(Math.max(TIMES[scene.k], scene.first ? 1500 : 0, scene.look === 'pair' ? 1500 : 0, scene.held ? 2000 : 0, scene.words ? reading(scene.words) + (scene.first ? 250 : 0) : 0));
  const isPlace = scene => Boolean(scene.first || scene.arrive);
  const isMap = scene => scene.kind === 'globe' || scene.kind === 'route' || scene.kind === 'hop' || (scene.kind === 'end' && scene.from !== undefined);
  const MAPS = 0.15, FOLD = 700, ALONE = 2000;
  // What the film can begin with now: the title over its own photograph, or over another that is there; and three
  // glimpses of the journey, none of them alike.
  const sure = {title: titleShot, glimpses: null, bare: false};
  const glimpsesFor = (title, can) => {
    const list = distinct(shots.map((shot, n) => n).filter(n => n !== title && !out_(n) && can(n)), -1).filter(n => !(title >= 0 && alike(title, n)));
    if (list.length < 4) return [];
    // Rather not a detail, and rather such as fill the screen.
    const from = [n => worth(n) > 0 && fills(shots[n].photo), n => worth(n) > 0, () => true].map(good => list.filter(good)).find(some => some.length > 2);
    return spreadOver(from, 3);
  };
  const compose = (chosen, must, all) => {
    const calm = still(), title = sure.title, cap = Math.min(chosen.length > 6 ? 30000 : 25000, said || 60000);
    const places = chosen.map(i => scenesOf(i, title, must && must.stop === i ? must.shot : -1)).filter(list => list.length);
    // The best photograph of the journey: the one that is worth most, and of several the one two thirds of the way in.
    const flat = () => places.flat(), one = flat().filter(scene => scene.shots.length), top = Math.max(0, ...one.map(scene => scene.k));
    const crown = one.map((scene, at_) => ({scene, off: Math.abs((at_ + 0.5) / one.length - 0.7), more: shots[scene.shots[0]].photo.k === undefined ? points(scene.shots[0]) : 0})).filter(({scene}) => scene.k === top && scene.look !== 'pair').sort((a, b) => b.more - a.more || a.off - b.off)[0];
    if (crown) { crown.scene.k = 3; crown.scene.best = true; }
    // The first one opens out of its place on the map: where it is known what matters in it, it fills the screen.
    const opens = one[0];
    if (opens && opens.look === 'page' && shots[opens.shots[0]].photo.f) opens.look = 'full';
    // The last one stands still.
    const close_ = list => { for (const scene of list) scene.held = false; if (list.length) { const end = list[list.length - 1]; end.held = true; if (!end.k) end.k = 1; } };
    const flash = sure.glimpses || glimpsesFor(title, () => true), opening = [];
    if (flash.length) opening.push({kind: 'flash', shots: flash, dur: flash.length * 500});
    opening.push({kind: 'title', shots: title < 0 ? [] : [title], dur: beat(trip.line ? clamp(600 + 190 * countWords(brief(trip.line)), 2000, 4000) : 2000)});
    const end = {kind: 'end', shots: [], dur: calm ? 2600 : FOLD + ALONE + 500};
    const sum = list => list.reduce((all_, scene) => all_ + (scene.dur || lengthOf(scene)), 0);
    const mapFor = rest => clamp(Math.floor(rest * MAPS / (1 - MAPS) / 50) * 50, 1000, 3000);
    for (;;) {
      close_(flat());
      const rest = sum(opening) + sum(flat()) + end.dur;
      if (rest + mapFor(rest) <= cap) break;
      // Too long: the least of the photographs that are not the first of their place goes, the silent ones before those
      // with words, from the place that has the most.
      const spare = places.filter(list => list.length > 1).flatMap(list => list.filter(scene => !scene.first && !scene.best && !(must && scene.shots.includes(must.shot))).map(scene => ({list, scene, value: scene.k + (scene.words ? 2 : 0) - list.length * 0.1})));
      if (!spare.length) break;
      spare.sort((a, b) => a.value - b.value);
      // Before one goes, the silent ones become details, of half a second each.
      const brief_ = spare.find(({scene}) => !scene.words && scene.k > 0 && scene.look !== 'pair' && !scene.held);
      if (brief_) { brief_.scene.k = 0; continue; }
      spare[0].list.splice(spare[0].list.indexOf(spare[0].scene), 1);
    }
    const mapped = mapFor(sum(opening) + sum(flat()) + end.dur), globe = atlas && !calm && mapped >= 2200 ? 1000 : 0;
    const part_ = chosen.length < all ? new Set(chosen.map(i => spotOf(stops[i]))).size : 0;
    const scenes = [...opening, ...(globe ? [{kind: 'globe', shots: [], dur: globe}] : []), {kind: 'route', shots: [], dur: mapped - globe}, ...flat(), end];
    return lay(scenes, part_, flat().length ? cap : 0);
  };
  const lay = (scenes, part_ = 0, cap = 0) => {
    let start = 0;
    for (const scene of scenes) { if (!scene.dur) scene.dur = lengthOf(scene); scene.start = start; start += scene.dur; }
    return {scenes, long: start, part: part_, over: cap && start > cap + (said ? 0 : 500)};
  };
  // Without photographs the film stays on the map: each place is gone to and named where it is.
  const mapped_ = (list, most = 32000) => {
    const calm = still(), title = {kind: 'title', shots: [], dur: beat(trip.line ? clamp(700 + 200 * countWords(brief(trip.line)), 2000, 4000) : 2000)};
    const make_ = chosen => {
      const scenes = [title, ...(atlas && !calm ? [{kind: 'globe', shots: [], dur: 1000}] : []), {kind: 'route', shots: [], dur: 2250}];
      let from = -1;
      for (const i of chosen) {
        const note = brief(stops[i].line);
        scenes.push({kind: 'hop', from, to: i, stop: i, arrive: true, words: note, shots: [], dur: (from < 0 ? 700 : 850 + Math.min(700, (i - from - 1) * 140)) + (note ? reading(note) : 950)});
        from = i;
      }
      scenes.push({kind: 'end', shots: [], from, dur: calm ? 2600 : 3400});
      return lay(scenes.map(scene => ({...scene})), chosen.length < list.length ? new Set(chosen.map(i => spotOf(stops[i]))).size : 0);
    };
    let made = make_(list);
    for (let n = list.length - 1; n > 1 && made.long > most; n--) made = make_(chosenOf(list, n, -1));
    return made;
  };
  // Fewer places: the first and the last stay, then those the sender wrote about or saw for the first time, then
  // others from along the way.
  const chosenOf = (list, n, asked_) => {
    const kept = new Set([list[0], list[list.length - 1], ...(asked_ >= 0 ? [asked_] : [])]);
    const rather = i => stops[i].line || stops[i].first || shotsAt[i].some(m => lineOf(m) || shots[m].photo.k === 3);
    for (const which of [rather, i => !rather(i)]) {
      const from = list.filter(i => !kept.has(i) && which(i));
      for (const i of spreadOver(from, clamp(n - kept.size, 0, from.length))) kept.add(i);
    }
    return [...kept].sort((a, b) => a - b);
  };
  const programme = must => {
    const asked_ = must && must.stop >= 0 ? must.stop : -1;
    if (sure.bare || !shots.some((shot, n) => !out_(n))) return {...mapped_(stops.map((stop, i) => i), said || undefined), bare: true};
    const list = stops.map((stop, i) => i).filter(i => shotsAt[i].some(n => !out_(n)) || stops[i].line || i === asked_);
    let made = null;
    for (let n = Math.min(list.length, 10); n > 0; n--) {
      made = compose(n < list.length ? chosenOf(list, n, asked_) : list, must, list.length);
      if (!made.over) break;
    }
    return made;
  };
  // How long Play said it is. The film never is longer.
  let said = 0, sized = '';

  // ---- The map: Apple's from above, or a drawing of the same land in the same projection. There is one view of it,
  // the whole journey; the picture is moved under the film with its route and its pins.
  const merc = lat => (1 - Math.log(Math.tan(Math.PI / 4 + clamp(lat, -84, 84) * Math.PI / 360)) / Math.PI) / 2;
  const at = stops.map((stop, i) => [(page.lons[i] + 180) / 360, merc(stop.lat)]);
  // Apple's picture is this much larger than the screen on every side.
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
  const home = new Set(trip.countries.map(country => country.code));
  let sheet = null, apple = null, frame = null, spots = [], paths = [], cam = {s: 1, x: 0, y: 0}, mode = '';
  const wideOf = list => Math.max(...list) - Math.min(...list);
  // A journey far wider than it is high lies in the upper part of an upright screen, and its figures fill the rest.
  const broad = () => upright() && last > 0 && wideOf(at.map(p => p[0])) > 1.2 / 360 && wideOf(at.map(p => p[1])) / wideOf(at.map(p => p[0])) * W * 0.7 < H * 0.26;
  const whole = () => {
    const xs = at.map(p => p[0]), ys = at.map(p => p[1]);
    const {top, bottom, side, least} = broad() ? {top: 0.12, bottom: 0.5, side: 0.14, least: 0.6 / 360}
      : upright() ? {top: 0.2, bottom: 0.36, side: 0.2, least: (last > 0 ? 0.6 : 2.4) / 360} : {top: 0.2, bottom: 0.34, side: 0.28, least: (last > 0 ? 1.2 : 4) / 360};
    const w = Math.max(wideOf(xs) / (1 - 2 * side), wideOf(ys) / (1 - top - bottom) * W / H, least), h = w * H / W;
    return {x: (Math.min(...xs) + Math.max(...xs)) / 2 - w / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - h * (top + (1 - top - bottom) / 2), w, h};
  };
  const place = p => [(p[0] - frame.x) / frame.w * W, (p[1] - frame.y) / frame.h * H];
  const buildLand = () => {
    if (sheet || !shapes) return;
    sheet = draw_('svg', {preserveAspectRatio: 'none'}, $('story-drawn'));
    draw_('rect', {class: 'sea', x: -UNIT, y: -UNIT, width: UNIT * 3, height: UNIT * 3}, sheet);
    for (const shift of page.wraps ? [-UNIT, 0, UNIT] : [0]) {
      const lands = draw_('g', {transform: 'translate(' + shift + ' 0)'}, sheet);
      for (const code in shapes) draw_('path', {class: home.has(code) ? 'land here' : 'land', d: shapes[code], 'vector-effect': 'non-scaling-stroke'}, lands);
    }
  };
  // Which of the two maps the film is on is settled once, before the first of it is seen, and stays so to the end:
  // Apple's from above when its picture is finished in time, and otherwise the drawn one.
  const reveal = () => { $('story-map').classList.toggle('live', mode === 'sat'); story.classList.toggle('sat', mode === 'sat'); };
  const dropApple = () => {
    const had = apple;
    apple = null;
    if (had) { clearTimeout(had.late); clearTimeout(had.clear); try { had.map.destroy(); } catch { /* already gone */ } }
    $('story-apple').replaceChildren();
  };
  const settle = kind => { mode = kind; if (kind === 'drawn') dropApple(); reveal(); };
  const buildApple = () => {
    if (apple || mode === 'drawn') return;
    // There is no picture of Apple's beyond the poles.
    if (!page.maps() || page.wraps || frame.h * (1 + 2 * SPARE) > 0.98) { settle('drawn'); return; }
    try {
      const map = new mapkit.Map($('story-apple'), page.calm()), made = {map, ready: false, mark: null};
      apple = made;
      map.padding = new mapkit.Padding(H * SPARE + EDGE, W * SPARE + EDGE, H * SPARE + EDGE, W * SPARE + EDGE);
      made.late = setTimeout(() => { if (apple === made && !made.ready) { settle('drawn'); if (scheduled) scheduled(); } }, mode === 'sat' ? 3000 : 15000);
      map.addEventListener('complete', () => {
        clearTimeout(made.late);
        clearTimeout(made.clear);
        // Apple says this when it has drawn the last of its picture. The browser is given a moment to take it over.
        made.clear = setTimeout(() => { if (apple !== made) return; hold_(); made.ready = Boolean(made.mark); if (!made.mark) settle('drawn'); if (scheduled) scheduled(); }, 80);
      });
      map.visibleMapRect = new mapkit.MapRect(frame.x + frame.w * EDGE / W, frame.y + frame.h * EDGE / H, frame.w * (1 - 2 * EDGE / W), frame.h * (1 - 2 * EDGE / H));
    } catch { settle('drawn'); }
  };
  // Apple's name and its link to the legal notices belong to its map and are never cut, covered or made larger: while
  // the map moves under the film they stay where they are, at the foot of the screen.
  const hold_ = () => {
    if (!apple) return;
    if (!apple.mark || !apple.mark.isConnected) {
      apple.mark = $('story-apple').querySelector('.mk-controls-container');
      if (!apple.mark) return;
      let x = $('story-apple').offsetLeft, y = $('story-apple').offsetTop;
      for (let one = apple.mark; one && one !== $('story-apple'); one = one.offsetParent) { x += one.offsetLeft; y += one.offsetTop; }
      apple.spot = [x, y];
      apple.foot = [Math.max(0, inset('left') - 8), -inset('bottom')];
      apple.mark.style.transformOrigin = '0 0';
    }
    const [x, y] = apple.spot, [dx, dy] = apple.foot, s = 1 / cam.s;
    put(apple.mark, 'transform', 'translate(' + ((x + dx - cam.x) * s - x).toFixed(2) + 'px,' + ((y + dy - cam.y) * s - y).toFixed(2) + 'px) scale(' + s.toFixed(5) + ')');
  };
  // The line from place to place is a low arc, always bowed to the same side.
  const legOf = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy), side = dx >= 0 ? 1 : -1;
    const c = [(a[0] + b[0]) / 2 + dy * 0.16 * side, (a[1] + b[1]) / 2 - dx * 0.16 * side];
    return {a, b, c, long, d: 'M' + a.map(v => v.toFixed(1)) + 'Q' + c.map(v => v.toFixed(1)) + ' ' + b.map(v => v.toFixed(1)),
      at: u => [0, 1].map(k => (1 - u) ** 2 * a[k] + 2 * u * (1 - u) * c[k] + u * u * b[k])};
  };
  const alongOf = leg => { const n = Math.max(1, Math.min(60, Math.ceil(leg.long / 7))); return Array.from({length: n + 1}, (_, k) => leg.at(k / n)); };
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
      return {pin, mark, label, shot: undefined, side: null, state: null, room: null};
    });
  };
  // The first place's pin carries the photograph that opens out of it.
  const faceOf = (i, n) => {
    const face = faces[i];
    if (n === undefined || face.shot === n) return;
    const item = small(n), image = item ? copyOf(item) : here(n) ? stock[n].image.cloneNode(false) : null;
    if (!image) return;
    face.shot = n;
    image.alt = '';
    face.mark.replaceChildren(image);
  };
  // How much room a name takes beside its dot.
  const roomOf = i => {
    const face = faces[i];
    if (!face.room) { const was = face.pin.className; face.pin.className = 'pinned dot to-name'; face.room = [face.label.offsetWidth, face.label.offsetHeight]; face.pin.className = was; }
    return face.room;
  };
  // Where the names stand: on the first side that is free of the line, of every dot, and of the other names. A name
  // that has no such place is left out.
  const label = (from, to) => {
    const names = stops.map((stop, i) => i), line = legs.flatMap(alongOf), taken = names.map(i => ({x0: spots[i][0] - 10, x1: spots[i][0] + 10, y0: spots[i][1] - 10, y1: spots[i][1] + 10}));
    const room = (i, gap) => {
      const [x, y] = spots[i], [w, h] = roomOf(i), r = gap * 0.72;
      const right = [x + gap, y - h / 2], left = [x - gap - w, y - h / 2], over = [x - w / 2, y - gap - h], under = [x - w / 2, y + gap];
      const spot = [...(x > W * 0.56 ? [left, right] : [right, left]), over, under, [x + r, y - r - h], [x + r, y + r], [x - r - w, y - r - h], [x - r - w, y + r]].find(([x0, y0]) => {
        const x1 = x0 + w, y1 = y0 + h;
        return x0 > 8 && x1 < W - 8 && y0 > from && y1 < to && !taken.some(o => x0 - 2 < o.x1 && x1 + 2 > o.x0 && y0 < o.y1 && y1 > o.y0) &&
          !line.some(([px, py]) => px > x0 - 6 && px < x1 + 6 && py > y0 - 3 && py < y1 + 3);
      });
      if (!spot) return null;
      taken.push({x0: spot[0], x1: spot[0] + w, y0: spot[1], y1: spot[1] + h});
      return [spot[0] - x, spot[1] - y];
    };
    for (const face of faces) face.side = null;
    // The first and the last place first: their names say where the journey goes.
    for (const i of [...names].sort((a, b) => (a === 0 || a === last ? 0 : 1) - (b === 0 || b === last ? 0 : 1) || a - b)) {
      if (stops.findIndex(stop => stop.name === stops[i].name) < i) continue;
      faces[i].side = room(i, 13) || room(i, 24);
    }
  };
  const setFrame = () => {
    frame = whole();
    if (sheet) sheet.setAttribute('viewBox', [frame.x * UNIT, frame.y * UNIT, frame.w * UNIT, frame.h * UNIT].map(v => v.toFixed(4)).join(' '));
    spots = at.map(place);
    legs = spots.slice(1).map((b, i) => legOf(spots[i], b));
    legs.forEach((leg, i) => paths[i].forEach(path => path.setAttribute('d', leg.d)));
    faces.forEach(face => { face.state = null; });
    label(H * 0.09, H * (broad() ? 0.52 : 0.68));
  };
  // The line as far as it has come: `done` counts legs, with the share of the one being drawn.
  const drawLine = (done, faint = 0) => {
    paths.forEach((pair, i) => {
      const p = clamp(done - i), off = p <= 0 || legs[i].long < 0.5;
      for (const path of pair) {
        put(path, 'visibility', off ? 'hidden' : 'inherit');
        if (!off) put(path, 'strokeDashoffset', (1 - p).toFixed(4));
        put(path, 'opacity', i < faint ? '.45' : '1');
      }
    });
    const n = Math.floor(done), share = done - n, moving = share > 0.001 && share < 0.999 && legs[n];
    if (moving) { const p = legs[n].at(share); head.setAttribute('cx', p[0].toFixed(1)); head.setAttribute('cy', p[1].toFixed(1)); }
    put(head, 'visibility', moving ? 'inherit' : 'hidden');
  };
  // How a pin stands: 'dot' with its name beside it, 'face' with its photograph, or not at all.
  const pinAs = (i, state_, p = 1, named_ = true) => {
    const face = faces[i], says = state_ !== 'face' && named_ && face.side, kind = p <= 0 ? '' : state_ + (state_ === 'face' && face.shot === undefined ? ' bare' : says ? ' to-name' : '');
    if (face.state !== kind) {
      face.state = kind;
      face.pin.className = 'pinned ' + (kind || 'off');
      if (says) { put(face.label, 'left', face.side[0].toFixed(1) + 'px'); put(face.label, 'top', face.side[1].toFixed(1) + 'px'); }
    }
    // A pin keeps its size while the map comes closer.
    if (kind) { put(face.pin, 'transform', 'translate(' + spots[i].map(v => v.toFixed(1) + 'px').join(',') + ') scale(' + (1 / cam.s).toFixed(4) + ')'); put(face.mark, 'transform', 'scale(' + spring(p).toFixed(3) + ')'); put(face.label, 'opacity', clamp(p * 2 - 0.6).toFixed(2)); }
  };
  const moveMap = (s, x, y) => {
    cam = {s, x, y};
    put(land, 'transform', 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s.toFixed(4) + ')');
    hold_();
    // Nothing is drawn over the name and the link of Apple's map.
    let clip = 'none';
    if (s > 1.12 && mode === 'sat') {
      const [a, b, c, d] = [-x, H - inset('bottom') - 46 - y, inset('left') + 124 - x, H + 40 - y].map(v => (v / s).toFixed(1) + 'px');
      clip = 'polygon(evenodd, -9999px -9999px, 9999px -9999px, 9999px 9999px, -9999px 9999px, -9999px -9999px, ' + [[a, b], [c, b], [c, d], [a, d], [a, b]].map(one => one.join(' ')).join(', ') + ', -9999px -9999px)';
    }
    for (const id of ['story-route', 'story-pins']) put($(id), 'clipPath', clip);
  };
  // The map closer by `s`, with the point `p` of it moved `k` of the way to the middle of the screen, or to `high`.
  const near = (p, s, k, high = 0.46) => moveMap(s, mix(p[0], W / 2, k) - p[0] * s, mix(p[1], H * high, k) - p[1] * s);
  const seen = i => [spots[i][0] * cam.s + cam.x, spots[i][1] * cam.s + cam.y];
  const reached = p => {
    // The share of the whole way, as legs: long legs take longer than short ones.
    const all = legs.reduce((sum, leg) => sum + leg.long, 0);
    if (!all) return p * legs.length;
    let left = all * p;
    for (let i = 0; i < legs.length; i++) { if (left <= legs[i].long && legs[i].long) return i + left / legs[i].long; left -= legs[i].long; }
    return legs.length;
  };

  // ---- A photograph in its room. It always fills the room, and it is never a small copy. The point that matters
  // (`f`) stands in the middle, or as near to it as the photograph allows; until the app says it, that is the middle,
  // a little above. It comes a little closer all the time, always as slowly; the last one stands still.
  let scheduled = null;
  const pane = (n, box, {move = 'push'} = {}) => {
    const {photo} = shots[n], el = make('div', 'pane'), own = {el, n, box, image: null, begin: 1.005, z: 1};
    const cover = Math.max(box.w / photo.w, box.h / photo.h), iw = photo.w * cover, ih = photo.h * cover, focus = photo.f ? [photo.f[0] / 100, photo.f[1] / 100] : null;
    for (const [key, value] of [['left', box.x], ['top', box.y], ['width', box.w], ['height', box.h]]) el.style[key] = value + 'px';
    own.at = ms => {
      own.ms = ms;
      const s = move === 'still' || still() ? 0 : ms / 1000, z = own.z = own.begin + (move === 'push' ? 0.018 * s : 0);
      // Where a photograph is much wider than its room, the view goes slowly along it.
      const slide = move === 'along' ? clamp((s - 0.8) * 0.045, -0.06, 0.1) : 0;
      const at_ = focus ? [iw * z * (focus[0] + slide) - box.w / 2, ih * z * focus[1] - box.h * 0.42] : [(iw * z - box.w) * (0.5 + slide * 1.4), (ih * z - box.h) * 0.4];
      own.x = clamp(at_[0], 0, iw * z - box.w);
      own.y = clamp(at_[1], 0, ih * z - box.h);
      if (own.image) put(own.image, 'transform', 'translate(' + (-own.x).toFixed(2) + 'px,' + (-own.y).toFixed(2) + 'px) scale(' + z.toFixed(4) + ')');
    };
    // Where on the screen the point that matters is.
    own.subject = () => focus && [box.x + iw * own.z * focus[0] - own.x, box.y + ih * own.z * focus[1] - own.y];
    let alive = true;
    own.take = async () => {
      if (own.asked || !here(n)) return;
      own.asked = true;
      const image = stock[n].image.cloneNode(false);
      for (const key of ['id', 'class', 'style']) image.removeAttribute(key);
      image.alt = '';
      image.draggable = false;
      try { await image.decode(); } catch { /* shown as it comes */ }
      if (!alive || gone()) return;
      own.image = image;
      image.style.width = iw + 'px';
      image.style.height = ih + 'px';
      el.replaceChildren(image);
      own.at(own.ms || 0);
      if (scheduled) scheduled();
    };
    own.drop = () => { alive = false; };
    own.at(0);
    own.take();
    return own;
  };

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

  // ---- The two movements of the film. A scene that opens out of its pin: a round photograph on the map that becomes
  // the whole screen. And one that folds from its room `a` into the room `b` of the last picture.
  const bubble = (element, p, spot) => {
    if (p >= 1) { put(element, 'transform', 'none'); put(element, 'clipPath', 'none'); return; }
    const side = Math.min(W, H), s0 = 56 / side, s = s0 * (1 / s0) ** p, q = (s - s0) / (1 - s0), c = clamp(1 - p * 1.2);
    put(element, 'transform', 'translate(' + (mix(spot[0], W / 2, q) - W / 2).toFixed(2) + 'px,' + (mix(spot[1], H / 2, q) - H / 2).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')');
    put(element, 'clipPath', 'inset(' + ((H - side) / 2 * c).toFixed(1) + 'px ' + ((W - side) / 2 * c).toFixed(1) + 'px round ' + (side / 2 * c).toFixed(1) + 'px)');
  };
  const fold = (element, p, a, b) => {
    const [w, h, x, y] = ['w', 'h', 'x', 'y'].map(key => mix(a[key], b[key], p)), s = Math.max(w / a.w, h / a.h), cx = a.x + a.w / 2, cy = a.y + a.h / 2, u = w / s / 2, v = h / s / 2;
    put(element, 'transform', 'translate(' + (x + w / 2 - W / 2 - s * (cx - W / 2)).toFixed(2) + 'px,' + (y + h / 2 - H / 2 - s * (cy - H / 2)).toFixed(2) + 'px) scale(' + s.toFixed(4) + ')');
    put(element, 'clipPath', 'inset(' + [cy - v, W - cx - u, H - cy - v, cx - u].map(one => one.toFixed(1) + 'px').join(' ') + ' round ' + (8 * p / s).toFixed(1) + 'px)');
  };

  // Where the sender's words stand beside a photograph they stand on the dark of the page: the colour is the photograph's.
  const PAGE = '#0b2a30';
  const OPEN = 460, CLOSE = 1.6;
  // Words stand low on a photograph. Where the point that matters would be under them, they go to the first other
  // corner that is free of it.
  const settleWords = (el, block, one) => {
    trim(block, below(block));
    const spot = one && one.subject();
    const under = () => spot && spot[0] > block.offsetLeft - 30 && spot[0] < block.offsetLeft + block.offsetWidth + 30 && spot[1] > block.offsetTop - 34 && spot[1] < block.offsetTop + block.offsetHeight + 34;
    const ways = upright() ? ['', 'head'] : ['', 'right', 'head', 'head right'], way_ = ways.find(name => { block.classList.remove('head', 'right'); if (name) block.classList.add(...name.split(' ')); return !under(); });
    if (way_ === undefined) block.classList.remove('head', 'right');
    shadeFor(el, block, '', block.classList.contains('head') ? 'head' : '');
  };
  // A photograph with words beside it takes all the room they leave, up to what its shape asks for.
  const beside = (scene, block, el) => {
    const n = scene.shots[0], own = shots[n].photo.w / shots[n].photo.h, free = 58 + inset('bottom');
    let room = {x: 0, y: 0, w: Math.round(clamp(H * own, W * 0.42, W * 0.6)), h: H};
    if (upright()) {
      const least = H * 0.36, most = clamp(W / own, W * 1.2, W * 1.5);
      trim(block, () => H - highOf(block) - free >= least);
      room = {x: 0, y: 0, w: W, h: Math.round(Math.max(least, Math.min(most, H - highOf(block) - free)))};
      block.style.setProperty('--edge', room.h + 'px');
    } else {
      block.style.setProperty('--edge', room.w + 'px');
      trim(block, () => highOf(block) <= H - 48);
    }
    const one = pane(n, room, {move: scene.held ? 'still' : 'push'});
    el.insertBefore(one.el, block);
    return one;
  };
  const nameSize = () => upright() ? 58 : H > 560 ? 66 : 38;
  const globeFor = el => {
    const canvas = canvasOf(), pen = canvas.getContext('2d'), scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * scale; canvas.height = H * scale;
    el.appendChild(canvas);
    const rings = globeRings(), lon = (frame.x + frame.w / 2) * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (frame.y + frame.h / 2)))) * 180 / Math.PI;
    const small_ = Math.min(W, H) * 0.41, large = W / (frame.w * 2 * Math.PI * Math.cos(lat * Math.PI / 180)), begin = broad() ? page.lons[last] : lon - 78;
    return (turn, q, grow, begun = 0) => globeDraw(pen, canvas, scale, rings, mix(begin - begun, lon, turn), lat * mix(0.35, 1, turn), small_ * grow * Math.max(1, large / small_) ** q, 1 - part(q, 0.02, 0.2));
  };

  // ---- What each kind of scene is made of. `at(t)` draws it `t` milliseconds after it began; `rest` is a moment at
  // which it can be read whole.
  const builders = {
    flash(scene, el) {
      const panes = scene.shots.map(n => pane(n, {x: 0, y: 0, w: W, h: H})), each = scene.dur / panes.length;
      el.append(...panes.map(one => one.el));
      return {panes, rest: 100, at(t) {
        const k = Math.min(panes.length - 1, Math.floor(t / each));
        panes.forEach((one, i) => { put(one.el, 'visibility', i === k ? 'inherit' : 'hidden'); if (i === k) one.at(t - k * each); });
      }};
    },
    title(scene, el) {
      const photo = scene.shots.length ? pane(scene.shots[0], {x: 0, y: 0, w: W, h: H}, {move: fills(shots[scene.shots[0]].photo) ? 'push' : 'along'}) : null;
      el.style.background = '#071c21';
      // Without a photograph it stands over the globe that the next moment turns.
      const globe = photo || !atlas ? null : globeFor(el);
      if (photo) el.append(photo.el);
      const block = make('div', 'words'), kicker = make('p', 'kicker', (trip.name && !words.title.includes(trip.name) ? 'From ' + trip.name + ' · ' : '') + words.when);
      const lead = words.title.endsWith(words.where) ? words.title.slice(0, -words.where.length).trim() : '', line = brief(trip.line), room = W - 44, high = H * (upright() ? 0.3 : 0.4);
      block.appendChild(kicker);
      const lead_ = lead ? rising(block, 'lead', fit(lead, room, high * 0.4, upright() ? 34 : 28, 20), 'word') : null;
      const main = rising(block, 'main', fit(lead ? words.where : words.title, room, high, upright() ? 92 : 68, 28, {leading: 0.98}), 'word');
      if (line) block.appendChild(make('p', 'said', quoted(line)));
      el.appendChild(block);
      settleWords(el, block, photo);
      return {panes: photo ? [photo] : [], rest: 1500, at(t) {
        if (photo) photo.at(t); else if (globe) globe(0, 0, 0.9, 14 * (1 - t / scene.dur));
        if (lead_) lead_.at(t);
        main.at(t - (lead_ ? 80 : 0));
      }};
    },
    globe(scene, el) {
      const globe = globeFor(el);
      return {panes: [], rest: 900, at(t) {
        const p = t / scene.dur, turn = inOut(part(p, 0, 0.62)), dive = part(p, 0.46, 0.54), q = dive * dive * (3 - 2 * dive);
        globe(turn, q, mix(0.9, 1, out(part(p, 0, 0.35))));
        put(el, 'opacity', (1 - part(q, 0.62, 0.36)).toFixed(3));
        // The map under it is still without its route.
        near([W / 2, H * 0.46], 1.08, 1);
        drawLine(0);
        stops.forEach((stop, i) => pinAs(i, 'dot', 0));
      }};
    },
    route(scene, el, k) {
      const row = make('div', 'counts' + (broad() ? ' tall' : '')), foot = make('div', 'words foot'), begin = 150, draw = Math.max(450, scene.dur - 900);
      const cells = figures.map(one => {
        const cell = make('div'), number = make('strong'), name = make('span');
        cell.append(number, name);
        row.appendChild(cell);
        return {number, name, one};
      });
      foot.appendChild(row);
      // Where the film leaves places out, it says so.
      if (film.part) foot.appendChild(make('p', 'visit', film.part + ' of the ' + words.places + ' places are in this film'));
      for (const {number, name, one} of cells) { number.textContent = one[0].toLocaleString('en-GB'); name.textContent = named(one[0], one); }
      el.appendChild(foot);
      const shade = shadeFor(el, foot, '', 'foot');
      return {panes: [], rest: scene.dur - 1, at(t, left = 0) {
        const p = inOut(part(t, begin, draw)), done = last > 0 ? reached(p) : 0;
        near([W / 2, H * 0.46], 1.08 - 0.08 * out(part(t, 0, scene.dur)), 1);
        drawLine(done);
        // The first photograph stands on its place before it opens.
        const next = scenes()[k + 1], face = next && next.kind === 'shot' && next.shots.every(here) && next.shots.length && !still() ? part(t, scene.dur - 420, 360) : 0;
        if (face > 0) faceOf(next.stop, next.shots[0]);
        stops.forEach((stop, i) => pinAs(i, face > 0 && i === next.stop ? 'face' : 'dot', face > 0 && i === next.stop ? face : i === 0 ? part(t, 40, 360) : part(done, i - (i === last ? 0.2 : 0.04), i === last ? 0.2 : 0.32)));
        for (const {number, name, one} of cells) {
          const value = p >= 1 ? one[0] : Math.max(1, Math.round(one[0] * p)), text = value.toLocaleString('en-GB');
          if (number.textContent !== text) { number.textContent = text; name.textContent = named(value, one); }
        }
        for (const one of [shade, foot]) put(one, 'opacity', (part(t, 0, 200) * (1 - part(left, 0, 260))).toFixed(2));
      }};
    },
    hop(scene, el, k) {
      // Without photographs the place is named where it lies, and the film goes on from there.
      const {from: from_, to} = scene, stop = stops[to], block = make('div', 'words foot'), stay = dated(stop), next = scenes()[k + 1];
      if (stay) block.appendChild(make('p', 'kicker', stay));
      const title = rising(block, 'main', fit(stop.name, W - 46, H * 0.24, nameSize(), 24), 'word');
      if (scene.words) block.appendChild(make('p', 'said', quoted(scene.words)));
      el.append(block);
      trim(block, () => block.offsetTop > H * 0.5);
      // The words stand where the line does not: under the place, or over it.
      const lines = legs.slice(0, to).flatMap(alongOf), clash = high => {
        block.classList.toggle('head', high > 0.5);
        const top = block.offsetTop - 12, end = block.offsetTop + block.offsetHeight + 12, x = mix(spots[to][0], W / 2, 0.8), y = mix(spots[to][1], H * high, 0.8);
        return lines.filter(p => { const sy = y + (p[1] - spots[to][1]) * CLOSE, sx = x + (p[0] - spots[to][0]) * CLOSE; return sy > top && sy < end && sx > 0 && sx < Math.min(W, block.offsetLeft + block.offsetWidth); }).length;
      };
      const free = [0.38, 0.64].map(high => ({high, n: clash(high)})).sort((a, b) => a.n - b.n)[0];
      scene.high = free.high;
      block.classList.toggle('head', free.high > 0.5);
      const shade = shadeFor(el, block, '', free.high > 0.5 ? 'head' : 'foot');
      const flight = from_ < 0 ? 700 : scene.dur - (scene.words ? reading(scene.words) : 950), was = () => from_ < 0 ? 0.46 : (scenes()[k - 1] || {}).high || 0.46;
      const say = t => {
        const p = part(t, flight - 300, 300) * (next && (next.arrive || next.kind === 'end') ? 1 - part(t, scene.dur - 180, 180) : 1);
        put(block, 'opacity', p.toFixed(2));
        put(shade, 'opacity', p.toFixed(2));
        title.at(t - flight + 300);
      };
      return {panes: [], rest: scene.dur * 0.85, at(t) {
        if (from_ < 0) {
          const p = inOut(part(t, 0, flight + 200));
          near(spots[to], 1 + (CLOSE - 1) * p + 0.04 * part(t, flight, scene.dur - flight), p * 0.8, mix(0.46, scene.high, p));
          drawLine(last, last);
          stops.forEach((one, i) => pinAs(i, i === to ? 'face' : 'dot', i === to ? part(t, 0, 360) : 1, t < 160));
        } else {
          const p = inOut(part(t, 60, flight - 220)), all = legs.slice(from_, to).reduce((sum, leg) => sum + leg.long, 0), back = Math.min(0.4, Math.hypot(spots[to][0] - spots[from_][0], spots[to][1] - spots[from_][1]) / W);
          let left = all * p, done = from_;
          for (let i = from_; i < to; i++) { if (left >= legs[i].long) { left -= legs[i].long; done = i + 1; } else { done = i + left / Math.max(1, legs[i].long); break; } }
          near([0, 1].map(a => mix(spots[from_][a], spots[to][a], p)), CLOSE + 0.04 * (t < flight ? 1 - p : part(t, flight, scene.dur - flight)) - back * Math.sin(Math.PI * p), 0.8, mix(was(), scene.high, p));
          drawLine(done, from_);
          stops.forEach((one, i) => pinAs(i, i === from_ || i === to ? 'face' : 'dot', i === from_ || i < from_ ? 1 : i === to ? part(done, to - 0.28, 0.28) : i < to ? part(done, i - 0.3, 0.3) : 0, i > from_ && i < to));
        }
        say(t);
      }};
    },
    shot(scene, el) {
      const stop = stops[scene.stop], full = {x: 0, y: 0, w: W, h: H}, still_ = scene.held ? 'still' : '', panes = [];
      el.style.background = scene.look === 'page' || scene.look === 'field' ? PAGE : '#06131a';
      if (scene.look === 'pair') {
        const gap = 3, boxes = upright() ? [{...full, h: (H - gap) / 2}, {...full, y: (H + gap) / 2, h: (H - gap) / 2}] : [{...full, w: (W - gap) / 2}, {...full, x: (W + gap) / 2, w: (W - gap) / 2}];
        scene.shots.forEach((n, k) => panes.push(pane(n, boxes[k], {move: still_ || 'push'})));
      } else if (scene.look === 'full' || scene.look === 'wide') panes.push(pane(scene.shots[0], full, {move: still_ || (scene.look === 'wide' ? 'along' : 'push')}));
      else if (scene.look === 'field') drawChart(el, W, H, scene.stop);
      el.append(...panes.map(one => one.el));
      if (scene.first || scene.words) {
        const block = make('div', 'words ' + scene.look), stay = scene.first ? dated(stop) : [trip.name, stop.name].filter(Boolean).join('\u00a0· '), page_ = scene.look === 'page';
        if (stay) block.appendChild(make('p', 'kicker', stay));
        if (scene.first) rising(block, 'main', fit(stop.name, page_ && !upright() ? W * 0.4 - 52 : W - 46, H * 0.24, nameSize(), 22), 'word').at(9999);
        if (scene.words) block.appendChild(make('p', 'said', quoted(scene.words)));
        el.appendChild(block);
        if (page_) panes.push(beside(scene, block, el));
        else if (scene.look === 'field') { trim(block, below(block)); shadeFor(el, block, PAGE); }
        else settleWords(el, block, panes[0]);
      }
      return {panes, rest: Math.min(scene.dur - 1, 1200), at(t) { for (const one of panes) one.at(t); }};
    },
    end(scene, el, k) {
      const board = $('story-mosaic'), about = [...document.querySelectorAll('#story-end .late')], panel = $('story-actions');
      board.replaceChildren();
      for (const part_ of [$('story-card'), panel]) put(part_, 'transform', 'none');
      const rect = board.getBoundingClientRect(), ours = story.getBoundingClientRect(), wide = rect.width, high = rect.height, left = rect.left - ours.left, top = rect.top - ours.top;
      // Only what is there is in the picture. The best photograph is much larger than the others.
      const best_ = scenes().find(one => one.best);
      let there = shots.map((shot, n) => n).filter(n => here(n) || small(n));
      // With very many, those that are worth most: the others would be too small to see.
      if (there.length > 20) { const most = new Set([...there].sort((a, b) => Number(here(b)) - Number(here(a)) || worth(b) - worth(a) || a - b).slice(0, 20)); there = there.filter(n => most.has(n)); }
      // Of several that are worth as much, one that has the shape of its room, then the one the film stood on longest.
      const hero = there.filter(here).sort((a, b) => worth(b) - worth(a) || Number(tall(b)) - Number(tall(a)) || points(b) - points(a) || Number(tall(b)) - Number(tall(a)) || Number(Boolean(best_ && best_.shots.includes(b))) - Number(Boolean(best_ && best_.shots.includes(a))))[0] ?? -1, list = there.filter(n => n !== hero), boxes = new Map(), gap = 5;
      const ratio = n => n < 0 ? 1.1 : clamp(shapeOf(n), 0.62, 1.7), chart = make('div', 'piece chart');
      const lay_ = (some, area) => pack(some.map(ratio), area.w, area.h, gap).forEach((box, i) => boxes.set(some[i], {...box, x: box.x + area.x, y: box.y + area.y}));
      if (hero < 0) lay_([...list, -1], {x: 0, y: 0, w: wide, h: high});
      else {
        list.splice(Math.floor(list.length / 2), 0, -1);
        const across = wide > high * 1.25, few = list.length < 3, share = few ? 0.68 : list.length > 16 ? 0.5 : 0.6;
        const room = across ? {w: Math.round(Math.min(wide * 0.62, Math.max(wide * 0.4, high * ratio(hero)))), h: high} : {w: few ? wide : Math.round(wide * 0.64), h: Math.round(high * share)};
        boxes.set(hero, {x: 0, y: 0, ...room});
        if (across) lay_(list, {x: room.w + gap, y: 0, w: wide - room.w - gap, h: high});
        else {
          const beside_ = few ? [] : list.splice(0, list.length > 16 ? 4 : list.length > 6 ? 3 : 2);
          const each = (room.h - gap * (beside_.length - 1)) / beside_.length;
          beside_.forEach((n, i) => boxes.set(n, {x: room.w + gap, y: i * (each + gap), w: wide - room.w - gap, h: each}));
          if (list.length) lay_(list, {x: 0, y: room.h + gap, w: wide, h: high - room.h - gap});
        }
      }
      const tiles = new Map();
      for (const [n, box] of boxes) {
        const tile = n < 0 ? chart : make('div', 'piece');
        Object.assign(tile.style, {left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px'});
        board.appendChild(tile);
        if (n < 0) { drawChart(chart, box.w, box.h); continue; }
        const image = here(n) ? stock[n].image.cloneNode(false) : copyOf(small(n)), {f} = shots[n].photo;
        for (const key of ['id', 'class', 'style']) image.removeAttribute(key);
        image.alt = '';
        image.style.objectPosition = f ? f[0] + '% ' + f[1] + '%' : '50% 40%';
        tile.appendChild(image);
        tiles.set(n, {tile, box});
      }
      const buttons = [...panel.children].filter(one => !one.hidden), ground = $('story-ground'), onMap = scene.from !== undefined;
      story.classList.toggle('scrolls', $('story-end').scrollHeight > $('story-end').clientHeight + 2);
      return {panes: [], rest: 9999, tiles, at(t, folding = -1) {
        // The photograph that is on its way has not come to its place yet.
        for (const [n, {tile}] of tiles) put(tile, 'opacity', n === folding ? '0' : '1');
        if (onMap) {
          const back = inOut(part(t, 60, 740)), come = out(part(t, 860, 500));
          near(spots[Math.max(0, scene.from)], mix(CLOSE + 0.04, 1, back), mix(0.8, 0, back), (scenes()[k - 1] || {}).high);
          drawLine(last);
          stops.forEach((stop, i) => pinAs(i, 'dot', 1, back > 0.7));
          put(ground, 'opacity', part(t, 900, 400).toFixed(3));
          put(board, 'opacity', come.toFixed(3));
        } else put(board, 'opacity', '1');
        const words_ = onMap ? 1180 : FOLD + 100;
        about.forEach(one => put(one, 'opacity', part(t, words_, 300).toFixed(2)));
        // The picture stands alone for two seconds. Then what can be done.
        buttons.forEach(one => put(one, 'opacity', part(t, FOLD + ALONE, 300).toFixed(2)));
        put(panel, 'visibility', t > FOLD + ALONE ? 'inherit' : 'hidden');
      }, target: n => { const one = tiles.get(n); return one && {x: one.box.x + left, y: one.box.y + top, w: one.box.w, h: one.box.h}; }};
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
        for (const code in shapes) draw_('path', {class: home.has(code) ? 'land here' : 'land', d: shapes[code], 'vector-effect': 'non-scaling-stroke'}, lands);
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
        if (home.has(country.code) !== only) continue;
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
    // The places of the journey, as far as they are on this side.
    if (glow > 0.5) for (let i = 0; i < stops.length; i++) {
      const u = page.lons[i] * Math.PI / 180, v = stops[i].lat * Math.PI / 180, x = Math.cos(v) * Math.cos(u), y = Math.cos(v) * Math.sin(u), z = Math.sin(v);
      const across = -x * sa + y * ca, inward = x * ca + y * sa, front = inward * cb + z * sb, up = z * cb - inward * sb;
      if (front < 0.05) continue;
      pen.fillStyle = '#fffaf0';
      pen.beginPath(); pen.arc(cx + across * r, cy - up * r, 2.6 * scale, 0, 7); pen.fill();
    }
  };

  // ---- The film on screen. `cur` is the scene that is shown, `since` the moment it came, `from` the one it came
  // after, and `way` how it came: by a cut, out of its pin, or folding into the last picture.
  let film = null, base = null, T = 0, cur = 0, since = 0, from = -1, leftAt = 0, way = 'cut';
  let open_ = false, paused = false, held = false, frameAsked = 0, before = 0, opener = null, told = '', homeless = false, taught = false, pressed = false;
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
  // A scene can be shown when each of its photographs is there, large, and ready to be drawn.
  const ready = k => {
    const scene = scenes()[k];
    if (!scene.shots.length) return true;
    if (!scene.shots.every(here)) return false;
    const {panes} = build(k);
    for (const one of panes) one.take();
    return panes.every(one => one.image);
  };
  const enterAt = (k, at_ = null) => {
    const list = scenes(), was = cur, prior = list[was], scene = list[k];
    leftAt = Math.max(0, T - since);
    from = was === k ? -1 : was;
    if (at_ !== null) T = scene.start + at_;
    since = at_ === null ? T : scene.start;
    cur = k;
    way = from < 0 || still() ? 'cut' : prior.kind === 'route' && scene.kind === 'shot' && scene.shots.length && k > was ? 'pin' : scene.kind === 'end' && prior.kind === 'shot' && prior.shots.length ? 'fold' : 'cut';
    if (scene.kind !== 'globe' && isMap(scene) && !mode) settle(apple && apple.ready ? 'sat' : 'drawn');
    if (way === 'cut' && scene.match && from >= 0 && prior.stop === scene.stop && at_ === null) {
      // A matched cut goes on from where the view of the one before it was.
      const old = build(from).panes, now = build(k).panes;
      if (old.length && now.length) now[0].begin = Math.min(1.08, old[old.length - 1].z);
    }
    scene.way = way === 'cut' && scene.match ? 'match' : way;
    story.dataset.cut = scene.way;
  };
  const render = () => {
    const k = cur, scene = scenes()[k], t = T - since, calm = still(), made = build(k), map = isMap(scene);
    if (scene.kind === 'globe' && !mode && t > scene.dur * 0.56) settle(apple && apple.ready ? 'sat' : 'drawn');
    const under = way === 'pin' && t < OPEN ? from : -1, over = way === 'fold' && t < FOLD ? from : -1, show = new Set([k]);
    if (under >= 0) { build(under).at(leftAt + t, t); show.add(under); }
    if (over >= 0) {
      const old = build(over), scene_ = scenes()[over], n = scene_.shots[scene_.shots.length - 1], room = made.target(n);
      made.at(t, n);
      if (room) { fold(old.el, inOut(part(t, 0, FOLD)), old.panes[old.panes.length - 1].box, room); put(old.el, 'zIndex', String(k + 2)); show.add(over); }
    } else made.at(calm ? scene.kind === 'end' ? t + FOLD : scene.kind === 'flash' ? t : made.rest : t);
    if (scene.kind !== 'end') {
      if (under >= 0) bubble(made.el, out(part(t, 0, OPEN)) * 0.94 + part(t, 0, OPEN) * 0.06, seen(scene.stop));
      else { put(made.el, 'transform', 'none'); put(made.el, 'clipPath', 'none'); }
      put(made.el, 'zIndex', String(k + 1));
      if (scene.kind !== 'globe') put(made.el, 'opacity', '1');
    }
    for (const [n, one] of live) put(one.el, 'visibility', show.has(n) ? 'visible' : 'hidden');
    // Behind the photographs the map is covered; and Apple's is covered until it is finished, after a screen has turned.
    const late = mode === 'sat' && !(apple && apple.ready), shut = !(map || under >= 0) || late;
    if (shut) put($('story-ground'), 'opacity', '1');
    put($('story-ground'), 'visibility', shut || scene.kind === 'end' ? 'visible' : 'hidden');
    put($('story-end'), 'visibility', scene.kind === 'end' ? 'visible' : 'hidden');
    story.classList.toggle('is-end', scene.kind === 'end');
    story.classList.toggle('folding', over >= 0);
    // The link of Apple's map can be reached while the map is seen, and only then.
    const reach = map && mode === 'sat' && !late && scene.kind !== 'globe' && scene.kind !== 'end';
    if (story.classList.contains('is-map') !== reach) {
      if (!reach && $('story-map').contains(document.activeElement)) $('story-close').focus({preventScroll: true});
      story.classList.toggle('is-map', reach);
      $('story-map').inert = !reach;
    }
    // What comes next is made ready; what is past goes. The last picture is laid out while the last photograph stands,
    // from what is there by then.
    for (const n of [k + 1, k + 2, k + 3]) if (scenes()[n] && !(scenes()[n].kind === 'end' && n > k + 1) && !(scenes()[n].shots.length && !scenes()[n].shots.every(here))) build(n);
    for (const n of [...live.keys()]) if (n !== from && (n < k - 1 || n > k + 4)) drop(n);
    // Nothing comes after the last picture. Whoever stood on a control that goes stands on the first action once
    // that is there.
    const on = document.activeElement, over_ = T >= film.long;
    if (scene.kind === 'end' && on === $('story-next')) { homeless = true; $('story-close').focus({preventScroll: true}); }
    if (over_ && (on === $('story-hold') || (homeless && on === $('story-close')))) $('story-all').focus({preventScroll: true});
    if (over_ || scene.kind !== 'end') homeless = false;
    $('story-next').hidden = scene.kind === 'end';
    $('story-hold').hidden = over_;
    bars();
    speak(k);
  };

  // ---- Where the film is: one thin line, a part for each place.
  let marks = [];
  const buildBars = () => {
    const starts = scenes().filter((scene, k) => k === 0 || isPlace(scene) || scene.kind === 'end').map(scene => scene.start), cut = starts.length > 14 ? [0] : starts;
    $('story-bars').replaceChildren();
    marks = cut.map((start, i) => {
      const bar = make('span'), fill = make('i'), to = cut[i + 1] ?? film.long;
      bar.style.flexGrow = to - start;
      bar.appendChild(fill);
      $('story-bars').appendChild(bar);
      return {fill, start, to};
    });
  };
  const bars = () => { for (const {fill, start, to} of marks) put(fill, 'transform', 'scaleX(' + part(T, start, to - start).toFixed(4) + ')'); };
  // Said once for each scene, for whoever hears the film.
  const speak = k => {
    const scene = scenes()[k], stop = scene.stop === undefined ? null : stops[scene.stop];
    const text = scene.kind === 'title' || scene.kind === 'flash' ? words.title + '. ' + words.when + '. ' + brief(trip.line)
      : scene.kind === 'route' ? figures.map(figure).join(', ') + '.' + (film.part ? ' ' + film.part + ' of the places are in this film.' : '')
      : isPlace(scene) ? [stop.name, dated(stop), scene.words].filter(Boolean).join('. ')
      : scene.kind === 'shot' ? (scene.shots.length > 1 ? scene.shots.length + ' photos' : 'Photo ' + (shotsAt[scene.stop].indexOf(scene.shots[0]) + 1) + ' of ' + shotsAt[scene.stop].length) + ', ' + stop.name + (scene.words ? '. ' + scene.words : '')
      : scene.kind === 'end' ? 'The end. ' + words.title + '. ' + knows : '';
    if (text && text !== told) { told = text; $('story-status').textContent = text; }
  };

  // ---- The clock. It never waits. When the next scene cannot be shown yet, the one on the screen stays in its time,
  // for a little; then the film goes on with the next one that is there, and what was left out is gone.
  const running = () => open_ && !paused && !held && T < film.long;
  const ask = () => { if (!frameAsked && running()) { before = 0; frameAsked = requestAnimationFrame(tick); } };
  const advance = next => {
    T = Math.min(film.long, next);
    const k = cur, list = scenes(), one = list[k];
    if (indexAt(T) <= k) return;
    const coming_ = list[k + 1], over = T - one.start - one.dur, stayed = T - since;
    if (coming_.shots.every(here)) {
      // The end is only gone to while nothing better is on its way.
      const waits = coming_.kind === 'end' && one.kind === 'shot' && one.shots.length && shots.some((shot, n) => shot.stop >= one.stop && state(n) === 'asked' && !waited(n)) && stayed < 2600 && T + coming_.dur < said;
      if (!waits && (ready(k + 1) || over > 1200)) { enterAt(k + 1); replan(); }
      return;
    }
    const seen_ = new Set(list.slice(0, k + 1).filter(scene => scene.kind === 'shot').flatMap(scene => scene.shots));
    const other = shots.some((shot, n) => here(n) && !seen_.has(n) && n !== sure.title && shot.stop >= (one.stop ?? 0));
    if (!other && stayed < 3200 && shots.some((shot, n) => state(n) === 'asked' && !waited(n))) return;
    for (const n of coming_.shots) if (!here(n)) get(n).passed = true;
    replan();
  };
  // The rest of the film, made from what is there by now. What has been seen stays as it was; a place says its name on
  // the first photograph that is seen of it; and the whole never is longer than Play said.
  const replan = () => {
    const head = scenes().slice(0, cur + 1), one = head[cur], order = ['flash', 'title', 'globe', 'route'];
    if (one.kind === 'end' || film.bare && one.kind === 'hop') return;
    const fresh = programme(asked || undefined), shown = new Set(head.filter(scene => scene.kind === 'shot').flatMap(scene => scene.shots)), named_ = new Set(head.filter(scene => scene.first).map(scene => scene.stop));
    let tail = (one.kind === 'shot' ? fresh.bare ? scenes().slice(-1) : fresh.scenes.filter(scene => scene.kind === 'end' || (scene.kind === 'shot' && scene.stop >= one.stop))
      : fresh.scenes.filter(scene => !order.includes(scene.kind) || order.indexOf(scene.kind) > order.indexOf(one.kind))).map(scene => ({...scene}));
    tail = tail.filter(scene => {
      const had = scene.shots.length;
      if (scene.kind !== 'shot') return true;
      scene.shots = scene.shots.filter(n => !shown.has(n));
      if (had > 1 && scene.shots.length === 1) scene.look = 'wide';
      return scene.shots.length || (!had && !named_.has(scene.stop));
    });
    const start = Math.max(one.start + one.dur, T), settle_ = () => {
      const told_ = new Set(named_);
      let at_ = start, from_ = -1;
      for (const scene of tail) {
        if (scene.kind === 'shot') { scene.first = !told_.has(scene.stop); told_.add(scene.stop); scene.dur = lengthOf(scene); }
        if (scene.kind === 'hop') { scene.from = from_; from_ = scene.to; }
        if (scene.kind === 'end' && scene.from !== undefined) scene.from = from_;
        scene.start = at_;
        at_ += scene.dur;
      }
      return at_;
    };
    let long = settle_();
    while (said && long > said + 1) {
      const spare = tail.filter(scene => scene.kind === 'shot' || scene.kind === 'hop').map(scene => ({scene, value: (scene.k || 0) + (scene.words ? 2 : 0) + (scene.first ? 3 : 0) + (scene.best ? 3 : 0)})).sort((a, b) => a.value - b.value);
      if (!spare.length) break;
      const brief_ = spare.find(({scene}) => scene.kind === 'shot' && !scene.words && !scene.first && !scene.held && scene.k > 0 && scene.look !== 'pair');
      if (brief_) brief_.scene.k = 0; else tail.splice(tail.indexOf(spare[0].scene), 1);
      long = settle_();
    }
    const print = list => JSON.stringify(list.map(scene => [scene.kind, scene.stop, scene.shots, scene.first, scene.start, scene.dur]));
    if (print(tail) === print(scenes().slice(cur + 1))) return;
    for (const k of [...live.keys()]) if (k > cur) drop(k);
    film = {...fresh, scenes: [...head, ...tail], long};
    buildBars();
  };
  const tick = now => {
    frameAsked = 0;
    if (!running() || gone()) return;
    const passed = before ? Math.min(120, now - before) : 0;
    before = now;
    advance(T + passed);
    render();
    if (running()) frameAsked = requestAnimationFrame(tick);
  };
  // A photograph has come, or the map: what waits for it takes it, and a screen that stands still is drawn again.
  scheduled = () => {
    for (const {panes} of live.values()) for (const one of panes) one.take();
    if (!open_ || running() || gone()) return;
    requestAnimationFrame(() => { if (open_ && !gone()) render(); });
  };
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
    render();
    ask();
  };
  // A pause stands on a moment at which the screen can be read, and the film goes on from that moment.
  const goTo = k => { enterAt(k, paused ? clamp(build(k).rest || 0, 0, scenes()[k].dur - 1) : 0); render(); ask(); };
  // A tap goes from one thing to look at to the next. What is not there is not stopped at.
  const steps = () => scenes().map((scene, k) => k).filter(k => { const scene = scenes()[k]; return scene.kind !== 'globe' && scene.kind !== 'flash' && scene.shots.every(here); });
  const step = by => { const list = steps(), k = by > 0 ? list.find(one => one > cur) : list.filter(one => one < cur).pop(); if (k !== undefined) goTo(k); else if (by < 0) goTo(0); };
  const leap = by => {
    // The first photograph that is there of each place.
    const list = steps().filter((k, i, all) => scenes()[k].stop !== undefined && !(i && scenes()[all[i - 1]].stop === scenes()[k].stop)), end = scenes().length - 1;
    if (by > 0) { goTo(list.find(k => k > cur) ?? end); return; }
    const past = list.filter(k => k <= cur);
    if (scenes()[cur].stop !== undefined) past.pop();
    goTo(past.length ? past[past.length - 1] : 0);
  };

  // ---- Opening and closing.
  const clear = () => { for (const k of [...live.keys()]) drop(k); scenery.replaceChildren(); };
  const stageUp = () => {
    measure();
    buildLand();
    buildRoute();
    for (const face of faces) face.room = null;
    setFrame();
    buildApple();
    buildBars();
  };
  let asked = null;
  const chapter = (list, {stop, shot = -1}) => { const own = list.findIndex(scene => shot >= 0 ? scene.kind === 'shot' && scene.shots.includes(shot) : isPlace(scene) && scene.stop === stop); return own; };
  // The film as it can be made now, from what is there.
  const prepare = () => {
    Object.assign(sure, {title: titleShot, glimpses: null, bare: false});
    if (!shots.length) return;
    if (!here(titleShot)) sure.title = shots.map((shot, n) => n).filter(here).sort((a, b) => Number(tall(b)) - Number(tall(a)) || a - b)[0] ?? -1;
    sure.glimpses = glimpsesFor(sure.title, here);
  };
  const open = async (from_, where = {}) => {
    if (!stops.length || gone() || open_ || pressed) return;
    // Play waits for the first photographs: this long, and on a slow line until a few are there (`whenReady`).
    pressed = true;
    if (page.waiting) page.waiting(from_, true);
    try { await whenReady(where, where.stop >= 0 ? 2500 : 4000); } finally { pressed = false; if (page.waiting) page.waiting(from_, false); }
    if (gone() || open_) return;
    opener = from_ || null;
    story.hidden = false;
    story.className = '';
    measure();
    prepare();
    base = film = programme();
    asked = null;
    let start = 0;
    if (where.stop >= 0) {
      if (chapter(film.scenes, where) < 0) { asked = {shot: -1, ...where}; film = programme(asked); }
      const found = [chapter(film.scenes, where), film.scenes.findIndex(scene => scene.stop === where.stop && scene.shots.every(here)), film.scenes.findIndex(scene => scene.stop >= where.stop && scene.shots.every(here))];
      start = found.find(k => k >= 0 && scenes()[k].shots.every(here)) ?? 0;
    }
    held = false;
    told = '';
    mode = '';
    cur = start;
    from = -1;
    T = since = film.scenes[start].start;
    way = 'cut';
    open_ = true;
    playing(true);
    $('story-hint').hidden = true;
    page.enter(close, 'body > header, main, #to-map, #viewer, body > footer');
    stageUp();
    reveal();
    enterAt(start, 0);
    render();
    $('story-close').focus();
    ask();
  };
  function close() {
    open_ = false;
    cancelAnimationFrame(frameAsked);
    frameAsked = 0;
    clear();
    dropApple();
    mode = '';
    Object.assign(sure, {title: titleShot, glimpses: null, bare: false});
    for (const face of faces) { face.mark.replaceChildren(); face.shot = undefined; face.state = null; }
    $('story-mosaic').replaceChildren();
    hands.clear();
    press = null;
    story.hidden = true;
    if (!page.returning() && !gone() && opener) opener.focus({preventScroll: true});
    if (page.closed) page.closed();
  }
  // Ready when the first photographs are there and can be drawn, or cannot be had, or after a while in any case.
  const whenReady = (where, most) => new Promise(done => {
    if (!shots.length) { done(); return; }
    load();
    let list = first;
    if (where.stop >= 0) {
      const {scenes: all} = programme({shot: -1, ...where}), k = Math.max(0, chapter(all, where));
      list = all.slice(k, k + 2).flatMap(scene => scene.shots);
      for (const n of list) get(n);
    }
    // On a slow line the wait goes on until there is something to begin with: a film without photographs is only for
    // a trip whose photographs do not come.
    const from = performance.now(), enough = Math.min(where.stop >= 0 ? 1 : 3, list.length);
    const look_ = () => {
      const waited_ = performance.now() - from;
      if (gone() || settled(list) >= list.length || waited_ > 10000 || waited_ > most && list.filter(here).length >= enough) done(); else setTimeout(look_, 50);
    };
    look_();
  });

  // ---- The hand: a tap at the sides steps, in the middle it pauses; a swipe goes from place to place, and one
  // downwards closes the film; a finger that rests holds it.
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
      if (dy > 80 && dy > Math.abs(dx) * 1.4) { page.leave(); return; }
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
    clear();
    prepare();
    base = film = programme();
    asked = null;
    told = '';
    // Another showing: Apple's map has another chance to be there in time.
    if (mode === 'drawn') { mode = ''; reveal(); buildApple(); }
    buildBars();
    playing(true);
    cur = 0;
    enterAt(0, 0);
    render();
    ask();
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
    const scene = scenes()[cur], share = clamp((T - scene.start) / scene.dur, 0, 0.999), ended = T >= film.long;
    clear();
    base = programme();
    film = asked ? programme(asked) : base;
    const same = scenes().findIndex(one => one.kind === scene.kind && one.stop === scene.stop && one.to === scene.to && (!scene.shots.length || one.shots.includes(scene.shots[0])));
    const k = same >= 0 ? same : Math.max(0, scenes().findIndex(one => one.stop !== undefined && one.stop >= (scene.stop ?? 0) && one.shots.every(here)));
    dropApple();
    stageUp();
    cur = k;
    enterAt(k, 0);
    T = ended ? film.long : scenes()[k].start + (same >= 0 ? share * scenes()[k].dur : 0);
    render();
    ask();
  };
  new ResizeObserver(() => { if (!open_) return; clearTimeout(turning); turning = setTimeout(relay, 120); }).observe(story);
  page.motion.addEventListener('change', () => { if (!open_) return; W = 0; relay(); });

  // ---- The last screen's words: the trip, one line of figures, and what only the sender's history knows.
  $('story-end-title').textContent = words.title;
  $('story-end-line').textContent = figures.map(figure).join(' · ');
  $('story-end-knows').textContent = knows;
  $('story-all').textContent = trip.photos ? (trip.photos === 1 ? 'See the photo' : 'See all ' + trip.photos + (trip.trimmed ? ' shared photos' : ' photos')) : 'See the whole trip';
  $('story-all').onclick = () => { opener = null; page.readJournal(); };

  return {
    open, key,
    isOpen: () => open_,
    // How long the film is on this screen.
    // It is rounded up, and it only ever becomes less: the film is never longer than what has been said.
    seconds() {
      if (open_) return Math.ceil(said / 1000);
      measure();
      const size = [W, H, still()].join();
      if (size !== sized) { sized = size; said = 0; }
      return (said = Math.ceil(programme().long / 1000 - 0.01) * 1000) / 1000;
    },
    // Its photographs, asked for as soon as the page opens; with `only` no more than that many.
    load(only) { if (!open_ && shots.length) { measure(); load(only); } },
    // How much of what it begins with is there, from 0 to 1.
    share: () => first.length ? settled(first) / first.length : 1,
    mapLost() { if (open_ && mode !== 'drawn') { settle('drawn'); render(); } },
    // Fresh addresses have come. One that could not be had is asked for again; where it is not certain that a
    // photograph is the same one, all of them are.
    renewed(again) {
      const had = stock.some(Boolean);
      stock.forEach((one, n) => { if (one && (again || one.state === 'lost')) stock[n] = null; });
      if (again && open_) { clear(); }
      if (had) load();
      if (open_) render();
    }
  };
};
