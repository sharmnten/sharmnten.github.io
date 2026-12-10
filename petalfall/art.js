import {WIDTH, HEIGHT, FLOOR, LEFT, RIGHT, PLATFORMS} from './combat.js';

const TWO_PI = Math.PI * 2;
const PALETTES = [
  {light:'#fff0eb', rim:'#e4b1c4', eyes:'#3a243b', cloth:'#503351', shade:'#241c31', scarf:'#d775a4', blade:'#faf0f3'},
  {light:'#fbe4cb', rim:'#cd9e85', eyes:'#542d39', cloth:'#633b3b', shade:'#30232e', scarf:'#eaa06b', blade:'#ffe9ce'}
];

function seedRandom(seed) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function shape(g,color,points) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(points[0],points[1]);
  for (let i=2;i<points.length;i+=2) g.lineTo(points[i],points[i+1]);
  g.closePath();
  g.fill();
}

function ellipse(g,x,y,rx,ry,color,rotation=0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x,y,rx,ry,rotation,0,TWO_PI);
  g.fill();
}

function glow(g,x,y,r,color,outer='#0000') {
  const gradient = g.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color);
  gradient.addColorStop(1,outer);
  g.fillStyle = gradient;
  g.fillRect(x-r,y-r,r*2,r*2);
}

function stroke(g,color,width,draw) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  draw(g);
  g.stroke();
}

function torii(g,x,y,s,color,edge) {
  g.save();g.translate(x,y);g.scale(s,s);
  shape(g,color,[-89,0,-72,0,-75,177,-95,177]);
  shape(g,color,[71,0,88,0,96,177,74,177]);
  g.fillStyle=color;g.fillRect(-91,32,182,13);g.fillRect(-8,0,16,43);
  g.beginPath();g.moveTo(-134,-25);g.quadraticCurveTo(-58,-6,0,-13);g.quadraticCurveTo(79,-9,133,-28);g.lineTo(124,-10);g.quadraticCurveTo(39,12,-1,7);g.quadraticCurveTo(-66,10,-124,-7);g.closePath();g.fill();
  stroke(g,edge,1.4,p=>{p.moveTo(-125,-12);p.quadraticCurveTo(0,12,124,-14);p.moveTo(-88,34);p.lineTo(87,34);});
  g.restore();
}

function pagoda(g,x,y,s,color) {
  g.save();g.translate(x,y);g.scale(s,s);
  g.fillStyle=color;g.fillRect(-19,-125,38,128);g.fillRect(-39,-39,78,41);g.fillRect(-5,-185,10,52);
  for (let tier=0;tier<4;tier++) {
    const dy=-tier*33;
    const span=70-tier*12;
    g.beginPath();g.moveTo(-span,dy-34);g.quadraticCurveTo(-span*.55,dy-29,-23,dy-53);g.lineTo(22,dy-53);g.quadraticCurveTo(span*.68,dy-27,span,dy-34);g.quadraticCurveTo(span*.7,dy-14,0,dy-19);g.quadraticCurveTo(-span*.7,dy-14,-span,dy-34);g.fill();
  }
  g.restore();
}

function mountains(g,seed,base,amplitude,color) {
  const rnd=seedRandom(seed);
  const points=[0,HEIGHT,0,base];
  for (let x=0;x<=WIDTH+14;x+=14) {
    const value = .5 + .27*Math.sin(x*.006+seed) + .18*Math.sin(x*.019-seed) + .1*Math.sin(x*.034+seed);
    points.push(x,base-amplitude*value-rnd()*8);
  }
  points.push(WIDTH+14,HEIGHT);
  shape(g,color,points);
}

