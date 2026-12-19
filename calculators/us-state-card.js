// One visitor, one selection. DC is a separate district in the same collection.
function stateCount(codes) {
  const dc = codes.includes('DC');
  const n = codes.length - Number(dc);
  if (dc && n === 0) return 'Washington, DC';
  return n + (n === 1 ? ' state' : ' states') + (dc ? ' + DC' : '');
}

function stateLayout(n, story) {
  const step = n<=12 ? 78 : n<=28 ? 66 : 56;
  const perRow = Math.floor(916/step);
  const credit = story ? 1504 : 1205;
  const gridTop = credit - 26 - Math.ceil(n/perRow)*step;
  const offset = story ? 246 : 0;
  // The app's Albers inset drawing occupies x 30...930, y 15...573.
  const first = 398+offset;
  const scale = Math.min(1.06,(gridTop-first)/578);
  return {step,perRow,credit,gridTop,offset,scale,
    left:540-480*scale, top:(first+gridTop)/2-294*scale, height:story?1920:1350};
}

async function stateCard(canvas, atlas) {
  const ctx = canvas.getContext('2d');
  const image = url => new Promise((resolve,reject)=>{
    const img = new Image();
    img.onload=()=>resolve(img);
    img.onerror=reject;
    img.src=url;
  });
  const [logos,icon] = await Promise.all([image(atlas.logos),image(atlas.icon)]);
  const paths = atlas.codes.map(code=>[code,new Path2D(atlas.paths[code])]);
  const paper='#F3F0E9', ink='#0B172A', muted='#465565', teal='#176B67', stone='#DED9D0';
  const serif='ui-serif, "New York", "Iowan Old Style", Georgia, serif';
  const sans='-apple-system, BlinkMacSystemFont, system-ui, sans-serif';
  let layout;

  function paintMap(active) {
    ctx.save();
    ctx.translate(layout.left,layout.top);
    ctx.scale(layout.scale,layout.scale);
    ctx.lineJoin='round';
    ctx.strokeStyle=paper;
    ctx.lineWidth=1.55;
    for (const selected of [false,true]) {
      ctx.fillStyle=selected ? teal : stone;
      for (const [code,path] of paths) {
        if (active.has(code)!==selected) continue;
        ctx.fill(path,'evenodd');
        // A border would erase narrow parts of the inset coastlines.
        if (code!=='AK' && code!=='HI') ctx.stroke(path);
      }
    }
    ctx.strokeStyle=active.has('DC') ? teal : '#968F83';
    ctx.beginPath();
    ctx.moveTo(...atlas.dcAnchor);
    ctx.lineTo(850,314);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(866,314,16,0,2*Math.PI);
    ctx.fillStyle=active.has('DC') ? teal : stone;
    ctx.fill();
    ctx.fillStyle=active.has('DC') ? teal : muted;
    ctx.font='600 22px '+sans;
    ctx.fillText('DC',890,322);
    ctx.restore();
  }

  function draw(codes,story) {
    layout=stateLayout(codes.length,story);
    const {height,offset,step,perRow,gridTop,credit}=layout;
    if(canvas.height!==height) canvas.height=height;
    ctx.fillStyle=paper;
    ctx.fillRect(0,0,1080,height);
    if(story) {
      const wash=ctx.createLinearGradient(0,0,0,height);
      wash.addColorStop(0,'#176b6720');
      wash.addColorStop(.16,paper);
      wash.addColorStop(.82,paper);
      wash.addColorStop(1,'#176b6720');
      ctx.fillStyle=wash;
      ctx.fillRect(0,0,1080,height);
    }
    ctx.fillStyle=ink;
    ctx.font='500 144px '+serif;
    ctx.fillText('My USA,',80,174+offset,910);
    ctx.fillText('so far.',80,308+offset,910);
    ctx.fillStyle=muted;
    ctx.font='34px '+sans;
    ctx.fillText('All time · '+stateCount(codes),84,372+offset);
    paintMap(new Set(codes));
    const d=step-8,{columns,size}=atlas;
    codes.forEach((code,i)=>{
      const index=atlas.codes.indexOf(code);
      const row=Math.floor(i/perRow);
      const rowSize=Math.min(perRow,codes.length-row*perRow);
      const x=540+(i%perRow-(rowSize-1)/2)*step, y=gridTop+(row+.5)*step;
      ctx.save();
      ctx.fillStyle='#fff';
      ctx.shadowColor='rgba(11,23,42,.17)';
      ctx.shadowBlur=6;
      ctx.shadowOffsetY=3;
      ctx.beginPath();
      ctx.arc(x,y,d/2+2,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
      ctx.drawImage(logos,index%columns*size,Math.floor(index/columns)*size,size,size,x-d/2,y-d/2,d,d);
    });
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(84,credit,72,72,17);
    ctx.clip();
    ctx.drawImage(icon,84,credit,72,72);
    ctx.restore();
    ctx.fillStyle=ink;
    ctx.font='500 29px '+sans;
    ctx.fillText('Made with Nomentra',176,credit+31);
    ctx.fillStyle=muted;
    ctx.font='26px '+sans;
    ctx.fillText('nomentra.app/states/',176,credit+65);
    canvas.setAttribute('aria-label','My USA, so far. '+stateCount(codes)+'. Use the checklist to select states.');
  }

  // Hit test the same paths and fitted coordinates as the visible PNG.
  function hit(clientX,clientY) {
    if(!layout) return;
    const rect=canvas.getBoundingClientRect();
    const x=((clientX-rect.left)*canvas.width/rect.width-layout.left)/layout.scale;
    const y=((clientY-rect.top)*canvas.height/rect.height-layout.top)/layout.scale;
    if(x>=842 && x<=938 && y>=284 && y<=344) return 'DC';
    return paths.find(([,path])=>ctx.isPointInPath(path,x,y,'evenodd'))?.[0];
  }
  if (!ctx) throw new Error('Canvas unavailable');
  return {draw,hit};
}
