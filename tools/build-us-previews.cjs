// Run at the site root with the same Sharp install as the map artwork.
const sharp = require('sharp');
const fs = require('node:fs');
const icon = fs.readFileSync('assets/icon-96.png').toString('base64');
const sans = 'Helvetica Neue,Arial,sans-serif';
const serif = 'Georgia,serif';
const ink = '#0B172A', paper = '#F3F0E9', teal='#176B67';
function type(x,y,size,copy,face=sans,color=ink,extra='') {
  return '<text x="'+x+'" y="'+y+'" font-family="'+face+'" font-size="'+size+'" fill="'+color+'" '+extra+'>'+copy+'</text>';
}
function preview(kind,heading,caption,panel) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">'+
    '<rect width="1200" height="630" fill="'+paper+'"/>'+
    '<image x="65" y="53" width="56" height="56" xlink:href="data:image/png;base64,'+icon+'"/>'+
    type(138,94,36,'Nomentra',serif)+
    type(68,208,21,'UNITED STATES',sans,teal,'font-weight="600" letter-spacing="3"')+
    heading.map((line,i)=>type(63,306+i*89,81,line,serif,ink,'letter-spacing="-2"')).join('')+
    type(67,562,26,caption,sans,teal)+
    '<rect x="683" y="50" width="462" height="530" rx="35" fill="'+ink+'"/>'+panel+'</svg>';
  return sharp(Buffer.from(svg)).png().toFile('assets/og-us-'+kind+'.png');
}
const mint='#94D4C7';
function line(y){return '<path d="M722 '+y+' h380" stroke="#526071"/>';}
function tag(y,text){return type(725,y,24,text,sans,mint);}
function number(y,text){return type(1100,y,42,text,serif,paper,'text-anchor="end"');}
(async()=>{
  await preview('tax',['Substantial','presence test','calculator'],'Your US tax days over three years.',
    tag(116,'120 days each year')+
    [120,40,20].map((value,i)=>'<rect x="725" y="'+(164+i*72)+'" width="'+(value*2.1)+'" height="21" rx="10" fill="'+mint+'"/>'+number(190+i*72,value)).join('')+
    line(380)+type(722,484,95,'180',serif,paper)+tag(534,'weighted days'));
  await preview('history',['US travel','history and','I-94 dates'],'Compare your flight with your record.',
    tag(119,'Admit Until Date')+type(722,194,62,'March 15',serif,paper)+line(230)+
    tag(292,'Departure')+type(722,367,62,'March 17',serif,paper)+line(405)+
    type(722,505,55,'2 days later',serif,mint));
})().catch(error=>{ console.error(error);process.exitCode=1; });