function cherry(g,seed,x,y,direction,scale,depth) {
  const random=seedRandom(seed);
  const bark=depth ? '#171122' : '#3d2b48';
  const lit=depth ? '#5b364d' : '#76546e';
  const branchTips=[];
  g.save();g.translate(x,y);g.scale(direction*scale,scale);
  function limb(sx,sy,angle,length,width,level) {
    const ex=sx+Math.cos(angle)*length;
    const ey=sy+Math.sin(angle)*length;
    const mx=(sx+ex)/2+(random()-.5)*length*.38;
    const my=(sy+ey)/2+(random()-.5)*length*.25;
    const cx=-Math.sin(angle)*width,cy=Math.cos(angle)*width;
    g.fillStyle=bark;
    g.beginPath();g.moveTo(sx+cx,sy+cy);g.quadraticCurveTo(mx+cx*.7,my+cy*.7,ex+cx*.29,ey+cy*.29);
    g.lineTo(ex-cx*.29,ey-cy*.29);g.quadraticCurveTo(mx-cx*.72,my-cy*.72,sx-cx,sy-cy);g.closePath();g.fill();
    stroke(g,lit,Math.max(.55,width*.085),p=>{p.moveTo(sx-cx*.66,sy-cy*.66);p.quadraticCurveTo(mx-cx*.57,my-cy*.57,ex,ey);});
    if (!level) {branchTips.push([ex,ey]);return;}
    limb(ex,ey,angle-.49-random()*.48,length*(.53+random()*.23),width*.48,level-1);
    limb(ex,ey,angle+.43+random()*.43,length*(.54+random()*.28),width*.52,level-1);
    if (level>2) limb(mx,my,angle-.67-random()*.67,length*.57,width*.41,level-2);
  }
  limb(0,0,-1.98,177,22,4);
  limb(-19,-59,-2.64,100,11,3);
  limb(-12,-78,-1.05,113,9,3);
  const colors=depth ? ['#562c4b','#723b5b','#a35172','#c47591','#e59ab1'] : ['#74526d','#8d6079','#aa748a','#bf8ca0'];
  for (const [tx,ty] of branchTips) {
    const size=17+random()*25;
    for (let i=0;i<66;i++) {
      const angle=random()*TWO_PI;
      const dist=Math.sqrt(random())*size;
      const px=tx+Math.cos(angle)*dist*1.65;
      const py=ty+Math.sin(angle)*dist*.71;
      const rx=.8+random()*(i<29 ? 5.2 : 3.7);
      const col=colors[Math.min(colors.length-1,Math.floor(random()*colors.length*.92)+(i>48 ? 1 : 0))];
      ellipse(g,px,py,rx,rx*(.55+random()*.33),col,angle);
    }
  }
  g.restore();
}

function lantern(g,x,y,scale,time) {
  g.save();g.translate(x,y);g.scale(scale,scale);
  glow(g,0,-23,40,`rgba(255,151,147,${.24 + Math.sin(time*2+x)*.035})`);
  const red=g.createLinearGradient(-13,0,13,0);red.addColorStop(0,'#aa586f');red.addColorStop(.47,'#ffd0bd');red.addColorStop(1,'#c66c81');
  shape(g,'#251826',[-4,0,-3,-36,3,-36,4,0]);
  ellipse(g,0,-28,12,13,red);ellipse(g,0,-28,7,13,'#f4aab494');
  shape(g,'#372038',[-12,-36,-9,-43,9,-43,12,-36,-12,-36]);
  stroke(g,'#894a61',.85,p=>{p.moveTo(0,-40);p.lineTo(0,-15);p.moveTo(-8,-36);p.quadraticCurveTo(-12,-25,-7,-18);p.moveTo(8,-36);p.quadraticCurveTo(12,-25,7,-18);});
  g.restore();
}

function stones(g, x, y, width, height, seed) {
  const rnd=seedRandom(seed);
  const points=[x,y,x+width,y,x+width-11,y+height,x+35,y+height+3,x+7,y+height*.6];
  shape(g,'#221928',points);
  const count=Math.ceil(width/29);
  for(let i=0;i<count;i++) {
    const px=x+i*width/count;
    const next=x+(i+1)*width/count;
    const offset=2+rnd()*6;
    shape(g,i%3?'#463143':'#57384f',[px,y+2,next-1,y+2,next-2-offset,y+offset+5,px+offset*.5,y+9]);
    stroke(g,'#a66a8390',1.2,p=>{p.moveTo(px+1,y+.8);p.lineTo(next-2,y+.8);});
  }
}

