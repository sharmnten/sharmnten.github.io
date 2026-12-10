export const WIDTH = 1100;
export const HEIGHT = 560;
export const FLOOR = 480;
export const LEFT = 49;
export const RIGHT = 1051;
export const PLATFORMS = [{x:174,y:365,w:195},{x:462,y:293,w:176},{x:731,y:365,w:195}];
export const STEP = 1000 / 60;
export const KEY = Object.freeze({left:1,right:2,up:4,down:8,jump:16,slash:32,dash:64,focus:128,cast:256,bloom:512,long:1024});
export const KEY_MASK = Object.values(KEY).reduce((mask, key) => mask | key, 0);
export const EMPTY = Object.freeze({held:0,pressed:0,released:0});
const COST = 30;
const MOVEMENT = KEY.left | KEY.right | KEY.up | KEY.down;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const toward = (value, target, speed) => value < target ? Math.min(target, value + speed) : Math.max(target, value - speed);

function fighter(id, boss, duel) {
  const hp = boss ? 42 : duel ? 6 : 8;
  return {
    id, boss, x:id === 0 ? (duel ? 324 : 306) : boss ? 754 : 776, y:FLOOR,
    w:boss ? 43 : 15, h:boss ? 122 : 43, vx:0, vy:0, face:id === 0 ? 1 : -1,
    hp, max:hp, bloom:boss ? 0 : 30, ground:true, airJump:true, airDash:true,
    dash:0, dashCool:0, buffer:0, coyote:0, stun:0, immune:0, cooldown:0,
    attack:null, charge:0, focus:0, focusDone:false, long:0, bloomCharge:0, drop:0,
    state:'rest', timer:65, combo:0, phase:1, target:0, land:false
  };
}

export function makeWorld(mode) {
  const world = {mode, frame:0, round:0, score:[0,0], phase:'', timer:0, winner:null, shotId:0, events:[]};
  startRound(world);
  return world;
}

function startRound(world) {
  world.round++;
  world.phase = 'count';
  world.timer = world.mode === 'duel' ? 160 : 106;
  world.winner = null;
  world.shots = [];
  world.players = [fighter(0,false,world.mode === 'duel'), fighter(1,world.mode === 'boss',world.mode === 'duel')];
}

function event(world, kind, x, y, id = 0) {
  world.events.push({frame:world.frame, kind, x, y, id});
}

function makeAttack(p, dir, reach, damage, kind='slash') {
  const heavy = kind !== 'slash';
  p.attack = {dir, reach, damage, kind, age:0, hit:false, windup:heavy ? 4 : 2, end:heavy ? 18 : 12};
  p.cooldown = heavy ? 33 : 19;
}

function addShot(world, p, x, y, vx, vy, kind, extra={}) {
  world.shots.push({id:++world.shotId, owner:p.id, x, y, vx, vy, kind, age:0,
    radius:kind === 'wave' ? 18 : 13, life:kind === 'spell' ? 44 : 92, delay:0, gravity:0, damage:1, ...extra});
}

function cast(p, held, world) {
  if (p.bloom < COST || p.cooldown > 9) return;
  p.bloom -= COST;
  p.cooldown = 24;
  if (held & KEY.up) addShot(world,p,p.x,p.y-49,0,-12,'spell',{radius:34,life:23,damage:p.boss ? 1 : 2});
  else if ((held & KEY.down) && !p.ground) {
    p.vy = 13;
    p.immune = Math.max(p.immune,17);
    addShot(world,p,p.x,p.y-4,0,0,'dive',{radius:33,life:23,damage:2});
  } else addShot(world,p,p.x+28*p.face,p.y-24,12*p.face,0,'spell',{damage:2});
  event(world,'cast',p.x,p.y-24,p.id);
}

function move(p, drop, platforms) {
  const oldY = p.y;
  p.x = clamp(p.x + p.vx, LEFT + p.w, RIGHT - p.w);
  p.y += p.vy;
  p.ground = false;
  if (p.y >= FLOOR) {
    p.y = FLOOR;
    p.ground = true;
  } else if (platforms && p.vy >= 0 && !drop) {
    for (const platform of PLATFORMS) {
      if (oldY <= platform.y && p.y >= platform.y && p.x + p.w * .55 > platform.x && p.x - p.w * .55 < platform.x + platform.w) {
        p.y = platform.y;
        p.ground = true;
        break;
      }
    }
  }
  if (p.ground) {
    p.vy = 0;
    p.airJump = true;
    p.airDash = true;
  } else if (p.y < 85) {
    p.y = 85;
    p.vy = Math.max(0,p.vy);
  }
}

