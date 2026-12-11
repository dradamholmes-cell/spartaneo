const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const maxAge=6*60*60*1000;
const cors=r=>{const GAME_ORIGIN=new URL(r.url).origin;const o=r.headers.get('Origin');return {'Access-Control-Allow-Origin':o===GAME_ORIGIN||/^http:\/\/localhost:\d+$/.test(o||'')?o:GAME_ORIGIN,'Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Access-Control-Allow-Headers':'Content-Type,X-Room-Token','Access-Control-Max-Age':'86400','Vary':'Origin'};};
const reply=(r,v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors(r),'Content-Type':'application/json','Cache-Control':'no-store'}});
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%alphabet.length]).join('');
async function read(bucket,key){try{const item=await bucket.get(key);return item?await item.json():null;}catch{return null;}}
async function write(bucket,key,value){await bucket.put(key,JSON.stringify(value),{httpMetadata:{contentType:'application/json'}});}
const prefix=c=>'rooms/'+c+'/';
export default {async fetch(r,env){
  if(r.method==='OPTIONS')return new Response(null,{status:204,headers:cors(r)});
  const bucket=env.BUCKET;if(!bucket)return reply(r,{error:'Rooms unavailable'},503);
  const path=new URL(r.url).pathname.split('/').filter(Boolean);
  if(r.method==='GET'&&path[0]==='health')return reply(r,{ok:true});
  if(path[0]!=='room')return reply(r,{error:'Not found'},404);
  if(path.length===1&&r.method==='POST'){
    let options={};try{options=await r.json();}catch{}
    const kind=options.kind==='vs'?'vs':'coop';
    let id;for(let i=0;i<5;i++){id=code();if(!await bucket.head(prefix(id)+'meta'))break;}
    const token=crypto.randomUUID(),now=Date.now();
    await write(bucket,prefix(id)+'meta',{host:token,guest:null,kind,created:now,updated:now});
    await write(bucket,prefix(id)+'state',{state:{mode:'menu',stamp:now}});
    return reply(r,{code:id,token,kind});
  }
  const id=path[1];
  if(!/^[A-Z0-9]{6}$/.test(id||''))return reply(r,{error:'Invalid room code'},400);
  const key=prefix(id),meta=await read(bucket,key+'meta');
  if(!meta||Date.now()-meta.created>maxAge)return reply(r,{error:'Room expired or missing'},404);
  const token=r.headers.get('X-Room-Token');
  if(path[2]==='join'&&r.method==='POST'){
    if(meta.guest)return reply(r,{error:'Room already has two players'},409);
    const guest=crypto.randomUUID();meta.guest=guest;meta.updated=Date.now();
    await write(bucket,key+'meta',meta);return reply(r,{code:id,token:guest,kind:meta.kind||'coop'});
  }
  if(!token||(token!==meta.host&&token!==meta.guest))return reply(r,{error:'Room access denied'},403);
  if(path[2]==='presence'&&r.method==='GET')return reply(r,{kind:meta.kind||'coop',guestJoined:!!meta.guest});
  if(path[2]==='state'){
    if(r.method==='GET')return reply(r,await read(bucket,key+'state')||{state:{mode:'menu'}});
    if(r.method==='PUT'&&token===meta.host){
      const raw=await r.text();if(raw.length>120000)return reply(r,{error:'State too large'},413);
      let state;try{state=JSON.parse(raw);}catch{return reply(r,{error:'Invalid state'},400);}
      if(!['menu','towers','missiles','result'].includes(state?.mode))return reply(r,{error:'Invalid mode'},400);
      await write(bucket,key+'state',{state});return reply(r,{ok:true});
    }
  }
  if(path[2]==='commands'){
    if(r.method==='GET'&&token===meta.host)return reply(r,await read(bucket,key+'commands')||{seq:0,commands:[]});
    if(r.method==='PUT'&&token===meta.guest){
      let body;try{body=await r.json();}catch{return reply(r,{error:'Invalid commands'},400);}
      if(!Number.isSafeInteger(body?.seq)||!Array.isArray(body.commands)||body.commands.length>50)return reply(r,{error:'Invalid commands'},400);
      const commands=body.commands.filter(c=>Number.isSafeInteger(c.seq)&&['tower','build_guard','build_sniper','build_pulse','upgrade_power','upgrade_reach','bomb','intercept','spawn_opp','spawn_tank'].includes(c.type)&&Number.isFinite(c.x)&&Number.isFinite(c.y)&&c.x>=0&&c.x<=1200&&c.y>=0&&c.y<=520).map(c=>({seq:c.seq,type:c.type,x:c.x,y:c.y}));
      const old=await read(bucket,key+'commands');if(body.seq<(old?.seq||0))return reply(r,{ok:true});
      await write(bucket,key+'commands',{seq:body.seq,commands});return reply(r,{ok:true});
    }
  }
  return reply(r,{error:'Method not allowed'},405);
}};