function scene(g) {
  const sky=g.createLinearGradient(0,0,0,HEIGHT);
  sky.addColorStop(0,'#20162d');sky.addColorStop(.52,'#624360');sky.addColorStop(1,'#915872');
  g.fillStyle=sky;g.fillRect(0,0,WIDTH,HEIGHT);
  glow(g,772,186,330,'#e19aa479');
  glow(g,766,149,169,'#ffd5bf70');
  const moon=g.createLinearGradient(0,57,0,248);moon.addColorStop(0,'#ffddd3');moon.addColorStop(1,'#e99aae');
  ellipse(g,766,151,94,94,moon);
  const detail=seedRandom(109);
  for(let i=0;i<4400;i++) {
    const dx=(detail()-.5)*188,dy=(detail()-.5)*188;
    if(dx*dx+dy*dy<91*91) ellipse(g,766+dx,151+dy,detail()*1.6+.4,detail()*.6+.3,i%3?'#f9bdc952':'#9a597535');
  }
  mountains(g,12,326,109,'#765674');
  mountains(g,38,381,127,'#674560');
  mountains(g,82,407,140,'#513651');
  const mist=g.createLinearGradient(0,255,0,436);mist.addColorStop(0,'#c380a000');mist.addColorStop(.62,'#c380a044');mist.addColorStop(1,'#4a2b4d00');
  g.fillStyle=mist;g.fillRect(0,255,WIDTH,181);
  pagoda(g,650,409,.7,'#3d2a47');
  pagoda(g,947,440,.95,'#36233f');
  torii(g,799,314,.95,'#342035','#a25772');
  torii(g,278,320,.92,'#34233d','#73536f');
  cherry(g,25,363,505,-1,.43,false);
  cherry(g,112,1009,409,1,.54,false);
  cherry(g,91,1143,497,1,1.34,true);
  cherry(g,45,-21,485,-1,1.12,true);
  for (const p of PLATFORMS) stones(g,p.x,p.y,p.w,18,p.x);
  const rock=g.createLinearGradient(0,FLOOR,0,HEIGHT);rock.addColorStop(0,'#3c263c');rock.addColorStop(1,'#120f1d');
  g.fillStyle=rock;g.fillRect(0,FLOOR+5,WIDTH,HEIGHT-FLOOR);
  stones(g,LEFT,FLOOR,RIGHT-LEFT,19,102);
  const ground=seedRandom(756);
  for(let i=0;i<145;i++) {
    const x=ground()*WIDTH,y=FLOOR+9+ground()*65;
    stroke(g,i%4?'#a4688a27':'#7c4d754e',.6,p=>{p.moveTo(x,y);p.lineTo(x+2+ground()*15,y+ground()*2);});
  }
  for (const side of [-1,1]) {
    g.save();g.translate(side===1?WIDTH:0,0);g.scale(-side,1);
    shape(g,'#1e1728',[0,260,48,259,56,308,48,348,49,480,69,507,36,HEIGHT,0,HEIGHT]);
    stroke(g,'#67465e',1.2,p=>{p.moveTo(51,299);p.lineTo(47,355);p.lineTo(48,464);p.lineTo(55,492);});
    g.restore();
  }
  const speckles=seedRandom(451);
  for(let i=0;i<5100;i++) {
    const x=speckles()*WIDTH,y=speckles()*HEIGHT;
    g.fillStyle=i%2?'#f2b8d010':'#160f2115';g.fillRect(x,y,1+speckles()*1.4,1);
  }
}

