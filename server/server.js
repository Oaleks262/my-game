const path=require('path');
const fs=require('fs');
const express=require('express');
const http=require('http');
const WebSocket=require('ws');
const {RoomManager}=require('./rooms');
const packs=require('./content');

const PORT=Number(process.env.PORT)||5000;
const HOST=process.env.HOST||'0.0.0.0';
const app=express();app.disable('x-powered-by');
const server=http.createServer(app);
const wss=new WebSocket.Server({server,maxPayload:16*1024,perMessageDeflate:false});
const rooms=new RoomManager();
const rate=new WeakMap();

app.get('/api/health',(_req,res)=>res.json({status:'ok',uptime:Math.round(process.uptime()),rooms:rooms.rooms.size}));
app.get('/api/packs',(_req,res)=>res.json(Object.fromEntries(Object.entries(packs).map(([id,p])=>[id,{label:p.label,count:p.locations.length}]))));
const build=path.resolve(__dirname,'../client/build');
if(fs.existsSync(build)){app.use(express.static(build,{maxAge:'1d'}));app.get('*',(_req,res)=>res.sendFile(path.join(build,'index.html')))}

function sendError(ws,error){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'error',code:error.code||'SERVER_ERROR',message:error.message||'Сталася помилка'}));}
function allowed(ws){const now=Date.now();const entry=rate.get(ws)||{at:now,count:0};if(now-entry.at>10000){entry.at=now;entry.count=0}entry.count+=1;rate.set(ws,entry);return entry.count<=40;}

wss.on('connection',ws=>{
 ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true});
 ws.on('message',raw=>{try{
  if(!allowed(ws))throw Object.assign(new Error('Забагато команд. Спробуйте за кілька секунд.'),{code:'RATE_LIMIT'});
  let data;try{data=JSON.parse(raw.toString())}catch{throw new Error('Некоректний формат повідомлення')}
  if(data.type==='create-room'){const roomCode=rooms.createRoom(data.settings);ws.send(JSON.stringify({type:'room-created',roomCode}));return}
  const room=rooms.getRoom(data.roomCode);if(!room)throw Object.assign(new Error('Кімнату не знайдено'),{code:'ROOM_NOT_FOUND'});
  switch(data.type){
   case'join-room':room.addPlayer(ws,data.playerName,data.sessionToken);break;
   case'update-settings':room.updateSettings(ws,data.settings||{},packs);break;
   case'start-game':room.start(ws,packs);break;
   case'start-voting':room.startVoting(ws);break;
   case'cast-vote':room.vote(ws,data.suspectToken);break;
   case'spy-guess':room.spyGuess(ws,data.guess);break;
   case'mafia-action':room.mafiaAction(ws,data.targetId);break;
   case'doctor-action':room.doctorAction(ws,data.targetId);break;
   case'detective-action':room.detectiveAction(ws,data.targetId);break;
   case'finish-speech':room.finishSpeech(ws);break;
   case'metro-action':room.useAction(ws,data.targetId);break;
   case'restart-game':room.restart(ws);break;
   case'voice-signal':room.relaySignal(ws,data.targetId,data.signal);break;
   default:throw new Error('Невідома команда');
  }
 }catch(error){console.warn(JSON.stringify({event:'command_error',code:error.code||'BAD_REQUEST',message:error.message}));sendError(ws,error)}});
 ws.on('close',()=>rooms.disconnect(ws));ws.on('error',()=>rooms.disconnect(ws));
});
const heartbeat=setInterval(()=>wss.clients.forEach(ws=>{if(!ws.isAlive)return ws.terminate();ws.isAlive=false;ws.ping()}),30000);heartbeat.unref?.();
server.on('close',()=>{clearInterval(heartbeat);rooms.destroy()});
if(require.main===module)server.listen(PORT,HOST,()=>console.log(JSON.stringify({event:'server_started',url:`http://${HOST}:${PORT}`})));
module.exports={app,server,rooms};
