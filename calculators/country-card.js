// The preview is the exact PNG, drawn in the browser from local assets.
function countryCard(canvas, atlas, ready, failed) {
  const ctx = canvas.getContext('2d');
  const {width, height, size, columns, countries, continents, dots} = atlas;
  const paths = Object.entries(atlas.paths).map(([code, path]) => [code, new Path2D(path)]);
  const indices = new Map(countries.map((code, i) => [code, i]));
  const paper = '#F3F0E9', ink = '#0B172A', muted = '#465565', teal = '#176B67';
  const serif = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif';
  const sans = '-apple-system, BlinkMacSystemFont, system-ui, sans-serif';
  let flags, icon;
  function image(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }
  Promise.all([image(atlas.flags),image(atlas.icon)]).then(images => {
    [flags, icon] = images;
    ready();
  }).catch(failed);

  function paintMap(active, top, scale) {
    ctx.save();
    ctx.translate((canvas.width - scale * width)/2,top);
    ctx.scale(scale,scale);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = paper;
    ctx.lineWidth = .6;
    // Paint selected places last so borders remain visible at small sizes.
    for (const selected of [false,true]) {
      ctx.fillStyle = selected ? teal : '#DED9D0';
      for (const [code,path] of paths) {
        if (active.has(code) !== selected) continue;
        ctx.fill(path,'evenodd');
        ctx.stroke(path);
      }
    }
    ctx.fillStyle = teal;
    ctx.lineWidth = 1;
    for (const code of active) {
      if (!dots[code]) continue;
      ctx.beginPath();
      ctx.arc(...dots[code], 3.6, 0, 2*Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function paintFlags(codes, grid) {
    const {step,perRow,top} = grid;
    const d=step-8;
    codes.forEach((code,i)=>{
      const index=indices.get(code);
      const col=i%perRow, row=Math.floor(i/perRow);
      const inRow=Math.min(perRow,codes.length-row*perRow);
      const x=540+(col-(inRow-1)/2)*step, y=top+(row+.5)*step;
      ctx.save();
      ctx.shadowColor='rgba(11,23,42,.17)';
      ctx.shadowBlur=5;
      ctx.shadowOffsetY=3;
      ctx.fillStyle='#fff';
      ctx.beginPath();
      ctx.arc(x,y,d/2+1.8,0,2*Math.PI);
      ctx.fill();
      ctx.restore();
      ctx.drawImage(flags,(index%columns)*size,Math.floor(index/columns)*size,size,size,x-d/2,y-d/2,d,d);
    });
  }

  function draw(codes, story) {
    const count = codes.length;
    const areas = new Set(codes.map(c=>continents[indices.get(c)])).size;
    const summary = count+' '+(count===1?'country':'countries')+' · '+areas+' '+(areas===1?'continent':'continents');
    const {imageHeight,headingOffset,grid,creditTop} = mapLayout(count,story);
    if (canvas.height !== imageHeight) canvas.height = imageHeight;
    ctx.fillStyle = paper;
    ctx.fillRect(0,0,canvas.width,imageHeight);
    ctx.fillStyle = ink;
    ctx.font = '500 144px '+serif;
    ctx.fillText('My world,',78,177+headingOffset,930);
    ctx.fillText('so far.',78,310+headingOffset,930);
    ctx.fillStyle = muted;
    ctx.font = '32px '+sans;
    ctx.fillText('All time · '+summary,80,374+headingOffset);
    const space = grid.top-414-headingOffset;
    const scale = Math.min(.965,space/height);
    paintMap(new Set(codes),398+headingOffset+(space-height*scale)/2,scale);
    if (flags) paintFlags(codes,grid);
    if (icon) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(80,creditTop,72,72,17);
      ctx.clip();
      ctx.drawImage(icon,80,creditTop,72,72);
      ctx.restore();
    }
    ctx.fillStyle = ink;
    ctx.font = '500 29px '+sans;
    ctx.fillText('Made with Nomentra',172,creditTop+31);
    ctx.fillStyle = muted;
    ctx.font = '25px '+sans;
    ctx.fillText('nomentra.app',172,creditTop+65);
    canvas.setAttribute('aria-label',count ? 'Your world map. '+summary+'.' : 'World map. Select countries to colour them in.');
    return {areas,loaded:!!(flags && icon)};
  }
  return draw;
}

function mapLayout(count, story) {
  // Leave room for the Story controls above the title and below the credit.
  // Both files use the same width, so the map and flags keep their proportions.
  const imageHeight = story ? 1920 : 1350;
  const headingOffset = story ? 215 : 0;
  const creditTop = story ? 1515 : 1215;
  const flagsEnd = story ? 1468 : 1198;
  const step = count<=24 ? 70 : count<=56 ? 54 : count<=90 ? 46 : count<=132 ? 38 : 32;
  const perRow = Math.floor(952/step);
  const rows = Math.ceil(count/perRow);
  return {imageHeight,headingOffset,creditTop,grid:{step,perRow,top:flagsEnd-rows*step}};
}
