import {KEY, STEP, EMPTY, makeWorld, stepWorld, cleanInput, predictFighter, mergeInput} from './combat.js';
import {Art} from './art.js';
import {DirectLink, DuelLink, parseCode, roomLink} from './network.js';

const $=id=>document.getElementById(id);
const stage=$('stage');
const art=new Art($('arena'));
const controls=$('control-dialog');
const fullscreen=$('fullscreen');
stage.style.setProperty('--arena-backdrop',`url("${art.back.toDataURL('image/webp',.82)}")`);
const keyMap={ArrowLeft:KEY.left,ArrowRight:KEY.right,ArrowUp:KEY.up,ArrowDown:KEY.down,KeyZ:KEY.jump,KeyX:KEY.slash,KeyC:KEY.dash,KeyA:KEY.focus,KeyF:KEY.cast,KeyD:KEY.bloom,KeyS:KEY.long};
const keyboard=new Set();
const pointers=new Map();
let pad=0,padMenu=false,previous=0,pressed=0,released=0;
let screen='home',world=null,online=null,role=null,paused=false,disconnected=false;
let match=0,snapshotFrame=-1,seq=0,ack=0,lastRemote=0,incoming=[],pending=[],events=[];
let remoteHeld=0,remoteFrame=-100,direct=false;
let predicted=null,smooth=null,ready=[false,false],currentCode='';
let audio=null,muted=false;
try { muted=localStorage.getItem('petalfall-muted')==='yes'; } catch { /* Storage can be disabled. */ }

function show(id,visible) { $(id).hidden=!visible; }
function setText(id,value) { if($(id).textContent!==value)$(id).textContent=value; }

let fullscreenNotice;
function updateFullscreen() {
  show('fullscreen',Boolean(document.fullscreenEnabled));
  const label=document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
  setText('fullscreen-label',label);
  fullscreen.setAttribute('aria-label',label);
  show('fullscreen-status',false);
}

async function toggleFullscreen() {
  try {
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    setText('fullscreen-status','Use your browser’s fullscreen command, such as F11 on Windows.');
    show('fullscreen-status',true);
    clearTimeout(fullscreenNotice);
    fullscreenNotice=setTimeout(()=>show('fullscreen-status',false),4200);
  }
}

function updateSound() {
  setText('sound',muted?'Sound off':'Sound on');
  $('sound').setAttribute('aria-pressed',String(muted));
  $('sound').setAttribute('aria-label',muted?'Unmute sound':'Mute sound');
}

function unlockAudio() {
  if(muted || !globalThis.AudioContext)return;
  try {
    if(!audio)audio=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  } catch { /* Play remains available without audio. */ }
}

const TONES={jump:[260,460,.08,.036,'sine'],dash:[280,102,.13,.027,'triangle'],slash:[490,165,.09,.035,'triangle'],hit:[180,67,.15,.072,'triangle'],clash:[1200,510,.19,.045,'triangle'],cast:[275,710,.2,.043,'sine'],heal:[477,953,.26,.041,'sine'],warn:[220,192,.29,.04,'sine'],land:[120,43,.24,.078,'triangle'],start:[542,730,.23,.034,'sine'],defeat:[323,95,.45,.044,'triangle']};

function playEvents(batch) {
  art.emit(batch);
  if(muted || document.hidden || audio?.state!=='running')return;
  for(const {kind} of batch) {
    const tone=TONES[kind];
    if(!tone)continue;
    const [start,end,seconds,volume,type]=tone;
    const now=audio.currentTime;
    const oscillator=audio.createOscillator();
    const gain=audio.createGain();
    oscillator.type=type;oscillator.frequency.setValueAtTime(start,now);oscillator.frequency.exponentialRampToValueAtTime(end,now+seconds);
    gain.gain.setValueAtTime(.001,now);gain.gain.exponentialRampToValueAtTime(volume,now+.012);gain.gain.exponentialRampToValueAtTime(.001,now+seconds);
    oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(now);oscillator.stop(now+seconds);
  }
}

function heldKeys() {
  let mask=pad;
  for(const code of keyboard)mask|=keyMap[code];
  for(const code of pointers.values())mask|=keyMap[code];
  return mask;
}

function capture() {
  const held=heldKeys();
  const change=mergeInput(held,previous);
  pressed|=change.pressed;released|=change.released;previous=held;
}

function readInput() {
  const result={held:previous,pressed,released};
  pressed=0;released=0;
  return result;
}

function clearInput() {
  keyboard.clear();pointers.clear();pad=0;previous=0;pressed=0;released=0;
}