function beginDash(p, ticks, world) {
  p.dash = ticks;
  p.dashCool = 30;
  p.vy = 0;
  p.vx = p.face * 14;
  if (!p.ground) p.airDash = false;
  event(world,'dash',p.x,p.y-20,p.id);
}

export function advanceFighter(p, input, world) {
  const {held,pressed,released} = input;
  const axis = Number(Boolean(held & KEY.right)) - Number(Boolean(held & KEY.left));
  const wall = p.x <= LEFT + p.w ? -1 : p.x >= RIGHT - p.w ? 1 : 0;
  if (p.immune) p.immune--;
  if (p.cooldown) p.cooldown--;
  if (p.dashCool) p.dashCool--;
  if (p.drop) p.drop--;
  if (p.attack && ++p.attack.age > p.attack.end) p.attack = null;
  p.coyote = p.ground ? 6 : Math.max(0,p.coyote-1);
  p.buffer = pressed & KEY.jump ? 7 : Math.max(0,p.buffer-1);
  if (p.stun) {
    p.stun--;
    p.vy = Math.min(13,p.vy + .56);
    move(p,p.drop,true);
    return;
  }
  if (!p.dash && axis) p.face = axis;
  if ((pressed & KEY.dash) && p.dashCool === 0 && (p.ground || p.airDash)) beginDash(p,10,world);

  if (held & KEY.long && p.ground && !p.dash) p.long++;
  else if (p.long) {
    if (p.long >= 26 && p.ground && !p.dash) beginDash(p,21,world);
    p.long = 0;
  }

  if (p.buffer && !p.dash) {
    if (p.ground && p.y < FLOOR && held & KEY.down) {
      p.drop = 11;
      p.y += 3;
      p.ground = false;
      p.vy = 3;
      p.coyote = 0;
      p.buffer = 0;
    } else if (p.coyote || wall || p.airJump) {
      if (!p.coyote && wall) {
        p.vx = -wall * 8.9;
        p.face = -wall;
        p.airJump = true;
        p.airDash = true;
      } else if (!p.coyote) p.airJump = false;
      p.vy = p.coyote || wall ? -11.4 : -10.4;
      p.ground = false;
      p.coyote = 0;
      p.buffer = 0;
      event(world,'jump',p.x,p.y,p.id);
    }
  }
  if (!(held & KEY.jump) && p.vy < -5) p.vy = -5;

  const dir = held & KEY.up ? 'up' : held & KEY.down && !p.ground ? 'down' : p.face;
  if ((pressed & KEY.slash) && !p.cooldown) {
    makeAttack(p,dir,55,1);
    event(world,'slash',p.x,p.y-22,p.id);
  }
  if (held & KEY.slash) p.charge++;
  else if (p.charge) {
    if (p.charge >= 28 && !p.cooldown) {
      makeAttack(p,dir,83,3,'charged');
      event(world,'slash',p.x,p.y-22,p.id);
    }
    p.charge = 0;
  }
  if (held & KEY.bloom) p.bloomCharge++;
  else if (p.bloomCharge) {
    if (p.bloomCharge >= 23 && !p.cooldown) {
      makeAttack(p,dir,76,1,'bloom');
      event(world,'slash',p.x,p.y-22,p.id);
    }
    p.bloomCharge = 0;
  }
  if (held & KEY.focus) {
    p.focus++;
    if (p.focus >= 43 && p.ground && !p.dash && p.hp < p.max && p.bloom >= COST && !p.focusDone) {
      p.bloom -= COST;
      p.hp++;
      p.focusDone = true;
      event(world,'heal',p.x,p.y-28,p.id);
    }
  } else if (p.focus || released & KEY.focus) {
    if (p.focus < 15 && !p.focusDone) cast(p,held,world);
    p.focus = 0;
    p.focusDone = false;
  }
  if (pressed & KEY.cast) cast(p,held,world);

  if (p.dash) {
    p.immune = Math.max(p.immune,p.dash > 2 ? 2 : 0);
    p.vx = p.face * (p.dash > 10 ? 15.7 : 13.8);
    p.dash--;
  } else {
    const focusing = p.ground && p.focus > 12 && !p.focusDone;
    const speed = p.ground && p.long ? 1 : focusing ? 1.15 : 4.75;
    p.vx = toward(p.vx,axis * speed,p.ground ? 1.47 : .68);
    p.vy = Math.min(wall && axis === wall ? 3.4 : 13.5,p.vy + .57);
  }
  move(p,p.drop,true);
}

