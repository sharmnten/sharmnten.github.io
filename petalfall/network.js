const PROTOCOL = 1;
const PREFIX = 'petalfall-duel-v1-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CDN = [
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',
  'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'
];
let library;

function loadScript(url) {
  return new Promise((resolve,reject) => {
    const script=document.createElement('script');
    script.src=url;
    const timer=setTimeout(fail,4500);
    function fail() {
      clearTimeout(timer);script.remove();reject(new Error('Signaling client unavailable'));
    }
    script.onload=()=>{
      clearTimeout(timer);
      if(globalThis.Peer)resolve(globalThis.Peer);
      else fail();
    };
    script.onerror=fail;
    document.head.append(script);
  });
}

function loadPeer() {
  if(globalThis.Peer)return Promise.resolve(globalThis.Peer);
  if(!library)library=loadScript(CDN[0]).catch(()=>loadScript(CDN[1])).catch(error=>{library=null;throw error;});
  return library;
}

export function parseCode(value) {
  const code=value.trim().toUpperCase();
  return /^[A-HJ-NP-Z2-9]{8}$/.test(code) ? code : '';
}

export function roomLink(code) {
  const url=new URL(location.href);
  url.searchParams.set('room',code);
  url.hash='';
  return url.href;
}

function generateCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)),value=>ALPHABET[value % ALPHABET.length]).join('');
}

function describe(error) {
  if(error.type==='peer-unavailable')return 'Room not found. Check the code and ask the host to keep the room open.';
  if(error.type==='unavailable-id')return 'That room code is in use. Create a new room.';
  if(error.type==='browser-incompatible' || error.type==='ssl-unavailable')return 'Online play needs a browser with WebRTC support.';
  if(error.type==='webrtc')return 'The browsers couldn’t connect directly. Try a different network.';
  return 'Couldn’t reach the room service. Try again in a moment.';
}

export class DuelLink {
  constructor(host,code,handlers) {
    this.host=host;
    this.code=host ? generateCode() : code;
    this.handlers=handlers;
    this.closed=false;
    this.connected=false;
    this.lastHeard=0;
    this.timer=0;
    this.watchdog=0;
  }

  async start() {
    if(!('RTCPeerConnection' in globalThis)) {
      this.fail('This browser doesn’t support online play.');
      return;
    }
    this.timer=setTimeout(()=>this.fail('Couldn’t open the room service. Try again.'),13000);
    try {
      const Peer=await loadPeer();
      if(this.closed)return;
      this.peer=new Peer(this.host ? PREFIX+this.code : undefined,{secure:true});
      this.peer.on('error',error=>{
        if(!this.connected)this.fail(describe(error));
        else if(error.type==='webrtc')this.fail(describe(error));
      });
      this.peer.on('open',()=>{
        if(this.closed)return;
        clearTimeout(this.timer);
        if(this.host) this.handlers.room(this.code);
        else {
          this.armConnectionTimeout();
          this.bind(this.peer.connect(PREFIX+this.code,{label:'petalfall-v1',serialization:'json',reliable:true,metadata:{version:PROTOCOL}}));
        }
      });
      this.peer.on('connection',connection=>{
        if(this.closed || !this.host || this.channel || connection.metadata?.version!==PROTOCOL) {
          connection.on('open',()=>{connection.send({type:'busy'});setTimeout(()=>connection.close(),250);});
          return;
        }
        this.armConnectionTimeout();
        this.bind(connection);
      });
      this.peer.on('disconnected',()=>{
        if(!this.connected && !this.closed)this.fail('The room service disconnected. Create or join the room again.');
      });
    } catch {
      this.fail('Couldn’t load online play. Check your connection and try again.');
    }
  }