function padInput() {
  const gamepad=Array.from(navigator.getGamepads?.()??[]).find(item=>item?.connected && item.mapping==='standard');
  let mask=0;
  if(gamepad && screen==='fight' && !controls.open) {
    const button=index=>gamepad.buttons[index]?.pressed;
    if(gamepad.axes[0]<-.28 || button(14))mask|=KEY.left;
    if(gamepad.axes[0]>.28 || button(15))mask|=KEY.right;
    if(gamepad.axes[1]<-.32 || button(12))mask|=KEY.up;
    if(gamepad.axes[1]>.32 || button(13))mask|=KEY.down;
    for(const [index,key] of [[0,KEY.jump],[2,KEY.slash],[1,KEY.focus],[3,KEY.bloom],[7,KEY.dash],[6,KEY.long],[5,KEY.cast]])if(button(index))mask|=key;
    if(button(9) && !padMenu)togglePause();
    padMenu=Boolean(button(9));
  } else padMenu=false;
  if(paused || controls.open)mask=0;
  if(mask!==pad){pad=mask;capture();}
}

function switchScreen(next) {
  screen=next;
  clearInput();
  stage.classList.toggle('playing',next==='fight');
  show('fight-menu',next==='fight');show('shortcuts',next==='home');
  show('menu',next==='home');show('lobby',next==='lobby');show('hud',next==='fight');
  show('touch',next==='fight');show('match-dialog',false);show('announcement',false);
}

function showShare(visible) {
  direct=false;
  show('room-entry',!visible);show('room-share',visible);show('direct-room',false);
  show('direct',!visible);
  setText('direct','Connect manually');
}

function lobbyBusy(busy) {
  $('host').disabled=busy;
  $('join-form').querySelector('button').disabled=busy;
}

function resetNetworkState() {
  snapshotFrame=-1;seq=0;ack=0;lastRemote=0;incoming=[];pending=[];events=[];
  remoteHeld=0;remoteFrame=-100;
  predicted=null;smooth=null;ready=[false,false];
}

function startBoss() {
  online?.close();online=null;role=null;
  world=makeWorld('boss');paused=false;disconnected=false;
  art.sparks=[];switchScreen('fight');
  $('fight-menu').focus({preventScroll:true});
}

function leave() {
  online?.close();online=null;world=null;role=null;
  paused=false;disconnected=false;currentCode='';
  const url=new URL(location.href);
  if(url.searchParams.has('room')) {
    url.searchParams.delete('room');
    history.replaceState(null,'',url);
  }
  resetNetworkState();switchScreen('home');
  $('duel').focus({preventScroll:true});
}

function openLobby() {
  switchScreen('lobby');
  showShare(false);lobbyBusy(false);setText('lobby-status','');
  $('host').focus({preventScroll:true});
}

function startNetworkFight(host) {
  role=host?'host':'guest';
  match=host?1:0;resetNetworkState();
  world=makeWorld('duel');paused=false;disconnected=false;
  art.sparks=[];switchScreen('fight');
  $('fight-menu').focus({preventScroll:true});
  if(host)sendState();
}

function dial(host,code='') {
  online?.close();
  showShare(false);lobbyBusy(true);
  setText('lobby-status',host?'Opening your room…':'Connecting to the host…');
  const link=new DuelLink(host,code,{
    room(roomCode) {
      currentCode=roomCode;$('room-code').value=roomCode;
      setText('copy','Copy link');showShare(true);
      setText('lobby-status','Waiting for a rival to join.');
      $('copy').focus({preventScroll:true});
    },
    open:startNetworkFight,
    message:receive,
    close:(reason,connected)=>linkClosed(link,reason,connected)
  });
  online=link;
  link.start();
}

function linkClosed(link,reason,connected) {
  if(online!==link)return;
  online=null;
  if(connected && screen==='fight') {
    disconnected=true;paused=false;clearInput();show('announcement',false);
    matchDialog('ONLINE DUEL','Connection closed',reason,'',null);
  } else if(direct) {
    openDirect();setText('lobby-status',reason);
  } else {
    showShare(false);lobbyBusy(false);setText('lobby-status',reason);
  }
}

function openDirect() {
  online?.close();online=null;direct=true;
  show('room-entry',false);show('room-share',false);show('direct-room',true);
  show('direct-choices',true);show('direct-exchange',false);show('direct-output-row',false);show('direct-form',false);
  show('direct',true);setText('direct','Use a room code');
  setText('lobby-status','One player creates an offer. The other opens this screen and chooses “Use an offer.”');
  $('direct-host').focus({preventScroll:true});
}