function attackBox(p) {
  const a = p.attack;
  if (!a || a.hit || a.age < a.windup || a.age > a.windup + 5) return null;
  const center = p.y - p.h * .52;
  if (a.dir === 'up') return [p.x-28,p.y-p.h-a.reach,p.x+28,center];
  if (a.dir === 'down') return [p.x-27,center,p.x+27,p.y+a.reach];
  return [p.x+Math.min(0,a.dir*a.reach)-7,center-24,p.x+Math.max(0,a.dir*a.reach)+7,center+23];
}

function overlaps(a,b) {
  return a && b && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

function body(p) { return [p.x-p.w,p.y-p.h,p.x+p.w,p.y]; }

function damage(world, p, amount, from, kind, force = 5) {
  if (p.immune || p.hp <= 0) return false;
  p.hp = Math.max(0,p.hp - amount);
  p.immune = p.boss ? 12 : 32;
  if (!p.boss) {
    p.stun = 9;
    p.vx = (p.x >= from ? 1 : -1) * force;
    p.vy = -4.1;
    p.dash = 0;
    p.attack = null;
    p.focus = 0;
    p.charge = 0;
    p.long = 0;
  }
  event(world,p.hp === 0 ? 'defeat' : 'hit',p.x,p.y-p.h*.56,p.id);
  return true;
}

function resolveBlades(world) {
  const [first,second] = world.players;
  const attacks = [attackBox(first),attackBox(second)];
  if (overlaps(...attacks)) {
    for (const p of world.players) {
      p.attack.hit = true;
      p.vx = p.face * -5;
      p.stun = 5;
      p.immune = Math.max(p.immune,9);
    }
    event(world,'clash',(first.x+second.x)/2,(first.y+second.y)/2-24);
    return;
  }
  for (const p of world.players) {
    const target = world.players[1-p.id];
    if (!p.attack || !overlaps(attacks[p.id],body(target))) continue;
    const attack = p.attack;
    if (!damage(world,target,attack.damage,p.x,attack.kind)) continue;
    attack.hit = true;
    p.bloom = Math.min(100,p.bloom + (attack.kind === 'bloom' ? 40 : 16));
    if (attack.dir === 'down') {
      p.vy = -9.6;
      p.ground = false;
      p.airJump = true;
      p.airDash = true;
    }
  }
}

function aimBoss(boss, p) {
  if (Math.abs(p.x - boss.x) > 15) boss.face = Math.sign(p.x - boss.x);
}

function beginBoss(boss, state, ticks, world) {
  boss.state = state;
  boss.timer = ticks;
  if (state.startsWith('tell')) event(world,'warn',boss.x,boss.y-66,boss.id);
}

function bossThink(p, target, world) {
  if (p.immune) p.immune--;
  p.timer--;
  p.phase = p.hp <= 14 ? 3 : p.hp <= 28 ? 2 : 1;
  const rest = 61 - p.phase * 11;
  if (p.state === 'rest') {
    aimBoss(p,target);
    p.vx = Math.abs(p.x-target.x) > 106 ? p.face * (1.28 + p.phase * .38) : 0;
    if (p.timer <= 0) {
      const pattern = p.phase === 1 ? ['sweep','rush','leap'] : p.phase === 2 ? ['rush','rain','sweep','leap'] : ['rain','rush','leap','sweep','rain'];
      let attack = pattern[p.combo++ % pattern.length];
      if (attack === 'sweep' && Math.abs(p.x-target.x) > 175) attack = 'rush';
      p.target = clamp(target.x + target.vx * 9,105,995);
      beginBoss(p,`tell-${attack}`,38 - p.phase*4,world);
    }
  } else if (p.state.startsWith('tell')) {
    p.vx = 0;
    if (p.timer <= 0) {
      const attack = p.state.slice(5);
      beginBoss(p,attack,attack === 'leap' ? 95 : attack === 'rush' ? 31 : attack === 'rain' ? 42 : 19,world);
      event(world,'slash',p.x,p.y-50,p.id);
      if (attack === 'leap') {
        p.vy = -15.8;
        p.ground = false;
        p.land = true;
      }
      if (attack === 'rain') {
        for (const offset of [-196,-98,0,98,196].slice(p.phase === 3 ? 0 : 1,p.phase === 3 ? 5 : 4)) {
          const x = clamp(p.target + offset,75,1025);
          addShot(world,p,x,118,0,9.5,'petal',{radius:18,life:67,delay:15+Math.abs(offset)/9});
        }
      }
    }
  } else if (p.state === 'sweep') {
    p.vx = p.timer > 11 ? p.face * 4.5 : 0;
    if (overlaps([p.x + Math.min(-25,p.face*124),p.y-112,p.x + Math.max(25,p.face*124),p.y+3],body(target))) damage(world,target,1,p.x,'sweep',7);
    if (p.timer <= 0) beginBoss(p,'rest',rest,world);
  } else if (p.state === 'rush') {
    p.vx = p.face * (8.3 + p.phase * 1.1);
    if (overlaps([p.x-55,p.y-100,p.x+55,p.y+2],body(target))) damage(world,target,1,p.x,'rush',9);
    if (p.timer <= 0 || p.x <= LEFT+p.w || p.x >= RIGHT-p.w) beginBoss(p,'rest',rest,world);
  } else if (p.state === 'leap') {
    p.vx = clamp((p.target-p.x)*.065,-9,9);
    if (overlaps(body(p),body(target))) damage(world,target,1,p.x,'leap',8);
  } else {
    p.vx = 0;
    if (p.timer <= 0) beginBoss(p,'rest',rest,world);
  }
  p.vy = Math.min(16,p.vy + .67);
  move(p,false,false);
  if (p.state === 'leap' && p.ground && p.land) {
    p.land = false;
    for (const direction of [-1,1]) addShot(world,p,p.x,FLOOR-13,direction * (6.6+p.phase*.65),0,'wave',{life:95});
    event(world,'land',p.x,FLOOR,p.id);
    beginBoss(p,'rest',rest+12,world);
  }
}

function resolveShots(world) {
  world.shots = world.shots.filter(shot => {
    shot.age++;
    if (shot.age <= shot.delay) return true;
    const owner = world.players[shot.owner];
    if (shot.kind === 'dive') {
      shot.x = owner.x;
      shot.y = owner.y - 7;
    } else {
      shot.x += shot.vx;
      shot.y += shot.vy;
      shot.vy += shot.gravity;
    }
    if (shot.age > shot.life || shot.x < 26 || shot.x > 1074 || shot.y < 33 || shot.y > FLOOR + 17) return false;
    const {x,y,radius:r} = shot;
    const p = world.players[1-shot.owner];
    return !overlaps([x-r,y-r,x+r,y+r],body(p)) || !damage(world,p,shot.damage,x,shot.kind);
  });
}

export function stepWorld(world, commands) {
  world.frame++;
  world.events = [];
  if (world.phase === 'done') return;
  if (world.phase === 'count') {
    if (--world.timer <= 0) {
      world.phase = 'fight';
      world.fightAt = world.frame;
      event(world,'start',WIDTH/2,HEIGHT/2);
    }
    return;
  }
  if (world.phase === 'break') {
    if (--world.timer <= 0) startRound(world);
    return;
  }
  advanceFighter(world.players[0],commands[0] ?? EMPTY,world);
  if (world.mode === 'boss') bossThink(world.players[1],world.players[0],world);
  else advanceFighter(world.players[1],commands[1] ?? EMPTY,world);
  resolveBlades(world);
  resolveShots(world);
  const [a,b] = world.players;
  if (a.hp && b.hp) return;
  world.winner = a.hp ? 0 : b.hp ? 1 : -1;
  if (world.winner !== -1) world.score[world.winner]++;
  world.phase = world.mode === 'boss' || world.score.some(score => score >= 2) ? 'done' : 'break';
  world.timer = world.phase === 'break' ? 115 : 0;
}

export function mergeInput(held, previous) {
  return {held,pressed:held & ~previous,released:previous & ~held};
}

export function predictFighter(p, input) {
  const copy = {...p, attack:p.attack && {...p.attack}};
  advanceFighter(copy,input,{events:[],shots:[],shotId:0,frame:0});
  return copy;
}

export function cleanInput(message) {
  return {
    held:(message.held | 0) & KEY_MASK,
    pressed:(message.pressed | 0) & (KEY_MASK & ~MOVEMENT),
    released:(message.released | 0) & (KEY_MASK & ~MOVEMENT)
  };
}
