// Pure checks for the state data and both web export layouts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const data=fs.readFileSync('calculators/us-atlas.js','utf8');
const card=fs.readFileSync('calculators/us-state-card.js','utf8');
const {atlas,count,layout}=vm.runInNewContext(data+'\n'+card+
  '\n({atlas:usAtlas,count:stateCount,layout:stateLayout})');
const html=fs.readFileSync('states/index.html','utf8');
assert.match(html,/<small id="map-hint" role="status"/);
assert.doesNotMatch(html,/#map-hint[^{}]*\{[^}]*display:\s*none/);
const states=Array.from(html.matchAll(/type="checkbox" value="([A-Z]{2})"/g),m=>m[1]);
const expected='AK AL AR AZ CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY'.split(' ');
assert.deepEqual(states.sort(),expected);
assert.deepEqual(Array.from(atlas.codes),expected);
assert.deepEqual(Object.keys(atlas.paths).sort(),expected);
assert.ok(atlas.dcAnchor.every(Number.isFinite));
const sprites=Buffer.from(atlas.logos.split(',')[1],'base64');
assert.equal(sprites.readUInt32BE(16),atlas.columns*atlas.size);
assert.equal(sprites.readUInt32BE(20),Math.ceil(states.length/atlas.columns)*atlas.size);
for (const [code,path] of Object.entries(atlas.paths)) {
  assert.match(path,/^M[\d., MZ]+Z$/);
  for (const [,a,b] of path.matchAll(/([\d.]+),([\d.]+)/g)) {
    const x=Number(a), y=Number(b);
    assert.ok(x>=30 && x<=900 && y>=15 && y<=573,code);
    if(code==='AK') assert.ok(x<=254 && y>=448);
    if(code==='HI') assert.ok(x>=279 && x<=474 && y>=469 && y<=569);
  }
}
assert.equal(count([]),'0 states');
assert.equal(count(['DC']),'Washington, DC');
assert.equal(count(['WA']),'1 state');
assert.equal(count(['WA','DC']),'1 state + DC');
assert.equal(count(['CA','AK','HI','DC']),'3 states + DC');
assert.equal(count(states),'50 states + DC');
for(let n=0;n<=51;n++) {
  for(const story of [true,false]){
    const l=layout(n,story);
    assert.equal(l.height,story?1920:1350);
    assert.ok(l.credit+72<=(story?1580:1350));
    assert.ok(l.gridTop+Math.ceil(n/l.perRow)*l.step<l.credit);
    assert.ok(l.top+15*l.scale>372+l.offset);
    assert.ok(l.top+573*l.scale<l.gridTop);
    assert.ok(l.left+30*l.scale>0 && l.left+938*l.scale<1080);
  }
}
console.log('Passed 50 states + DC, geometry, Washington, insets, icons and 104 layouts.');