function signalOutput(value,label) {
  $('direct-output').value=value;setText('direct-output-label',label);setText('direct-copy','Copy');
  show('direct-output-row',true);
}

function signalInput(label) {
  $('direct-input').value='';setText('direct-input-label',label);
  $('direct-form').querySelector('button').disabled=false;
  show('direct-form',true);
}

async function beginDirect(host) {
  unlockAudio();
  if(!globalThis.RTCPeerConnection){setText('lobby-status','This browser doesn’t support online play.');return;}
  let link;
  try {
    link=new DirectLink(host,{
      open:startNetworkFight,
      message:receive,
      close:(reason,connected)=>linkClosed(link,reason,connected)
    });
    online=link;
    show('direct-choices',false);show('direct-exchange',true);
    if(!host) {
      signalInput('Paste the host’s offer code');
      setText('lobby-status','Send the resulting answer code back to the host.');
      $('direct-input').focus({preventScroll:true});
      return;
    }
    setText('lobby-status','Creating a direct connection offer…');
    const offer=await link.offer();
    if(online!==link)return;
    signalOutput(offer,'Send this offer code');signalInput('Paste their answer code');
    setText('lobby-status','Your rival needs the entire offer code.');
    $('direct-copy').focus({preventScroll:true});
  } catch {
    if(online===link)linkClosed(link,'Couldn’t create a direct connection. Try again.',false);
  }
}

async function copyField(field,text,button) {
  try {await navigator.clipboard.writeText(text);setText(button,'Copied');}
  catch {field.focus();field.select();setText('lobby-status','Copy the selected code and send it to your rival.');}
}

function sendState() {
  online?.send({type:'world',match,ack,world,events});
  events=[];
}

function receive(message) {
  if(role==='host' && message.type==='input' && message.match===match && Number.isSafeInteger(message.seq)) {
    if(message.seq<=lastRemote || message.seq>lastRemote+180) return;
    lastRemote=message.seq;
    incoming.push({seq:message.seq,...cleanInput(message)});
    if(incoming.length>12)incoming.splice(0,incoming.length-5);
  } else if(role==='host' && message.type==='ready' && message.match===match && world?.phase==='done') {
    ready[1]=true;maybeRematch();
  } else if(role==='guest' && message.type==='world' && Number.isSafeInteger(message.match) && message.match>=match) {
    const next=message.world;
    if(next?.mode!=='duel' || next.players?.length!==2 || !Array.isArray(next.shots) || !Number.isSafeInteger(next.frame))return;
    if(message.match!==match) {
      match=message.match;resetNetworkState();paused=false;art.sparks=[];clearInput();
    }
    if(next.frame<=snapshotFrame)return;
    if(next.round!==world.round)smooth=null;
    snapshotFrame=next.frame;
    world=next;
    if(Array.isArray(message.events))playEvents(message.events.slice(0,32));
    pending=pending.filter(input=>input.seq>message.ack);
    predicted=next.players[1];
    if(next.phase==='fight')for(const input of pending)predicted=predictFighter(predicted,input);
  }
}

function maybeRematch() {
  if(role==='host' && ready.every(Boolean)) {
    match++;resetNetworkState();world=makeWorld('duel');paused=false;clearInput();art.sparks=[];
    sendState();
  }
}

function requestRematch() {
  if(role==='guest') {
    ready[1]=true;
    online?.send({type:'ready',match});
  } else {
    ready[0]=true;
    maybeRematch();
  }
}

function step() {
  const input=readInput();
  if(screen!=='fight' || !world || disconnected)return;
  const local=paused || controls.open ? EMPTY : input;
  if(role==='guest') {
    if(!match)return;
    if(world.phase==='done')return;
    const command={type:'input',match,seq:++seq,...local};
    pending.push(command);
    if(pending.length>36)pending.shift();
    if(world.phase==='fight' && predicted)predicted=predictFighter(predicted,local);
    online?.send(command);
    return;
  }
  if(role===null && (paused || controls.open))return;
  let remote=EMPTY;
  if(role==='host') {
    for(let i=0;i<3 && incoming.length>=4;i++) {
      const older=incoming.shift();
      remote={held:older.held,pressed:remote.pressed|older.pressed,released:remote.released|older.released};
      ack=older.seq;
    }
    const command=incoming.shift();
    if(command) {
      remote={held:command.held,pressed:remote.pressed|command.pressed,released:remote.released|command.released};
      ack=command.seq;
      remoteHeld=command.held;
      remoteFrame=world.frame;
    } else remote={held:world.frame-remoteFrame<12 ? remoteHeld : 0,pressed:0,released:0};
  }
  const prior=world.phase;
  if(prior==='done')return;
  stepWorld(world,[local,remote]);
  playEvents(world.events);
  if(role==='host') {
    events.push(...world.events);
    if(world.frame%3===0 || prior!==world.phase)sendState();
  }
}

