// Pure data and layout checks. No browser, network or real travel history.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const files = ['calculators/world.js','calculators/country-card.js'].map(f=>fs.readFileSync(f,'utf8'));
const {atlas,layout}=vm.runInNewContext(files.join('\n')+'\n({atlas:countryAtlas,layout:mapLayout})');
const html=fs.readFileSync('how-many-countries-have-i-visited/index.html','utf8');
const codes=Array.from(html.matchAll(/type="checkbox" value="([A-Z]{2})"/g),m=>m[1]);
const {countries,continents,paths,dots,flags,width,height,size,columns}=atlas;
assert.equal(new Set(codes).size,197);
assert.deepEqual(codes.sort(),Array.from(countries));
assert.equal(continents.length,197);
assert.equal(new Set(continents).size,6);
for(const c of countries) {
  assert(continents[countries.indexOf(c)] && (paths[c] || dots[c]),c);
  if (paths[c]) assert(/^M[0-9., MZ]+Z$/.test(paths[c]),c);
  if (dots[c]) {
    const [x,y]=dots[c];
    assert(Number.isFinite(x) && x>=0 && x<=width && Number.isFinite(y) && y>=0 && y<=height,c);
  }
}
assert.equal(continents[countries.indexOf('CY')],'europe');
assert.equal(continents[countries.indexOf('RU')],'asia');
assert.equal(continents[countries.indexOf('XK')],'europe');
assert(!countries.includes('GF') && !countries.includes('SJ') && !countries.includes('AQ'));
assert(dots.VA && dots.SG && dots.MT && dots.TV);
assert(paths.FR && paths.NO && paths.XK && paths.ZA && paths.JP);
const png=Buffer.from(flags.split(',')[1],'base64');
assert.equal(png.readUInt32BE(16),columns*size);
assert.equal(png.readUInt32BE(20),Math.ceil(197/columns)*size);
assert.match(html, /<canvas id="world" width="1080" height="1350"/);
for (const story of [false,true]) {
  for(let count=0;count<=197;count++){
    const {imageHeight,headingOffset,creditTop,grid}=layout(count,story);
    const {perRow,step,top}=grid;
    assert.equal(imageHeight,story ? 1920 : 1350);
    assert(perRow*step<=960 && step>=32);
    const flagsEnd=Math.ceil(count/perRow)*step+top;
    assert(flagsEnd<creditTop && creditTop+72<=imageHeight);
    assert(top-headingOffset>=948 && Math.min(.965,(top-414-headingOffset)/height)>.89);
    if (story) {
      assert(headingOffset+65>=270 && imageHeight-creditTop-72>=320);
    } else {
      assert.equal(headingOffset,0);
      assert.equal(flagsEnd,1198);
      assert.equal(creditTop,1215);
    }
  }
}
console.log('Passed 197 countries, continent mapping, flag dimensions and 396 post and Story layouts.');
