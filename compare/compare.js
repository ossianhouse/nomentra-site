(() => {
  const $ = id => document.getElementById(id);
  // A friend's link is kept for this tab only, so that coming back from the
  // App Store, or a reload, still finds the friend's question.
  const kept = (() => { try { return sessionStorage.getItem('compare.link') || ''; } catch { return ''; } })();
  const hash = location.hash.slice(1) || kept;
  const creating = hash.startsWith('new.');
  const incoming = challenge.decode(creating ? hash.slice(4) : hash);
  const play = incoming && !creating;
  const who = play ? incoming.name : null;
  const friend = who || 'your friend';
  try {
    if (play) sessionStorage.setItem('compare.link', incoming.fragment);
    else if (location.hash) sessionStorage.removeItem('compare.link');
  } catch { /* Private browsing: the open page still holds the question. */ }
  const id = incoming?.id || 'countries';
  const [title, max, unit, members] = challenge.topics.get(id);
  const country = id === 'countries';
  const question = challenge.question(id);
  const message = country ? question : title + ' · ' + question;
  let url = null;
  // Keep the comparison local. Strip the answer from history and outgoing navigation.
  if (location.hash) history.replaceState(null, '', location.pathname);
  window.addEventListener('hashchange', () => location.reload());
  $('invalid').hidden = !hash || !!incoming;
  $('context').textContent = (play ? (who ? 'From ' + who + ' · ' : '') + title : 'Challenge a friend') + ' · All time';
  $('question').textContent = play ? question : country ? 'How many countries have you visited?' : title;
  $('ask').textContent = play ? 'How many have you visited?' : 'Your all-time total';
  $('limit').textContent = 'Enter ' + (play ? '0' : '1') + ' to ' + max + ' ' + unit + '.';
  $('find-count').hidden = !country;
  if (id === 'states') {
    $('guess-hint').textContent += ' Washington, DC counts too.';
    $('limit').textContent += ' Include Washington, DC.';
  }
  if (members) {
    const details = document.createElement('details');
    const label = document.createElement('summary');
    label.textContent = 'See the ' + max + ' ' + unit;
    const content = document.createElement('p');
    content.textContent = members.join(' · ');
    details.append(label,content);
    $('guess').before(details);
  }
  if (id === 'states') {
    $('map-link').href = '../states/';
    $('map-link').textContent = 'Make a US map';
  }
  if (play) {
    $('guess').hidden = false;
    $('guess-hint').textContent = 'Pick one to see ' + (who ? who + '’s' : 'your friend’s') + ' answer.';
    for (const option of challenge.options(incoming.count, max)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = option;
      button.onclick = () => {
        $('guess').hidden = true;
        $('verdict').textContent = option === incoming.count ? 'You got it!' : 'You guessed ' + option + '.';
        $('answer').textContent = (who || 'Your friend') + ' visited ' + incoming.count + ' of ' + max + ' ' + unit + '.';
        $('reveal').hidden = $('entry').hidden = false;
        if (country) handOver();
        $('reveal').focus();
      };
      $('ranges').append(button);
    }
  } else {
    $('entry').hidden = false;
    $('compare').textContent = 'Preview invitation';
    if (incoming) $('number').value = incoming.count;
  }
  // The second discovery: which countries the two share. Only the app can
  // find it, from the person's own photos, so the friend's question goes
  // along: by the button that opens the app, or by the copied link.
  function handOver() {
    const link = 'https://nomentra.app/compare/#' + incoming.fragment;
    $('ask').textContent = 'No iPhone? Type your total';
    // A reply may carry only the countries the two share.
    const part = incoming.codes && incoming.codes.length + (incoming.credited || 0) < incoming.count;
    $('shared').textContent = part
      ? (who || 'Your friend') + ' shared ' + incoming.codes.length + ' of ' + incoming.count + ' countries.'
      : incoming.codes
        ? 'Which of ' + (who ? who + '’s ' : 'your friend’s ') + incoming.count + ' have you visited too?'
        : 'How many have you visited?';
    if (incoming.codes) {
      $('flags').textContent = incoming.codes.map(challenge.flag).join(' ');
      $('flags').hidden = false;
    }
    $('open-app').textContent = 'Open my comparison with ' + friend;
    $('open-app').href = 'nomentra://compare/#' + incoming.fragment;
    // The link travels on the clipboard through the App Store, for the
    // app's Paste button. A refusal changes nothing else.
    $('get-app').onclick = () => { try { navigator.clipboard.writeText(link).catch(() => {}); } catch { /* No clipboard here. */ } };
    $('copy-question').onclick = async () => {
      try {
        await navigator.clipboard.writeText(link);
        $('kept').textContent = 'Link copied. In Nomentra, open Invite a friend and press Paste.';
      } catch {
        $('kept').textContent = 'Copying is unavailable here. Use the link in ' + (who ? who + '’s' : 'your friend’s') + ' message.';
      }
    };
    $('handover').hidden = false;
  }
  function reset() {
    url = null;
    $('status').textContent = $('link').value = '';
    for (const name of ['result','invitation','link','error']) $(name).hidden = true;
    $('number').removeAttribute('aria-invalid');
    $('find-count').hidden = !country;
  }
  $('number').oninput = reset;
  $('entry').onsubmit = event => {
    event.preventDefault();
    reset();
    const count = challenge.validInput($('number').value, max, play ? 0 : 1);
    if (count === null) {
      $('error').textContent = 'Use a whole number from ' + (play ? '0' : '1') + ' to ' + max + '.';
      $('error').hidden = false;
      $('number').setAttribute('aria-invalid','true');
      $('number').focus();
      return;
    }
    if (play) {
      $('summary').textContent = challenge.compare(count, incoming.count, who);
      $('theirs-name').textContent = who || 'Your friend';
      $('mine').textContent = count;
      $('theirs').textContent = incoming.count;
      $('find-count').hidden = true;
      $('result').hidden = false;
      $('result').focus();
    }
    if (!count) return;
    url = 'https://nomentra.app/compare/#' + challenge.encode(id,count);
    $('message').textContent = message;
    $('disclosure').textContent = 'Anyone with this link can reveal your answer (' + count + ' of ' + max + ' ' + unit + '). It includes only the challenge and your total.';
    $('invitation').hidden = false;
    $('send').hidden = !navigator.share;
    if (!play) $('invitation').focus();
  };
  $('send').onclick = async () => {
    if (!url) return;
    try { await navigator.share({title:'Nomentra', text:message, url}); }
    catch (error) {
      if (error.name !== 'AbortError') $('status').textContent = 'Sharing is unavailable here. Copy the link instead.';
    }
  };
  $('copy').onclick = async () => {
    if (!url) return;
    const shared = url;
    try {
      await navigator.clipboard.writeText(shared);
      if (url === shared) $('status').textContent = 'Link copied. Send it to a friend to play.';
    } catch {
      if (url !== shared) return;
      $('link').value = url;
      $('link').hidden = false;
      $('link').select();
      $('status').textContent = 'Copy this link to send it to a friend.';
    }
  };
})();
