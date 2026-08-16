const { randomUUID } = require('crypto');
const OPEN = 1;

class GameError extends Error { constructor(message, code='BAD_REQUEST'){super(message);this.code=code;} }

class Room {
  constructor(code, options={}) {
    this.code=code; this.gameType='spy'; this.players=[]; this.phase='lobby'; this.round=0; this.spyToken=null;
    this.location=null; this.topic=null; this.votes=new Map(); this.result=null; this.deadline=null;
    this.timer=null; this.updatedAt=Date.now();
    this.settings={pack:options.pack||'classic',rounds:Math.min(5,Math.max(1,Number(options.rounds)||3)),discussionSeconds:Math.min(600,Math.max(30,Number(options.discussionSeconds)||180)),maxPlayers:Math.min(16,Math.max(3,Number(options.maxPlayers)||10)),customLocations:Array.isArray(options.customLocations)?options.customLocations.map(String).map(v=>v.trim()).filter(Boolean).slice(0,50):[]};
  }
  touch(){this.updatedAt=Date.now();}
  playerByWs(ws){return this.players.find(p=>p.ws===ws);}
  playerByToken(token){return this.players.find(p=>p.token===token);}
  host(){return this.players.find(p=>p.connected);}
  send(ws,payload){if(ws?.readyState===OPEN)ws.send(JSON.stringify(payload));}
  broadcast(payload){this.players.filter(p=>p.connected).forEach(p=>this.send(p.ws,payload));}
  publicState(){const host=this.host();return{code:this.code,gameType:this.gameType,phase:this.phase,round:this.round,settings:this.settings,players:this.players.map(p=>({token:p.id,name:p.name,connected:p.connected,host:p===host,voted:this.votes.has(p.id)})),connectedCount:this.players.filter(p=>p.connected).length,hostName:host?.name||null,deadline:this.deadline,result:this.result};}
  sync(){this.touch();this.broadcast({type:'state',state:this.publicState()});}
  privateState(player){return{role:player.id===this.spyToken?'spy':this.spyToken?'civilian':null,topic:this.topic,location:player.id===this.spyToken?null:this.location};}
  addPlayer(ws,name,sessionToken){
    const clean=String(name||'').trim().replace(/\s+/g,' ').slice(0,24); if(!clean)throw new GameError('Введіть ім’я');
    if(sessionToken){const returning=this.playerByToken(sessionToken);if(returning){returning.ws=ws;returning.connected=true;returning.disconnectedAt=null;this.send(ws,{type:'session',sessionToken:returning.token,playerName:returning.name});this.send(ws,{type:'private-state',state:this.privateState(returning)});this.sync();return returning;}}
    if(this.phase!=='lobby')throw new GameError('Гра вже почалася','GAME_STARTED');
    if(this.players.length>=this.settings.maxPlayers)throw new GameError('Кімната заповнена','ROOM_FULL');
    if(this.players.some(p=>p.name.toLowerCase()===clean.toLowerCase()))throw new GameError('Це ім’я вже зайняте','NAME_TAKEN');
    const player={id:randomUUID(),token:randomUUID(),ws,name:clean,connected:true,disconnectedAt:null};this.players.push(player);this.send(ws,{type:'session',sessionToken:player.token,playerName:player.name});this.sync();return player;
  }
  disconnect(ws){const p=this.playerByWs(ws);if(!p)return;p.connected=false;p.ws=null;p.disconnectedAt=Date.now();this.sync();}
  removeExpired(graceMs){const before=this.players.length;this.players=this.players.filter(p=>p.connected||Date.now()-p.disconnectedAt<graceMs);if(before!==this.players.length)this.sync();}
  requireHost(ws){if(this.host()?.ws!==ws)throw new GameError('Лише організатор може це зробити','FORBIDDEN');}
  requirePlayer(ws){const p=this.playerByWs(ws);if(!p)throw new GameError('Гравця не знайдено');return p;}
  relaySignal(ws,targetId,signal){const sender=this.requirePlayer(ws);const target=this.players.find(p=>p.id===targetId&&p.connected);if(!target)throw new GameError('Гравець для голосового з’єднання недоступний');if(!signal||!['ready','offer','answer','candidate'].includes(signal.kind))throw new GameError('Некоректний WebRTC-сигнал');this.send(target.ws,{type:'voice-signal',fromId:sender.id,signal});}
  start(ws,packs){this.requireHost(ws);const active=this.players.filter(p=>p.connected);if(active.length<3)throw new GameError('Потрібно щонайменше 3 гравці');const pack=packs[this.settings.pack]||packs.classic;const pool=this.settings.customLocations.length>=3?this.settings.customLocations:pack.locations;this.location=pool[Math.floor(Math.random()*pool.length)];this.topic=this.settings.customLocations.length>=3?'Власний набір':pack.topic;this.spyToken=active[Math.floor(Math.random()*active.length)].id;this.round=1;this.result=null;this.players.forEach(p=>{if(p.connected)this.send(p.ws,{type:'private-state',state:this.privateState(p)})});this.beginDiscussion();}
  beginDiscussion(){this.phase='discussion';this.votes.clear();this.setDeadline(this.settings.discussionSeconds,()=>this.startVoting(null,true));this.sync();}
  setDeadline(seconds,callback){clearTimeout(this.timer);this.deadline=Date.now()+seconds*1000;this.timer=setTimeout(callback,seconds*1000);this.timer.unref?.();}
  clearDeadline(){clearTimeout(this.timer);this.timer=null;this.deadline=null;}
  startVoting(ws,automatic=false){if(!automatic)this.requireHost(ws);if(this.phase!=='discussion'&&this.phase!=='tie')throw new GameError('Зараз не етап обговорення');this.phase='voting';this.votes.clear();this.setDeadline(60,()=>this.resolveVotes());this.sync();}
  vote(ws,suspectId){if(this.phase!=='voting')throw new GameError('Голосування ще не почалося');const voter=this.requirePlayer(ws);const suspect=this.players.find(p=>p.id===suspectId);if(!suspect?.connected||suspect===voter)throw new GameError('Некоректний голос');if(this.votes.has(voter.id))throw new GameError('Ви вже проголосували');this.votes.set(voter.id,suspect.id);this.sync();if(this.votes.size>=this.players.filter(p=>p.connected).length)this.resolveVotes();}
  resolveVotes(){if(this.phase!=='voting')return;this.clearDeadline();const counts={};for(const token of this.votes.values())counts[token]=(counts[token]||0)+1;const max=Math.max(0,...Object.values(counts));const leaders=Object.keys(counts).filter(token=>counts[token]===max);if(!max||leaders.length!==1){this.phase='tie';this.setDeadline(30,()=>this.startVoting(null,true));this.sync();return;}if(leaders[0]===this.spyToken){this.phase='spy-guess';this.setDeadline(45,()=>this.end('civilians','Шпигун не встиг назвати локацію'));this.sync();return;}if(this.round>=this.settings.rounds){this.end('spy','Шпигун пережив усі раунди');return;}this.round+=1;this.beginDiscussion();}
  spyGuess(ws,guess){const player=this.requirePlayer(ws);if(player.id!==this.spyToken)throw new GameError('Лише шпигун може назвати локацію','FORBIDDEN');if(!['discussion','spy-guess'].includes(this.phase))throw new GameError('Зараз не можна вгадувати локацію');const correct=String(guess||'').trim().toLowerCase()===this.location.toLowerCase();this.end(correct?'spy':'civilians',correct?'Шпигун вгадав локацію':'Шпигун помилився');}
  end(winner,reason){this.clearDeadline();this.phase='ended';const spy=this.players.find(p=>p.id===this.spyToken);this.result={winner,reason,spyName:spy?.name,location:this.location};this.sync();}
  restart(ws){this.requireHost(ws);if(this.phase!=='ended')throw new GameError('Поточна гра ще не завершена');this.phase='lobby';this.round=0;this.spyToken=null;this.location=null;this.topic=null;this.votes.clear();this.result=null;this.clearDeadline();this.players.forEach(p=>p.connected&&this.send(p.ws,{type:'private-state',state:{role:null,topic:null,location:null}}));this.sync();}
  updateSettings(ws,settings,packs){this.requireHost(ws);if(this.phase!=='lobby')throw new GameError('Налаштування можна змінити лише в лобі');const pack=packs[settings.pack]?settings.pack:this.settings.pack;this.settings={...this.settings,pack,rounds:Math.min(5,Math.max(1,Number(settings.rounds)||this.settings.rounds)),discussionSeconds:Math.min(600,Math.max(30,Number(settings.discussionSeconds)||this.settings.discussionSeconds)),maxPlayers:Math.min(16,Math.max(3,Number(settings.maxPlayers)||this.settings.maxPlayers)),customLocations:Array.isArray(settings.customLocations)?settings.customLocations.map(String).map(v=>v.trim()).filter(Boolean).slice(0,50):this.settings.customLocations};this.sync();}
  destroy(){this.clearDeadline();}
}

class RoomManager {
  constructor(options={}){this.rooms=new Map();this.graceMs=options.graceMs||60000;this.ttlMs=options.ttlMs||6*60*60*1000;this.cleanup=setInterval(()=>this.sweep(),30000);this.cleanup.unref?.();}
  createRoom(options={}){let code;do{code=Math.random().toString(36).slice(2,8).toUpperCase()}while(this.rooms.has(code));const GameRoom=options.gameType==='mafia'?require('./mafiaRoom'):options.gameType==='metro'?require('./metroRoom'):Room;this.rooms.set(code,new GameRoom(code,options));return code;}
  getRoom(code){return this.rooms.get(String(code||'').toUpperCase());}
  disconnect(ws){for(const room of this.rooms.values())room.disconnect(ws);}
  sweep(){for(const[code,room]of this.rooms){room.removeExpired(this.graceMs);if(!room.players.length||Date.now()-room.updatedAt>this.ttlMs){room.destroy();this.rooms.delete(code);}}}
  destroy(){clearInterval(this.cleanup);for(const room of this.rooms.values())room.destroy();}
}
module.exports={GameError,Room,RoomManager};
