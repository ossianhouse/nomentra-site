(() => {
  const $ = id => document.getElementById(id);
  const search = $('find'), filter = $('selected'), reset = $('reset'), save = $('save-map');
  const world = $('world'), story = $('story'), share = $('share-map'), status = $('map-status');
  const start = $('map-start'), invite = $('map-invite');

  // Move the same editor only at the breakpoint. Reading and tab order follow the layout.
  const phone = matchMedia('(max-width: 685px)');
  const editor = document.querySelector('.map-editor');
  const frame = document.querySelector('.map-frame');
  function placeEditor() {
    const focus = editor.contains(document.activeElement) ? document.activeElement : null;
    const anchor = phone.matches ? frame : frame.parentElement;
    anchor.after(editor);
    if (focus) focus.focus({preventScroll:true});
  }
  if (phone.matches) placeEditor();
  phone.addEventListener('change', placeEditor);

  const names = { GB:'UK Britain England Wales Scotland Northern Ireland', US:'USA America', AE:'UAE',
    TR:'Turkey', CI:'Ivory Coast', CZ:'Czech Republic', KR:'South Korea', KP:'North Korea', MM:'Burma' };
  const simplify = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g,'');
  const boxes = Array.from($('countries').querySelectorAll('input'), box => ({
    box, terms:[box.parentElement.textContent,box.value,...(names[box.value] ? [names[box.value]] : [])].map(simplify)
  }));
  let visitedOnly = false, draw;
  let revision = 0, shareFile;
  const filename = () => story.checked ? 'Nomentra-my-world-story.png' : 'Nomentra-my-world.png';

  // Prepare the PNG before the tap so Safari can open its share sheet immediately.
  // Ignore older encodes if the visitor changes countries or format in the meantime.
  async function prepareShare() {
    const current = ++revision;
    share.disabled = true;
    shareFile = null;
    if (save.disabled || !navigator.share || !navigator.canShare || !world.toBlob) return;
    try {
      const blob = await new Promise(resolve => world.toBlob(resolve,'image/png'));
      if (current !== revision) return;
      const file = blob && new File([blob],filename(),{type:'image/png'});
      share.hidden = !file || !navigator.canShare({files:[file]});
      if (!share.hidden) {
        shareFile = file;
        share.disabled = false;
      }
    } catch {
      if (current === revision) share.hidden = true;
    }
  }
  function mapError() {
    $('map-error').hidden=false;
    save.disabled=true;
    prepareShare();
  }
  function render() {
    const codes = boxes.filter(item=>item.box.checked).map(item=>item.box.value);
    const count = codes.length;
    if (!count) visitedOnly = false;
    $('total').querySelector('b').textContent = count+' of '+boxes.length;
    start.toggleAttribute('inert', count > 0);
    invite.toggleAttribute('inert', count === 0);
    if (draw) {
      const {areas,loaded}=draw(codes,story.checked);
      $('areas').textContent = 'countries · '+areas+' '+(areas===1?'continent':'continents');
      save.disabled = !loaded || !count;
      prepareShare();
    }
    filter.disabled = !count;
    reset.hidden = !count;
    showMatches();
  }
  function showMatches() {
    const term = simplify(search.value);
    let shown = 0;
    for (const {box,terms} of boxes) {
      box.parentElement.hidden = !terms.some(value=>value.includes(term)) || (visitedOnly && !box.checked);
      if (!box.parentElement.hidden) shown++;
    }
    $('empty').hidden = shown > 0;
    filter.textContent = visitedOnly ? 'Show all countries' : 'Show visited only';
    filter.setAttribute('aria-pressed', String(visitedOnly));
  }
  $('countries').addEventListener('change', render);
  for (const choice of document.querySelectorAll('input[name="map-format"]')) {
    choice.addEventListener('change', render);
  }
  search.oninput = () => {showMatches(); $('countries').scrollTop=0;};
  filter.onclick = () => {
    visitedOnly = !visitedOnly;
    search.value = '';
    showMatches();
    $('countries').scrollTop=0;
  };
  reset.onclick = () => {
    if (!confirm('Clear all selected countries?')) return;
    for (const {box} of boxes) box.checked = false;
    search.value = '';
    render();
    $('countries').scrollTop=0;
  };
  share.onclick = async () => {
    if (!shareFile || share.disabled) return;
    const current = revision;
    status.textContent = '';
    share.disabled = true;
    try {
      await navigator.share({files:[shareFile]});
    } catch (error) {
      if (current === revision && error.name !== 'AbortError') {
        status.textContent = 'Couldn’t open the share menu. Download the image and choose it in Instagram.';
      }
    } finally {
      if (current === revision) share.disabled = false;
    }
  };
  save.onclick = () => {
    try {
      const a = document.createElement('a');
      a.download = filename();
      a.href = world.toDataURL('image/png');
      document.body.append(a);
      a.click();
      a.remove();
      status.textContent = !share.hidden
        ? 'Check your downloads. On iPhone, use Share my map to post it or save it to Photos.'
        : 'Check your downloads. If nothing was saved, open this page in Safari or Chrome.';
    } catch {status.textContent = 'Couldn’t download the map. Try again in a different browser.';}
  };
  // Keep the checklist useful even when a local drawing asset cannot load.
  render();
  try {
    draw = countryCard(world,countryAtlas,render,mapError);
    for(const {box} of boxes) {
      const i = countryAtlas.countries.indexOf(box.value);
      const flag = document.createElement('span');
      flag.className='country-flag';
      flag.setAttribute('aria-hidden','true');
      flag.style.backgroundPosition = -(i%countryAtlas.columns)*22+'px '+(-Math.floor(i/countryAtlas.columns)*22)+'px';
      box.after(flag);
    }
    $('countries').style.setProperty('--flags','url("'+countryAtlas.flags+'")');
    render();
  } catch { draw=null; mapError(); }
})();