function renderedWorld(delta) {
  if(role!=='guest' || !world || !predicted)return world;
  const [remote,local]=world.players;
  const targets=[remote,world.phase==='fight' ? predicted : local];
  if(!smooth)smooth=targets.map(p=>({...p}));
  smooth=targets.map((p,i)=>{
    const current=smooth[i];
    const fraction=Math.min(1,delta*(i===0?.48:.84));
    if(Math.abs(current.x-p.x)>135 || world.phase!=='fight')return {...p};
    return {...p,x:current.x+(p.x-current.x)*fraction,y:current.y+(p.y-current.y)*fraction};
  });
  return {...world,players:smooth};
}

function setMeter(id,fraction) { $(id).style.transform=`scaleX(${Math.min(1,Math.max(0,fraction))})`; }

function life(id,p) {
  const el=$(id);
  if(el.dataset.hp===`${p.hp}/${p.max}`)return;
  el.dataset.hp=`${p.hp}/${p.max}`;
  el.setAttribute('role','img');
  el.setAttribute('aria-label',`${p.hp} of ${p.max} health`);
  el.replaceChildren(...Array.from({length:p.max},(_,i)=>{
    const pip=document.createElement('i');
    pip.className=i<p.hp?'pip full':'pip';return pip;
  }));
}

let dialogKind='';
function matchDialog(label,title,note,action,handler) {
  const opened=!$('match-dialog').hidden;
  const changed=dialogKind!==title;
  dialogKind=title;
  setText('result-label',label);setText('result-title',title);setText('result-note',note);
  show('continue',Boolean(action));setText('continue',action);
  $('continue').disabled=handler===null;
  $('continue').onclick=handler;
  show('match-dialog',true);show('touch',false);
  if(!opened || changed)(action && handler ? $('continue') : $('exit')).focus({preventScroll:true});
}

function updateHud() {
  if(screen!=='fight' || !world || disconnected)return;
  const duel=world.mode==='duel';
  const id=role==='guest'?1:0;
  const player=world.players[id];
  const opponent=world.players[1-id];
  stage.classList.toggle('guest',id===1);
  setText('left-name',duel ? (id===1?'YOU · GOLD':'YOU · ROSE') : 'YOU');setText('match-label',duel?`DUEL · ROUND ${world.round}`:'BOSS TRIAL');
  life('left-life',player);setMeter('left-bloom',player.bloom/100);
  show('right-hud',duel);show('boss-hud',!duel);
  if(duel) {
    setText('right-name',id===1?'RIVAL · ROSE':'RIVAL · GOLD');life('right-life',opponent);setMeter('right-bloom',opponent.bloom/100);
    setText('score',`${world.score[id]}  ·  ${world.score[1-id]}`);
  } else {
    setText('score','');setMeter('boss-life',opponent.hp/opponent.max);
    const meter=$('boss-meter');
    if(meter.getAttribute('aria-valuenow')!==String(opponent.hp))meter.setAttribute('aria-valuenow',String(opponent.hp));
  }
  let announcement='';
  if(role==='guest' && !match)announcement='Connecting…';
  else if(world.phase==='count')announcement=duel ? String(Math.ceil(world.timer/54)) : 'Fox of the Last Shrine';
  else if(world.phase==='break')announcement=world.winner===-1?'Draw':world.winner===id?'Round won':'Round lost';
  else if(world.phase==='fight' && world.frame-world.fightAt<23)announcement='Fight';
  show('announcement',Boolean(announcement) && !paused && !controls.open);
  setText('announcement',announcement);
  if(world.phase==='done') {
    const won=world.winner===id;
    if(duel) {
      const waiting=ready[id];
      matchDialog('ONLINE DUEL',won?'Duel won':'Duel lost',waiting?'Waiting for your rival.':'First to two rounds.',waiting?'Waiting…':'Rematch',waiting?null:requestRematch);
    } else matchDialog('BOSS TRIAL',won?'Shrine cleared':'Trial failed',won?'The guardian falls silent.':'Watch the guardian’s windups for an opening.',won?'Play again':'Retry',startBoss);
  } else if(paused) {
    matchDialog(duel?'ONLINE DUEL':'BOSS TRIAL',duel?'Match menu':'Paused',duel?'The duel continues while this menu is open.':'','Resume',togglePause);
  } else if(!$('match-dialog').hidden) {
    show('match-dialog',false);show('touch',true);
  }
}

