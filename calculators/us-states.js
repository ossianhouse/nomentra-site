(() => {
  const $ = id=>document.getElementById(id);
  const canvas=$('map'),list=$('states'),search=$('find'),filter=$('selected'),clear=$('reset');
  const save=$('save-map'),share=$('share-map'),story=$('story'),status=$('map-status');
  const boxes=Array.from(list.querySelectorAll('input'));
  const names=new Map(boxes.map(box=>[box.value,box.nextSibling.textContent]));
  const simple=text=>text.toLowerCase().replace(/[^a-z]/g,'');
  const phone=matchMedia('(max-width: 685px)');
  const editor=document.querySelector('.map-editor');
  const hint=$('map-hint'),defaultHint=hint.textContent;
  function arrange() {
    const focused=editor.contains(document.activeElement)?document.activeElement:null;
    (phone.matches ? hint : hint.parentElement).after(editor);
    focused?.focus({preventScroll:true});
  }
  if(phone.matches) arrange();
  phone.addEventListener('change',arrange);

  let card, visitedOnly=false, revision=0, file=null;
  function showMatches() {
    const text=simple(search.value);
    const code=boxes.some(b=>b.value.toLowerCase()===text);
    for(const box of boxes) {
      const matches=code ? box.value.toLowerCase()===text :
        simple(names.get(box.value)+(box.value==='DC'?' District of Columbia':'')).includes(text);
      box.parentElement.hidden=(!matches || (visitedOnly && !box.checked));
    }
    $('empty').hidden=boxes.some(b=>!b.parentElement.hidden);
    filter.textContent=visitedOnly?'Show all states':'Show visited only';
    filter.setAttribute('aria-pressed',String(visitedOnly));
  }

  function failed() {
    revision++;
    card=null;
    file=null;
    save.disabled=share.disabled=true;
    $('map-error').hidden=false;
    canvas.hidden=hint.hidden=true;
    canvas.parentElement.hidden=true;
  }
  function render() {
    const request=++revision;
    const codes=boxes.filter(b=>b.checked).map(b=>b.value);
    $('total').querySelector('b').textContent=stateCount(codes);
    clear.disabled=filter.disabled=!codes.length;
    if (!codes.length) visitedOnly=false;
    showMatches();
    hint.textContent=defaultHint;
    status.textContent='';
    save.disabled=share.disabled=true;
    file=null;
    if(!card) return;
    try {
      card.draw(codes,story.checked);
      if (!codes.length) return;
      // Finish encoding before the gesture. Never offer an older picture.
      canvas.toBlob(blob=>{
        if(request!==revision) return;
        if(!blob) { failed(); return; }
        file=new File([blob],story.checked?'Nomentra-USA-story.png':'Nomentra-USA.png',{type:'image/png'});
        save.disabled=false;
        try {
          share.hidden=!(navigator.share && navigator.canShare?.({files:[file]}));
          share.disabled=share.hidden;
        } catch { share.hidden=true; }
      },'image/png');
    } catch { failed(); }
  }

  list.addEventListener('change',event=>{
    const next=boxes.indexOf(event.target);
    render();
    if(event.target.parentElement.hidden) {
      const visible=boxes.filter(b=>!b.parentElement.hidden);
      (boxes.slice(next+1).find(b=>!b.parentElement.hidden) || visible.at(-1) || search).focus();
    }
  });
  search.oninput=()=>{showMatches();list.scrollTop=0;};
  filter.onclick=()=>{
    visitedOnly=!visitedOnly;
    search.value='';
    showMatches();
    list.scrollTop=0;
  };
  clear.onclick=()=>{
    if(!confirm('Clear all selected states and DC?')) return;
    boxes.forEach(box=>box.checked=false);
    search.value='';
    render();
    list.scrollTop=0;
    search.focus({preventScroll:true});
  };
  document.querySelectorAll('input[name="map-format"]').forEach(input=>input.onchange=render);
  canvas.onclick=event=>{
    const code=card?.hit(event.clientX,event.clientY);
    if(!code) return;
    const box=boxes.find(b=>b.value===code);
    box.checked=!box.checked;
    render();
    hint.textContent=names.get(code)+(box.checked?' added':' removed');
  };
  canvas.onpointermove=event=>{
    if(event.pointerType!=='mouse') return;
    const code=card?.hit(event.clientX,event.clientY);
    canvas.style.cursor=code?'pointer':'default';
    const label=names.get(code)||defaultHint;
    if(hint.textContent!==label) hint.textContent=label;
  };
  canvas.onpointerleave=event=>{
    if(event.pointerType==='mouse') hint.textContent=defaultHint;
  };
  share.onclick=async()=>{
    if (!file||share.disabled) return;
    const request=revision;
    share.disabled=true;
    status.textContent='';
    try { await navigator.share({files:[file]}); }
    catch(error) {
      if(request===revision && error.name!=='AbortError')
        status.textContent='Couldn’t open the share menu. Download the picture instead.';
    } finally { if(request===revision) share.disabled=false; }
  };
  save.onclick=()=>{
    if(!file||save.disabled) return;
    const a=document.createElement('a');
    a.download=file.name;
    a.href=URL.createObjectURL(file);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    status.textContent=share.hidden
      ? 'Check your downloads. If nothing was saved, open this page in Safari or Chrome.'
      : 'Check your downloads. On iPhone, use Share my map to post it or save it to Photos.';
  };
  async function start() {
    render();
    card=await stateCard(canvas,usAtlas);
    for (const box of boxes) {
      const i=usAtlas.codes.indexOf(box.value);
      const icon=document.createElement('span');
      icon.className='state-icon';
      icon.setAttribute('aria-hidden','true');
      icon.style.backgroundPosition=-(i%usAtlas.columns)*26+'px '+(-Math.floor(i/usAtlas.columns)*26)+'px';
      box.after(icon);
    }
    list.style.setProperty('--icons','url("'+usAtlas.logos+'")');
    render();
  }
  start().catch(failed);
})();