function petal(g,x,y,size,angle,color) {
  g.save();g.translate(x,y);g.rotate(angle);g.scale(size,size);
  g.fillStyle=color;g.beginPath();g.moveTo(-1,0);g.quadraticCurveTo(-.18,-.83,.9,-.26);g.lineTo(.61,0);g.lineTo(.94,.18);g.quadraticCurveTo(-.05,.79,-1,0);g.fill();g.restore();
}

function drawFighter(g,p,time,menu=false) {
  const c=PALETTES[p.id];
  const run=p.ground ? Math.sin(time*20+p.id)*Math.min(5,Math.abs(p.vx)*.93) : 2;
  const sway=Math.sin(time*4+p.id);
  ellipse(g,p.x,FLOOR+2,p.ground && p.y === FLOOR ? 24 : 16,4,'#170f2188');
  g.save();g.translate(p.x,p.y);
  if(menu)g.scale(1.62,1.62);
  g.scale(p.face,1);
  if(p.hp===0){g.rotate(-1.15);g.globalAlpha=.63;}
  if(p.immune>0 && p.stun>0)g.globalAlpha=.65+Math.sin(time*60)*.21;
  g.translate(0,p.ground?-Math.abs(run)*.23:0);
  if(p.dash) for(let i=1;i<4;i++)ellipse(g,-i*18,-23,19-i*2,10-i,`rgba(241,154,196,${.19-i*.037})`);
  stroke(g,c.shade,5,p=>{p.moveTo(-6,-11);p.lineTo(-7+run,-2);p.lineTo(-3+run,0);p.moveTo(6,-11);p.lineTo(5-run,-2);p.lineTo(11-run,-1);});
  g.fillStyle=c.scarf;g.beginPath();g.moveTo(-3,-34);g.quadraticCurveTo(-19,-35-sway*1.8,-32-Math.abs(p.vx)*1.4,-26+sway*4);g.quadraticCurveTo(-18,-27+sway*2,3,-29);g.fill();
  g.fillStyle=c.shade;g.beginPath();g.moveTo(-8,-38);g.quadraticCurveTo(-17,-32,-20-Math.abs(p.vx),-8+sway*2);g.quadraticCurveTo(-12,-3,13,-10);g.quadraticCurveTo(11,-26,8,-36);g.fill();
  shape(g,c.cloth,[-4,-36,8,-34,13,-11,2,-8,-4,-24,-9,-11,-16,-9,-12,-27]);
  stroke(g,c.rim,1.2,p=>{p.moveTo(-12,-25);p.lineTo(8,-20);p.moveTo(-5,-30);p.lineTo(3,-23);});
  const tilt=p.attack ? (p.attack.dir==='up' ? -1 : p.attack.dir==='down' ? 1 : -.29) : -.18;
  g.save();g.translate(10,-22);g.rotate(tilt);
  stroke(g,c.eyes,3.3,p=>{p.moveTo(-3,3);p.lineTo(6,-2);});
  shape(g,c.blade,[4,-4,26,-13,38,-14,28,-8,5,0]);
  stroke(g,c.rim,1,p=>{p.moveTo(6,-2);p.lineTo(30,-11);});g.restore();
  ellipse(g,0,-36,13,12,c.eyes);
  const mask=g.createLinearGradient(0,-49,0,-26);mask.addColorStop(0,c.light);mask.addColorStop(1,c.rim);
  shape(g,mask,[-10,-45,-2,-47,12,-43,13,-36,8,-29,1,-26,-6,-30,-10,-36]);
  stroke(g,c.eyes,2.1,p=>{p.moveTo(-2,-38);p.lineTo(2,-36);p.moveTo(6,-36);p.lineTo(11,-39);});
  shape(g,c.scarf,[4,-33,7,-32,4,-29,3,-31]);
  shape(g,c.shade,[-20,-43,-13,-53,-2,-56,8,-52,20,-44,13,-41,-8,-43]);
  stroke(g,c.rim,1.15,p=>{p.moveTo(-17,-44);p.quadraticCurveTo(-3,-41,17,-45);p.moveTo(-11,-50);p.quadraticCurveTo(-2,-53,8,-49);});
  if(p.focus>12 && !p.focusDone || p.charge>27 || p.bloomCharge>22 || p.long>25) {
    glow(g,0,-25,37,p.focus>12?'#f4aad064':'#f3dcad66');
    for(let i=0;i<5;i++){const angle=time*4+i*TWO_PI/5;petal(g,Math.cos(angle)*23,-24+Math.sin(angle)*17,3,angle,c.light);}
  }
  g.restore();
  const a=p.attack;
  if(a && a.age>=a.windup) {
    const progress=(a.age-a.windup)/(a.end-a.windup+1);
    const angle=a.dir==='up' ? -Math.PI/2 : a.dir==='down' ? Math.PI/2 : a.dir===-1 ? Math.PI : 0;
    sweep(g,p.x,p.y-24,angle,a.reach,progress,a.kind==='bloom'?'#efb8f9':c.blade);
  }
}