  armConnectionTimeout() {
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>this.fail('The connection timed out. Check the room code or try a different network.'),18000);
  }

  bind(channel) {
    if(!channel){this.fail('Couldn’t open a connection to that room.');return;}
    this.channel=channel;
    channel.on('open',()=>{
      if(this.closed)return;
      this.send({type:'hello',version:PROTOCOL});
    });
    channel.on('data',message=>{
      if(this.closed || !message || typeof message.type!=='string')return;
      if(message.type==='busy'){this.fail('That room already has two players.');return;}
      if(message.type==='hello') {
        if(message.version!==PROTOCOL){this.fail('Both players need the same version. Refresh the page.');return;}
        if(this.connected)return;
        clearTimeout(this.timer);
        this.connected=true;
        this.lastHeard=performance.now();
        this.watchdog=setInterval(()=>{
          if(performance.now()-this.lastHeard>18000)this.fail('Connection lost. Reopen the room to play again.');
          else this.send({type:'heartbeat'});
        },3000);
        this.handlers.open(this.host);
        return;
      }
      if(!this.connected)return;
      this.lastHeard=performance.now();
      if(message.type!=='heartbeat')this.handlers.message(message);
    });
    channel.on('close',()=>this.fail(this.connected ? 'The other player left the room.' : 'The room closed before you connected.'));
    channel.on('error',error=>this.fail(describe(error)));
  }

  send(message) {
    if(!this.closed && this.channel?.open && this.channel.bufferSize<32)this.channel.send(message);
  }

  fail(reason) {
    if(this.closed)return;
    const wasConnected=this.connected;
    this.close();
    this.handlers.close(reason,wasConnected);
  }

  close() {
    this.closed=true;
    this.connected=false;
    clearTimeout(this.timer);
    clearInterval(this.watchdog);
    this.channel?.close();
    this.peer?.destroy();
  }
}

function readSignal(value,type) {
  try {
    const code=value.trim();
    if(!code.startsWith('PF1.') || code.length>16000)throw new Error();
    const signal=JSON.parse(atob(code.slice(4)));
    if(signal.type!==type || typeof signal.sdp!=='string' || !signal.sdp.includes('m=application'))throw new Error();
    return signal;
  } catch {
    throw new Error(`Paste the complete ${type} code from the other player.`);
  }
}

export class DirectLink {
  constructor(host,handlers) {
    this.host=host;
    this.handlers=handlers;
    this.closed=false;
    this.connected=false;
    this.peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}]});
    this.peer.onconnectionstatechange=()=>{
      if(this.peer.connectionState==='failed')this.fail('The browsers couldn’t connect directly. Try a different network.');
    };
    if(host)this.bind(this.peer.createDataChannel('petalfall-v1'));
    else this.peer.ondatachannel=event=>this.bind(event.channel);
  }

  async collect(description) {
    await this.peer.setLocalDescription(description);
    if(this.peer.iceGatheringState!=='complete')await new Promise(resolve=>{
      const finish=()=>{
        clearTimeout(timer);this.peer.removeEventListener('icegatheringstatechange',changed);resolve();
      };
      const changed=()=>{if(this.peer.iceGatheringState==='complete')finish();};
      const timer=setTimeout(finish,5200);
      this.peer.addEventListener('icegatheringstatechange',changed);
    });
    if(this.closed)throw new Error('Room closed.');
    return `PF1.${btoa(JSON.stringify(this.peer.localDescription.toJSON()))}`;
  }

  async offer() { return this.collect(await this.peer.createOffer()); }

  async answer(value) {
    await this.peer.setRemoteDescription(readSignal(value,'offer'));
    return this.collect(await this.peer.createAnswer());
  }

  async finish(value) {
    await this.peer.setRemoteDescription(readSignal(value,'answer'));
    if(!this.connected)this.timer=setTimeout(()=>this.fail('The connection timed out. Try a different network.'),18000);
  }

  bind(channel) {
    this.channel=channel;
    channel.onopen=()=>{
      clearTimeout(this.timer);
      this.connected=true;this.lastHeard=performance.now();
      this.watchdog=setInterval(()=>{
        if(performance.now()-this.lastHeard>18000)this.fail('Connection lost. Reopen the room to play again.');
        else this.send({type:'heartbeat'});
      },3000);
      this.handlers.open(this.host);
    };
    channel.onmessage=event=>{
      if(typeof event.data!=='string')return;
      try {
        const message=JSON.parse(event.data);
        this.lastHeard=performance.now();
        if(message?.type!=='heartbeat' && typeof message?.type==='string')this.handlers.message(message);
      } catch { /* Ignore malformed messages. */ }
    };
    channel.onclose=()=>this.fail(this.connected?'The other player left the room.':'The room closed before you connected.');
    channel.onerror=()=>this.fail('The direct connection was interrupted.');
  }

  send(message) {
    if(!this.closed && this.channel?.readyState==='open' && this.channel.bufferedAmount<45000)this.channel.send(JSON.stringify(message));
  }

  fail(reason) {
    if(this.closed)return;
    const wasConnected=this.connected;
    this.close();
    this.handlers.close(reason,wasConnected);
  }

  close() {
    this.closed=true;this.connected=false;
    clearTimeout(this.timer);clearInterval(this.watchdog);
    this.channel?.close();this.peer.close();
  }
}
