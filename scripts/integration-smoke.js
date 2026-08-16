const WebSocket=require('../server/node_modules/ws');
const url=process.env.SMOKE_WS_URL||'ws://127.0.0.1:5000';

class Client{
 constructor(){this.messages=[];this.waiters=[];this.ws=new WebSocket(url);this.ws.on('message',raw=>{const message=JSON.parse(raw);this.messages.push(message);this.waiters=[...this.waiters.filter(waiter=>{if(waiter.match(message)){waiter.resolve(message);return false}return true})]})}
 async open(){if(this.ws.readyState===WebSocket.OPEN)return;await new Promise((resolve,reject)=>{this.ws.once('open',resolve);this.ws.once('error',reject)})}
 send(payload){this.ws.send(JSON.stringify(payload))}
 wait(match,timeout=3000){const existing=this.messages.find(match);if(existing)return Promise.resolve(existing);return new Promise((resolve,reject)=>{const waiter={match,resolve};this.waiters.push(waiter);setTimeout(()=>{this.waiters=this.waiters.filter(w=>w!==waiter);reject(new Error('Timeout waiting for server message'))},timeout)})}
 close(){this.ws.close()}
}
async function scenario(gameType){
 const creator=new Client();await creator.open();creator.send({type:'create-room',settings:{gameType}});const{roomCode}=await creator.wait(m=>m.type==='room-created');creator.close();
 const clients=[new Client(),new Client(),new Client()];await Promise.all(clients.map(c=>c.open()));
 for(let i=0;i<clients.length;i++){clients[i].send({type:'join-room',roomCode,playerName:`${gameType}-${i+1}`});await clients[i].wait(m=>m.type==='session')}
 await clients[0].wait(m=>m.type==='state'&&m.state.connectedCount===3);
 clients[0].send({type:'start-game',roomCode});
 const expected=gameType==='spy'?'discussion':gameType==='mafia'?'night-mafia':'speech';
 await clients[0].wait(m=>m.type==='state'&&m.state.phase===expected);
 await Promise.all(clients.map(c=>c.wait(m=>m.type==='private-state'&&m.state.role!==null||m.type==='private-state'&&m.state.card)));
 clients.forEach(c=>c.close());return `${gameType}:${roomCode}:${expected}`;
}
(async()=>{for(const type of ['spy','mafia','metro'])console.log(await scenario(type))})().catch(error=>{console.error(error);process.exitCode=1});