function sweep(g,x,y,angle,reach,progress,color) {
  g.save();g.translate(x,y);g.rotate(angle - .47 + progress*.77);g.globalAlpha=Math.max(0,1-progress)*.85;
  g.fillStyle=color;g.beginPath();g.moveTo(5,-reach*.63);g.quadraticCurveTo(reach*1.28,-reach*.55,reach*.81,reach*.58);
  g.quadraticCurveTo(reach*.82,-reach*.08,5,-reach*.63);g.fill();
  stroke(g,'#fff7ef',1.9,p=>{p.moveTo(5,-reach*.63);p.quadraticCurveTo(reach*1.28,-reach*.55,reach*.81,reach*.58);});g.restore();
}

function drawFox(g,p,time,menu=false) {
  const idle=Math.sin(time*2.5)*2;
  const tell=p.state.startsWith('tell');
  const phase=p.phase;
  ellipse(g,p.x,FLOOR+2,menu?78:48,menu?9:6,'#160e2299');
  g.save();g.translate(p.x,p.y);g.scale(p.face*(menu?1.53:1),menu?1.53:1);
  if(!p.hp){g.rotate(-.36);g.globalAlpha=.55;}
  if(tell)glow(g,0,-66,112,phase===3?'#f2759560':'#e19a9950');
  if(p.immune)g.globalAlpha=.65+Math.sin(time*59)*.32;
  for(let i=0;i<3;i++) {
    const wave=Math.sin(time*3+i)*7;
    const end=-77-i*14;
    g.fillStyle=['#412944','#55354d','#694157'][i];
    g.beginPath();g.moveTo(-7,-23);g.quadraticCurveTo(-54,-33,end,-70-i*8+wave);g.quadraticCurveTo(end-10,-17-wave,-20,-13+i*2);g.fill();
    stroke(g,'#b16a8490',1,p=>{p.moveTo(end,-70-i*8+wave);p.quadraticCurveTo(end+8,-27-wave,-34,-24+i*2);});
  }
  g.translate(0,idle);
  const robe=g.createLinearGradient(-47,0,38,-95);robe.addColorStop(0,'#25192d');robe.addColorStop(.54,'#52324b');robe.addColorStop(1,'#875471');
  g.fillStyle=robe;g.beginPath();g.moveTo(-23,-92);g.quadraticCurveTo(6,-104,31,-81);g.quadraticCurveTo(43,-42,40,-23);g.lineTo(61,-9);g.quadraticCurveTo(39,1,13,-8);g.quadraticCurveTo(-20,0,-49,-10);g.quadraticCurveTo(-33,-49,-35,-71);g.closePath();g.fill();
  stroke(g,'#a06481',2,p=>{p.moveTo(-34,-74);p.quadraticCurveTo(-9,-52,29,-62);p.moveTo(-45,-12);p.quadraticCurveTo(-22,-6,5,-13);p.quadraticCurveTo(30,-5,53,-12);});
  shape(g,'#9a596d',[-31,-78,-20,-72,-21,-54,-25,-50,-31,-53,-33,-70]);
  shape(g,'#bf8597',[-13,-85,3,-72,18,-77,8,-59,1,-48,-5,-67]);
  for(let i=0;i<4;i++)petal(g,-20+i*13,-17-7*(i%2),4.6,.4-i*.3,'#ca839d93');
  g.save();g.translate(23,-72);g.rotate(tell ? -.46 : .11+idle*.032);
  stroke(g,'#613348',4,p=>{p.moveTo(5,75);p.lineTo(3,-41);});
  stroke(g,'#bd8394',1.3,p=>{p.moveTo(5,73);p.lineTo(3,-39);});
  ellipse(g,3,-43,8,9,'#c6868f');ellipse(g,3,-45,5,5,'#4e2948');
  g.fillStyle='#a45e78';g.beginPath();g.moveTo(5,-35);g.quadraticCurveTo(12,-24,29,-35);g.lineTo(25,-28);g.quadraticCurveTo(14,-15,5,-29);g.fill();g.restore();
  const mask=g.createLinearGradient(-25,-148,26,-83);mask.addColorStop(0,'#fff1de');mask.addColorStop(.53,'#eac5c7');mask.addColorStop(1,'#ac748c');
  g.fillStyle=mask;g.beginPath();g.moveTo(-26,-108);g.lineTo(-33,-149);g.quadraticCurveTo(-21,-151,-9,-127);g.quadraticCurveTo(0,-133,10,-129);g.lineTo(26,-152);g.quadraticCurveTo(33,-145,25,-115);g.quadraticCurveTo(36,-106,21,-97);g.lineTo(11,-88);g.quadraticCurveTo(-1,-83,-13,-96);g.quadraticCurveTo(-22,-101,-26,-108);g.fill();
  shape(g,'#b3607d',[-29,-144,-24,-139,-16,-122,-24,-117]);
  shape(g,'#b3607d',[19,-123,26,-143,24,-122,18,-118]);
  stroke(g,'#7a3d61',2.5,q=>{q.moveTo(-18,-113);q.quadraticCurveTo(-8,-115,-6,-109);q.moveTo(7,-109);q.quadraticCurveTo(13,-117,23,-116);q.moveTo(9,-99);q.lineTo(14,-96);});
  ellipse(g,13,-98,3.4,1.9,'#4b2a4b');ellipse(g,-10,-111,2.1,1.7,phase===3?'#ff7758':'#762f56');ellipse(g,16,-113,2.1,1.7,phase===3?'#ff7758':'#762f56');
  petal(g,2,-120,4.2,-Math.PI/2,'#a65678');
  g.restore();
  if(p.state==='sweep')sweep(g,p.x,p.y-62,p.face===1?0:Math.PI,124,(19-p.timer)/20,'#ffbec3');
  if(p.state==='tell-rush') {
    stroke(g,'#f4a5bda0',2,q=>{q.moveTo(p.x,p.y-11);q.lineTo(p.face===1?RIGHT:LEFT,p.y-11);});
  }
  if(p.state==='tell-leap' || p.state==='tell-rain') {
    ellipse(g,p.target,FLOOR-2,46,5,'#f38cb877');
    glow(g,p.target,FLOOR,39,'#f578a14a');
  }
}