function togglePause() {
  if(screen!=='fight' || disconnected || world?.phase==='done')return;
  paused=!paused;clearInput();
  if(!paused)$('fight-menu').focus({preventScroll:true});
}

$('sound').onclick=()=>{
  muted=!muted;updateSound();
  try { localStorage.setItem('petalfall-muted',muted?'yes':'no'); } catch { /* Preference is optional. */ }
  unlockAudio();
};
$('help').onclick=()=>{clearInput();controls.showModal();};
fullscreen.onclick=toggleFullscreen;
document.addEventListener('fullscreenchange',updateFullscreen);
controls.addEventListener('close',clearInput);
$('duel').onclick=()=>{unlockAudio();openLobby();};
$('boss').onclick=()=>{unlockAudio();startBoss();};
$('lobby-back').onclick=leave;
$('exit').onclick=leave;
$('fight-menu').onclick=togglePause;
$('host').onclick=()=>{unlockAudio();dial(true);};
$('join-form').onsubmit=event=>{
  event.preventDefault();
  const code=parseCode($('room-input').value);
  if(code){unlockAudio();dial(false,code);}
  else {setText('lobby-status','Enter the eight characters shown in your rival’s room.');$('room-input').focus();}
};
$('copy').onclick=()=>copyField($('room-code'),roomLink(currentCode),'copy');
$('direct').onclick=()=>{
  if(direct){online?.close();online=null;openLobby();}
  else openDirect();
};
$('direct-host').onclick=()=>beginDirect(true);
$('direct-join').onclick=()=>beginDirect(false);
$('direct-copy').onclick=()=>copyField($('direct-output'),$('direct-output').value,'direct-copy');
$('direct-form').onsubmit=async event=>{
  event.preventDefault();
  const link=online;
  if(!link)return;
  const button=$('direct-form').querySelector('button');
  button.disabled=true;
  try {
    if(link.host) {
      await link.finish($('direct-input').value);
      if(online===link && !link.connected)setText('lobby-status','Connecting to your rival…');
    } else {
      setText('lobby-status','Creating the answer code…');
      const answer=await link.answer($('direct-input').value);
      if(online!==link)return;
      show('direct-form',false);signalOutput(answer,'Send this answer code');
      setText('lobby-status','Waiting for the host to paste your answer.');
      $('direct-copy').focus({preventScroll:true});
    }
  } catch(error) {
    if(online!==link)return;
    button.disabled=false;
    setText('lobby-status',error.message||'Couldn’t use that connection code.');
  }
};

addEventListener('keydown',event=>{
  if(event.key==='Escape' && !event.repeat && !controls.open && !document.fullscreenElement && screen==='fight') {
    event.preventDefault();togglePause();return;
  }
  if(screen!=='fight' || paused || controls.open || $('match-dialog').contains(document.activeElement) || !keyMap[event.code] || event.ctrlKey || event.metaKey || event.altKey)return;
  event.preventDefault();keyboard.add(event.code);capture();unlockAudio();
});
addEventListener('keyup',event=>{if(keyboard.delete(event.code)){event.preventDefault();capture();}});
addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',clearInput);
for(const button of $('touch').querySelectorAll('button')) {
  button.addEventListener('pointerdown',event=>{
    if(paused || controls.open)return;
    event.preventDefault();pointers.set(event.pointerId,button.dataset.key);capture();unlockAudio();
    button.setPointerCapture(event.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,event=>{
    if(pointers.delete(event.pointerId))capture();
  });
}

updateSound();
updateFullscreen();
const invite=parseCode(new URL(location.href).searchParams.get('room')??'');
if(invite){openLobby();$('room-input').value=invite;dial(false,invite);}
let previousTime=performance.now(),accumulator=0;
function advanceClock(now,limit) {
  const elapsed=Math.min(limit,Math.max(0,now-previousTime));
  previousTime=Math.max(now,previousTime);accumulator+=elapsed;
  while(accumulator>=STEP){step();accumulator-=STEP;}
  return elapsed;
}

// A hidden host still runs the duel while its canvas is idle.
setInterval(()=>{
  if(document.hidden && role==='host' && screen==='fight' && !disconnected)advanceClock(performance.now(),250);
},40);

function frame(now) {
  padInput();
  const elapsed=advanceClock(now,100);
  updateHud();
  art.render(now,elapsed/STEP,renderedWorld(elapsed/STEP));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
