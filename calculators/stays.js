// One local list drives the calendar, date fields, result and stay editor.
(() => {
  const $ = id => document.getElementById(id);
  const {day, iso, yearDays, monthDays, nextStay} = DayCounts;
  const kind = $('day-tool').dataset.rule;
  const uk = kind === 'uk', planner = kind === 'return';
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const fmt = new Intl.DateTimeFormat('en-GB', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const asDate = n => new Date(iso(n)+'T00:00:00Z');
  const label = n => fmt.format(asDate(n));
  const today = new Date();
  const year = today.getFullYear();
  const now = Date.UTC(year,today.getMonth(),today.getDate()) / 86400000;
  const current = uk && now < day(year+'-04-06') ? year-1 : year;
  const stays = [];
  const result = $('answer'), error = $('entry-error'), hint = $('hint');
  const instructions = hint.textContent;
  const arrival = $('arrival'), departure = $('departure');
  const min = day(arrival.min), max = day(arrival.max);
  const firstMonth = asDate(min).getUTCFullYear()*12;
  const lastMonth = asDate(max).getUTCFullYear()*12+11;
  const flag = planner ? '🇪🇺' : uk ? '🇬🇧' : '🇨🇾';
  let view, period, plan, anchor = null, editing = null;

  months.forEach((name,i) => $('month').add(new Option(name,i)));
  for (let y=firstMonth/12; y<=(lastMonth-11)/12; y++) $('year').add(new Option(y,y));
  if (!planner) {
    for (let y=current+1; y>=(uk ? 2013 : 2017); y--) {
      $('period').add(new Option(uk ? '6 Apr '+y+' – 5 Apr '+(y+1) : y, y));
    }
  }
  function monthOf(date) {
    const d = asDate(date);
    return d.getUTCFullYear()*12+d.getUTCMonth();
  }
  function initialise() {
    if (planner) {
      $('earliest').value = iso(now);
      $('duration').value = '14';
    } else $('period').value = current;
    view = monthOf(now);
  }
  function show(title, note, count, threshold) {
    const b = document.createElement('b');
    b.textContent = title;
    result.replaceChildren(b);
    if (threshold) {
      const bar = document.createElement('progress');
      bar.max = threshold;
      bar.value = Math.min(count, threshold);
      bar.setAttribute('aria-label','Days towards '+threshold);
      result.append(bar);
    }
    result.append(note);
  }
  function calculate() {
    if (!planner) {
      period = yearDays(kind, Number($('period').value), stays);
      const target = uk ? 183 : 60;
      const count = period.counted.size;
      const gap = target - count;
      const progress = gap === 0 ? 'Exactly '+target+' days' : Math.abs(gap)+(Math.abs(gap) === 1 ? ' day' : ' days')+
        (gap > 0 ? ' below ' : ' above ')+target;
      show(count+' / '+target+' days', stays.length ? progress+' in the selected year.' : 'Add a stay to start counting.',count,target);
      return;
    }
    plan = null;
    $('see-plan').hidden = true;
    if (!stays.length) {
      show('Next trip', 'Mark past stays to check your return date.');
      return;
    }
    const length = Number($('duration').value);
    if (!$('earliest').value || !$('earliest').validity.valid || !$('duration').value || !$('duration').validity.valid) {
      show('Check your plan', 'Choose a return date and a stay of 1 to 90 whole days.'); return;
    }
    let first;
    try { first = nextStay(stays, day($('earliest').value), length); }
    catch (e) { show('Check your plan', e.message); return; }
    if (first === null) {
      show('Check past stays', 'Your dates exceed 90 days in a 180-day period. Check your records and get official advice before planning a return.'); return;
    }
    plan = [first,first+length-1];
    show(label(first), 'First fit for '+length+(length === 1 ? ' day' : ' days')+', leaving on '+label(plan[1])+'. Entry conditions still apply.');
    $('see-plan').hidden = false;
  }

  function paintMonth(focusDate) {
    const y = Math.floor(view/12), m = view%12;
    $('month').value = m;
    $('year').value = y;
    $('previous').disabled = view === firstMonth;
    $('next-month').disabled = view === lastMonth;
    const cells = monthDays(y,m,stays,period,plan);
    const days = $('days');
    days.setAttribute('aria-label',months[m]+' '+y);
    const offset = (asDate(cells[0].date).getUTCDay()+6)%7;
    const states = { counted:planner ? 'past stay' : 'counted', exit:'departure, excluded', outside:'stay outside selected year', plan:'suggested next trip' };
    const buttons = cells.map(({date,state,outside},i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.date = date;
      b.className = 'date-cell '+state;
      if (i===0) b.style.gridColumnStart = offset+1;
      if (outside && !state) b.classList.add('muted');
      if (date===now) b.setAttribute('aria-current','date');
      if (date===anchor) b.classList.add('anchor');
      if (editing && date>=editing[0] && date<=editing[1]) b.classList.add('editing');
      const status = states[state] || (outside ? 'outside selected year' : 'unmarked');
      b.setAttribute('aria-label',(i+1)+' '+months[m]+' '+y+', '+status+(date===anchor ? ', first date' : ''));
      b.textContent = i+1;
      if (state === 'counted' || state === 'plan') {
        const badge = document.createElement('span');
        badge.textContent = state === 'counted' ? flag : '✈';
        badge.setAttribute('aria-hidden','true');
        b.append(badge);
      }
      return b;
    });
    days.replaceChildren(...buttons);
    const counted = cells.filter(cell => cell.state === 'counted').length;
    const proposed = cells.filter(cell => cell.state === 'plan').length;
    $('month-summary').textContent = cells.every(cell => cell.outside) ? 'Outside the selected year' :
      counted+(counted === 1 ? ' day' : ' days')+(planner ? ' entered' : ' counted')+' in '+months[m]+
      (proposed ? ' · '+proposed+' planned' : '');
    $('cancel').hidden = anchor === null && !editing;
    hint.textContent = anchor !== null ? label(anchor)+' selected. Tap '+(uk ? 'the last night.' : 'the departure day.') :
      editing ? 'Choose two dates to replace this stay, or edit the fields below.' : instructions;
    if (focusDate !== undefined) buttons[focusDate-cells[0].date]?.focus({preventScroll:true});
  }
  function jump(month) {
    view = Math.max(firstMonth,Math.min(lastMonth,month));
    paintMonth();
  }
  $('previous').onclick = () => jump(view-1);
  $('next-month').onclick = () => jump(view+1);
  for (const id of ['month','year']) $(id).onchange = () => jump(Number($('year').value)*12+Number($('month').value));
  function resetEdit() {
    anchor = editing = null;
    arrival.value = departure.value = '';
    $('manual').open = false;
    $('stop-edit').hidden = true;
    $('add').textContent = 'Add stay';
    error.hidden = true;
  }
  function render(focusDate) {
    calculate();
    paintMonth(focusDate);
    $('rows').replaceChildren();
    for (const pair of stays) {
      const [start,end] = pair;
      const row = document.createElement('li');
      const line = label(start)+' – '+label(end);
      function action(text, description, handler) {
        const button = document.createElement('button');
        button.type='button';
        button.className='quiet';
        button.textContent=text;
        button.setAttribute('aria-label',description+' '+line);
        button.onclick=handler;
        row.append(button);
      }
      action(line,'Show stay',() => {
        jump(monthOf(start));
        $('days').scrollIntoView({block:'center'});
      });
      action('Edit','Edit stay',() => {
        resetEdit();
        editing = pair;
        arrival.value=iso(start);
        departure.value=iso(end);
        $('manual').open = true;
        $('stop-edit').hidden=false;
        $('add').textContent='Save changes';
        jump(monthOf(start));
        $('days').scrollIntoView({block:'center'});
      });
      action('Remove','Remove stay',() => {
        resetEdit();
        stays.splice(stays.indexOf(pair),1);
        render();
      });
      $('rows').append(row);
    }
    $('itinerary').hidden = !stays.length;
    $('sample').hidden = !!stays.length;
  }
  function commit(start, end, fromCalendar) {
    function fail(message) { error.textContent = message; error.hidden = false; }
    if (start === null || end === null || start < min || end > max) return fail('Choose both dates between 2013 and 2200.');
    if (start > end) return fail('The second date must be the same as or later than the first.');
    const next = stays.filter(pair => pair !== editing);
    if (next.some(pair => pair[0]===start && pair[1]===end)) return fail('This stay is already on your list.');
    next.push([start,end]);
    if (!planner) {
      try { yearDays(kind,Number($('period').value),next); }
      catch (e) { return fail(e.message); }
    }
    stays.splice(0,stays.length,...next.sort((a,b) => a[0]-b[0]));
    if (!fromCalendar) view = monthOf(start);
    resetEdit();
    render(fromCalendar ? end : undefined);
  }
  $('days').onclick = event => {
    const cell = event.target.closest('button[data-date]');
    if (!cell) return;
    const date = Number(cell.dataset.date);
    error.hidden = true;
    if (anchor === null || date < anchor) {
      anchor = date;
      arrival.value=iso(date);
      departure.value='';
      paintMonth(date);
    } else {
      departure.value=iso(date);
      commit(anchor,date,true);
    }
  };
  $('days').onkeydown = event => {
    const date = Number(event.target.dataset.date);
    if (event.key==='Escape') { resetEdit(); paintMonth(date); return; }
    const delta = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
    if (!delta) return;
    event.preventDefault();
    const next = Math.max(min,Math.min(max,date+delta));
    view=monthOf(next);
    paintMonth(next);
  };
  $('cancel').onclick = $('stop-edit').onclick = () => { resetEdit(); paintMonth(); };
  $('add').onclick = () => commit(day(arrival.value),day(departure.value),false);
  for (const input of [arrival,departure]) input.oninput = () => {
    anchor = null;
    error.hidden = true;
    paintMonth();
  };
  $('clear').onclick = () => {
    stays.length=0;
    resetEdit();
    initialise();
    render();
  };
  $('sample').onclick = () => {
    const example = uk ? ['2026-04-06','2026-04-12'] : planner ? ['2026-01-01','2026-03-31'] : ['2026-03-01','2026-03-11'];
    if (planner) { $('earliest').value='2026-06-01'; $('duration').value='14'; }
    else $('period').value='2026';
    resetEdit();
    const pair = example.map(day);
    stays.push(pair);
    view = monthOf(pair[0]);
    render();
  };
  if (planner) {
    $('see-plan').onclick = () => {
      if (plan) jump(monthOf(plan[0]));
      $('days').scrollIntoView({block:'center'});
    };
    for (const id of ['earliest','duration']) $(id).oninput = () => { calculate(); paintMonth(); };
  } else {
    $('period').onchange = () => {
      calculate();
      // Keep April visible across both UK tax years for boundary checks.
      const inView = monthDays(Math.floor(view/12),view%12,stays,period,null);
      if (inView.every(cell => cell.outside)) {
        const stay = stays.find(([a,b]) => a < period.end && b >= period.first);
        view = monthOf(stay ? Math.max(stay[0],period.first) : period.first);
      }
      paintMonth();
    };
  }
  initialise();
  render();
})();