function drawShot(g,shot) {
  const {x,y,kind,radius:r}=shot;
  if(shot.age<shot.delay) {
    stroke(g,'#e3a0c459',1.6,p=>{p.moveTo(x,y);p.lineTo(x,FLOOR-4);});
    petal(g,x,y,9,Math.PI/2,'#ffc5d9');return;
  }
  glow(g,x,y,r*2.45,'#ed9ecb75');
  if(kind==='petal')petal(g,x,y,15,Math.PI/2,'#ffbad1');
  else if(kind==='wave')sweep(g,x,y,shot.vx>0 ? -.53 : Math.PI+.53,38,.23,'#ffc8d8');
  else {
    const angle=Math.atan2(shot.vy,shot.vx);
    ellipse(g,x,y,r*1.25,r*.6,'#ebafea',angle);ellipse(g,x,y,r*.78,r*.29,'#fff1f5',angle);
  }
}

const SPARKS = {hit:[13,'#ffd5dc',4.4],defeat:[30,'#f8a7c7',7],clash:[21,'#ffdeb2',7],dash:[6,'#d085b7',2],jump:[4,'#d4a8d2',2],heal:[17,'#f4abdb',3],land:[25,'#ee9dbd',5.4],cast:[10,'#ddb1ff',3.2]};

