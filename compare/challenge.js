// Public catalogue only. A link identifies one topic and an all-time number.
// A topic's name and scope come from this list, never from untrusted text.
// The second shape of link (v2) may also carry the sender's countries, all or
// some of them, and a first name. Both are shown as text only.
const challenge = (() => {
  const topics = new Map([
    ["countries", ["Countries visited", 197, "countries"]],
    ["states", ["US states", 51, "states"]],
    ["wonders", ["New seven wonders", 7, "wonders"]],
    ["parks", ["US national parks", 64, "parks"]],
    ["geoparks", ["UNESCO Global Geoparks", 241, "geoparks"]],
    ["territories", ["Territories", 53, "territories"]],
    ["continents", ["Continental Explorer", 7, "continents"]],
    ["riviera", ["Riviera by the sea", 5, "places", ["Nice", "Cannes", "Antibes", "Menton", "Saint-Tropez"]]],
    ["loire", ["Along the Loire", 6, "places", ["Orléans", "Blois", "Amboise", "Tours", "Saumur", "Nantes"]]],
    ["andalusia", ["Andalusia’s old cities", 5, "places", ["Seville", "Córdoba", "Granada", "Málaga", "Cádiz"]]],
    ["camino", ["Camino towns", 5, "places", ["Pamplona", "Logroño", "Burgos", "León", "Santiago de Compostela"]]],
    ["pacific", ["Pacific coast road trip", 5, "places", ["San Diego", "Los Angeles", "Santa Barbara", "Monterey", "San Francisco"]]],
    ["music", ["American music cities", 6, "places", ["New Orleans", "Memphis", "Nashville", "Chicago", "Detroit", "New York City"]]],
    ["tuscany", ["Tuscan hill towns", 4, "places", ["San Gimignano", "Volterra", "Montepulciano", "Cortona"]]],
    ["art", ["Italian art cities", 5, "places", ["Rome", "Florence", "Venice", "Milan", "Naples"]]],
    ["aegean", ["Aegean escapes", 5, "places", ["İzmir", "Çeşme", "Kuşadası", "Bodrum", "Marmaris"]]],
    ["sultans", ["Cities of the sultans", 5, "places", ["Istanbul", "Bursa", "Edirne", "Manisa", "Amasya"]]],
    ["caribbean", ["Caribbean Mexico", 4, "places", ["Cancún", "Cozumel", "Playa del Carmen", "Tulum"]]],
    ["colour", ["Mexico in colour", 5, "places", ["Mexico City", "Puebla", "Oaxaca", "Guanajuato", "San Miguel de Allende"]]],
    ["university", ["University towns", 4, "places", ["Oxford", "Cambridge", "Durham", "St Andrews"]]],
    ["seaside", ["The British seaside", 5, "places", ["Brighton", "Bournemouth", "Blackpool", "Whitby", "St Ives"]]],
    ["castles", ["Japanese castle towns", 5, "places", ["Himeji", "Matsumoto", "Hikone", "Matsuyama", "Kōchi"]]],
    ["springs", ["Hot spring towns", 4, "places", ["Beppu", "Atami", "Kusatsu", "Hakone or Yugawara"]]],
    ["islands", ["Aegean island towns", 4, "places", ["Rhodes", "Mykonos", "Mytilene", "Chios"]]],
    ["ancient", ["Cities of ancient Greece", 5, "places", ["Athens", "Corinth or Ancient Corinth", "Sparta", "Árgos", "Thebes"]]],
    ["hanse", ["Hanseatic ports", 5, "places", ["Hamburg", "Bremen", "Lübeck", "Rostock", "Stralsund"]]],
    ["romantic", ["Romantic Road towns", 5, "places", ["Würzburg", "Rothenburg ob der Tauber", "Dinkelsbühl", "Augsburg", "Füssen"]]],
    ["alpine", ["Alpine ski towns", 5, "places", ["Kitzbühel", "St Anton am Arlberg", "Zell am See", "Schladming", "Mayrhofen"]]],
    ["austria-danube", ["Austria along the Danube", 4, "places", ["Linz", "Melk", "Krems an der Donau", "Vienna"]]],
    ["north", ["Northern Thailand", 5, "places", ["Chiang Mai", "Chiang Rai", "Pai", "Lampang", "Nan"]]],
    ["gulf", ["Gulf of Thailand coast", 5, "places", ["Hua Hin", "Cha-am", "Pattaya", "Rayong", "Chumphon"]]],
    ["waves", ["Portuguese surf towns", 4, "places", ["Nazaré", "Peniche", "Ericeira", "Sagres"]]],
    ["alentejo", ["Alentejo towns", 5, "places", ["Évora", "Beja", "Estremoz", "Elvas", "Moura"]]],
    ["red-sea", ["Red Sea ports", 4, "places", ["Jeddah", "Yanbu", "Jizan", "Duba"]]],
    ["oases", ["Oases and old towns", 5, "places", ["AlUla", "Ha'il", "Tabuk", "Najrān", "Al Hufūf"]]],
    ["straits", ["The Straits of Malacca", 4, "places", ["George Town", "Malacca", "Klang", "Port Dickson"]]],
    ["borneo", ["Malaysian Borneo", 5, "places", ["Kuching", "Miri", "Kota Kinabalu", "Sandakan", "Tawau"]]],
    ["silk", ["Cities of the Silk Road", 5, "places", ["Xi’an", "Lanzhou", "Dunhuang", "Turpan", "Kashgar"]]],
    ["yangtze", ["On the Yangtze", 4, "places", ["Chongqing", "Wuhan", "Nanjing", "Shanghai"]]],
    ["emirates", ["Across the Emirates", 7, "places", ["Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"]]],
    ["east-coast", ["East coast towns", 4, "places", ["Dibba Al-Fujairah", "Khor Fakkan", "Kalbā", "Fujairah"]]],
    ["winelands", ["Cape Wine Towns", 5, "places", ["Stellenbosch", "Franschhoek", "Paarl", "Wellington", "Robertson"]]],
    ["route-62", ["Route 62 in the Klein Karoo", 5, "places", ["Montagu", "Barrydale", "Calitzdorp", "Oudtshoorn", "De Rust"]]],
    ["shores", ["Both Shores", 3, "pairs", ["Copenhagen + Malmö", "Tarifa + Tangier", "Dover + Calais"]]],
    ["danube", ["Danube Capitals", 4, "places", ["Vienna", "Bratislava", "Budapest", "Belgrade"]]],
    ["surf", ["Surf towns of the world", 7, "places", ["Nazaré", "Taghazout", "Jeffreys Bay", "Byron Bay", "Santa Cruz", "Florianópolis", "Kuta"]]],
    ["desert", ["Desert cities", 6, "places", ["Aswan", "Dubai", "Las Vegas, Nevada & the Strip", "Ica", "Jaisalmer", "Swakopmund"]]],
    ["games", ["Nine cities of sport", 9, "places", ["Athens", "London", "Paris", "Los Angeles", "Mexico City", "Sydney", "Beijing", "Rio de Janeiro", "Tokyo"]]]
  ]);
  function encode(id, count) {
    if (!topics.has(id) || !Number.isInteger(count) || count < 1 || count > topics.get(id)[1]) return null;
    return 'v1.' + btoa(id + '.' + count).replace(/=+$/, '');
  }
  function decode(fragment) {
    if (fragment.startsWith('v2.')) return decodeSecond(fragment);
    if (!/^v1\.[a-zA-Z0-9]{1,64}$/.test(fragment)) return null;
    try {
      const [id, number] = atob(fragment.slice(3)).split('.');
      const count = Number(number);
      if (encode(id, count) === fragment) return {id, count, codes: null, name: null, fragment};
    } catch { /* Truncated links offer a fresh start. */ }
    return null;
  }
  // "topic.count.CODES.name" in base64url, as the app writes it. CODES are
  // two capital letters each, sorted, never more than the count. Anything
  // else is somebody else's link.
  function decodeSecond(fragment) {
    if (!/^v2\.[A-Za-z0-9_-]{1,1397}$/.test(fragment)) return null;
    try {
      const body = fragment.slice(3).replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(body + '='.repeat((4 - body.length % 4) % 4)), c => c.charCodeAt(0));
      const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
      const a = text.indexOf('.'), b = text.indexOf('.', a + 1), c = text.indexOf('.', b + 1);
      if (a < 1 || b < 0 || c < 0) return null;
      const id = text.slice(0, a), number = text.slice(a + 1, b), list = text.slice(b + 1, c), name = text.slice(c + 1);
      if (!topics.has(id) || !/^[1-9][0-9]{0,3}$/.test(number)) return null;
      const count = Number(number);
      if (count > topics.get(id)[1] || (!list && !name)) return null;
      let codes = null, credited = 0;
      if (list) {
        // The list names countries the sender has been to. "+n" after a whole
        // list says how many more are in the total, counted through a territory.
        const parts = /^((?:[A-Z]{2})+)(?:\+([1-9][0-9]{0,2}))?$/.exec(list);
        if (id !== 'countries' || !parts || parts[1].length > count * 2) return null;
        codes = parts[1].match(/[A-Z]{2}/g);
        for (let i = 1; i < codes.length; i++) if (codes[i - 1] >= codes[i]) return null;
        if (parts[2]) {
          credited = Number(parts[2]);
          if (codes.length + credited !== count) return null;
        }
      }
      if (name !== name.trim() || letters(name) > 24 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(name)) return null;
      return {id, count, codes, credited, name: name || null, fragment};
    } catch { /* A damaged link offers a fresh start. */ }
    return null;
  }
  function letters(text) {
    if (typeof Intl === 'object' && Intl.Segmenter) return [...new Intl.Segmenter().segment(text)].length;
    return Math.ceil([...text].length / 3);
  }
  // A flag from two letters. Shown as text, so nothing is fetched.
  function flag(code) {
    return String.fromCodePoint(0x1F1E6 + code.charCodeAt(0) - 65, 0x1F1E6 + code.charCodeAt(1) - 65);
  }
  // Three answers to pick from. The right one is first, second or third
  // depending on the number itself, so it is not always in the middle.
  function options(count, max) {
    const step = Math.max(1, Math.round(count * 0.3));
    const low = Math.max(1, Math.min(count - step * (count % 3), max - 2 * step));
    let list = [low, low + step, low + 2 * step];
    if (!list.includes(count) || list[2] > max) {
      const start = Math.max(1, Math.min(count - count % 3, max - 2));
      list = [start, start + 1, start + 2];
    }
    return list;
  }
  function question(id) {
    if (id === 'countries') return 'Guess how many countries I’ve visited.';
    if (id === 'shores') return 'How many pairs of shores have I visited?';
    const [, , unit, members] = topics.get(id);
    return 'How many ' + (members ? 'of these ' : '') + unit + ' have I visited?';
  }
  function ranges(max) {
    if (max === 197) return [[1,10],[11,20],[21,30],[31,40],[41,197]];
    const step = Math.ceil(max / 5);
    const groups = [];
    for (let i=1; i<=max; i+=step) groups.push([i, Math.min(i+step-1,max)]);
    return groups;
  }
  function validInput(input, max, minimum) {
    const value = input.trim();
    if (!/^(0|[1-9][0-9]{0,2})$/.test(value)) return null;
    return Number(value) <= max && Number(value) >= minimum ? Number(value) : null;
  }
  function compare(mine, theirs, name) {
    const delta = mine - theirs;
    if (!delta) return 'You’re tied!';
    return delta > 0 ? 'You’ve visited ' + delta + ' more.' : (name || 'Your friend') + ' has visited ' + (-delta) + ' more.';
  }
  return {topics, encode, decode, question, ranges, options, flag, validInput, compare};
})();
