import assert from 'node:assert/strict';
const base=process.env.STAGING_URL||'http://127.0.0.1:8790';
const home=await fetch(base+'/hatchet');assert.equal(home.status,200);const html=await home.text();assert.ok(html.includes('src="/_hatchet/"'));assert.ok(!html.includes('.chatgpt.site'));
for(const path of ['/_hatchet/','/_hatchet/hood.js?v=28','/_hatchet/hood.css?v=28','/_hatchet/kp-preview/music_experiment_g.ogg']){const r=await fetch(base+path);assert.equal(r.status,200,path);const b=await r.arrayBuffer();assert.ok(b.byteLength>100,path);}
const config=await fetch(base+'/_hatchet-kp/config');assert.equal(config.status,200);assert.equal((await config.json()).title,"Hatchet's Hood Hero");
const made=await fetch(base+'/_hatchet-coop/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'vs'})});assert.equal(made.status,200);const host=await made.json();assert.match(host.code,/^[A-Z0-9]{6}$/);
const joined=await fetch(base+'/_hatchet-coop/room/'+host.code+'/join',{method:'POST'});assert.equal(joined.status,200);const guest=await joined.json();assert.equal(guest.kind,'vs');
const presence=await fetch(base+'/_hatchet-coop/room/'+host.code+'/presence',{headers:{'X-Room-Token':host.token}});assert.equal((await presence.json()).guestJoined,true);
const denied=await fetch(base+'/_hatchet-coop/room/'+host.code+'/state');assert.equal(denied.status,403);
const update=await fetch(base+'/_hatchet-coop/room/'+host.code+'/state',{method:'PUT',headers:{'X-Room-Token':host.token,'Content-Type':'application/json'},body:JSON.stringify({mode:'towers',wave:2})});assert.equal(update.status,200);
const state=await fetch(base+'/_hatchet-coop/room/'+host.code+'/state',{headers:{'X-Room-Token':guest.token}});assert.equal((await state.json()).state.wave,2);
console.log('Hatchet migration: page, assets, config, VS room creation/join, presence, host update, guest read, and access denial passed.');