export class Art {
  constructor(canvas) {
    this.canvas=canvas;
    this.g=canvas.getContext('2d',{alpha:false});
    this.back=document.createElement('canvas');
    this.back.width=WIDTH;this.back.height=HEIGHT;
    scene(this.back.getContext('2d'));
    const r=seedRandom(637198);
    this.petals=Array.from({length:83},()=>[r()*WIDTH,r()*HEIGHT,13+r()*40,1.1+r()*5,r()*TWO_PI,r()]);
    this.sparks=[];
    this.flash=0;
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  emit(events) {
    for(const e of events) {
      if(!SPARKS[e.kind])continue;
      const [count,color,speed]=SPARKS[e.kind];
      for(let i=0;i<count;i++) {
        const angle=Math.random()*TWO_PI;
        const velocity=(.3+Math.random()*.7)*speed;
        this.sparks.push({x:e.x,y:e.y,vx:Math.cos(angle)*velocity,vy:Math.sin(angle)*velocity-.55,color,size:1+Math.random()*3,age:21+Math.random()*18});
      }
      if(!this.reduced && ['hit','clash','land','defeat'].includes(e.kind))this.flash=6;
    }
  }

  render(time,delta,world) {
    const g=this.g;
    const t=time/1000;
    g.save();
    if(this.flash>0){g.translate(Math.sin(t*95)*this.flash*.48,Math.cos(t*82)*this.flash*.29);this.flash=Math.max(0,this.flash-delta*.85);}
    g.drawImage(this.back,-3,-2,WIDTH+6,HEIGHT+4);
    for(const [x,y,s] of [[112,480,1],[983,480,.95],[432,480,.7],[669,480,.72],[885,356,.64],[211,357,.59]])lantern(g,x,y,s,t);
    if(world) {
      for(const player of world.players) {
        if(player.boss)drawFox(g,player,t);
        else drawFighter(g,player,t);
      }
      for(const shot of world.shots)drawShot(g,shot);
    } else {
      drawFox(g,{x:850,y:481,face:-1,phase:1,state:'rest',hp:1,immune:0},t,true);
      drawFighter(g,{x:634,y:480,id:0,hp:1,face:1,vx:0,stun:0,immune:0,ground:true,dash:0},t,true);
    }
    const count=this.reduced?26:this.petals.length;
    for(let i=0;i<count;i++) {
      const [x,y,speed,size,angle,depth]=this.petals[i];
      const drift=this.reduced ? 0 : t;
      const px=((x-drift*speed*.76+Math.sin(drift*.9+angle)*34)%(WIDTH+24)+WIDTH+24)%(WIDTH+24)-12;
      const py=(y+drift*speed*.57)%(HEIGHT+20)-11;
      petal(g,px,py,size*(.48+Math.abs(Math.cos(drift*1.5+angle))*.52),angle+drift*.96,depth>.73?'#f7a6c6c7':depth>.35?'#cc809f8d':'#9f617c68');
    }
    this.sparks=this.sparks.filter(p=>p.age>0);
    for(const p of this.sparks) {
      g.globalAlpha=Math.min(1,p.age/18);
      petal(g,p.x,p.y,p.size,Math.atan2(p.vy,p.vx),p.color);
      p.x+=p.vx*delta;p.y+=p.vy*delta;p.vy+=.095*delta;p.age-=delta;
    }
    g.restore();
  }
}
