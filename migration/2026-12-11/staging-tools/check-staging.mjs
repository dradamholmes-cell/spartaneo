import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const root=process.env.STAGING_DIR;
if(!root) throw new Error('Set STAGING_DIR to the recovered staging bundle directory.');
const base=process.env.STAGING_URL||'http://127.0.0.1:8790';
const manifest=JSON.parse(await fs.readFile(new URL('./manifest.json',import.meta.url),'utf8'));
const worker=await fs.readFile(root+'/_worker.js','utf8');
const redirects=JSON.parse(worker.match(/const REDIRECTS=(.*);/)[1]);
const shirts=JSON.parse(worker.match(/const SHIRTS=(.*);/)[1]);
const results=[];
async function check(path,expected,status=200,location){
 try{
 const r=await fetch(base+path,{redirect:'manual'});
 const b=Buffer.from(await r.arrayBuffer());
 const match=r.status===status && (!expected || b.equals(expected)) && (!location || r.headers.get('location')===location);
 results.push({path,status:r.status,expectedStatus:status,bytes:b.length,match,location:r.headers.get('location'),expectedLocation:location});
 }catch(e){results.push({path,match:false,error:e.message});}
}
const jobs=Object.keys(manifest).filter(p=>p!=='/_worker.js'&&!p.startsWith('/_shells/')&&p!=='/_hatchet-coop.js'&&p!=='/_hatchet-config.json').map(p=>async()=>{
 let route=p;
 if(p.endsWith('/index.html')) route=p==='/index.html'?'/':p==='/_hatchet/index.html'? '/_hatchet/' :p.slice(0,-11);
 if(redirects[route]||route.startsWith('/studio'))return;
 await check(route,await fs.readFile(root+p));
});
for(const [p,[s,l]] of Object.entries(redirects))if(!p.startsWith('/tools'))jobs.push(()=>check(p,null,s,l));
for(const [id,l] of Object.entries(shirts))jobs.push(()=>check('/trippy/product/'+id,null,302,l));
for(const p of ['/TRIPPY','/Trippy','/index.html','/cover.webp','/unknown-xyz','/unknown-xyz.js','/api/unknown-xyz','/tools','/plato','/studio'])jobs.push(()=>check(p,Buffer.from('Not Found'),404));
for(const p of ['/api/trippy/products?refresh=1&catalog=complete-v1','/api/trippy/products?collection=public&refresh=1&catalog=complete-v1'])jobs.push(async()=>check(p,await fs.readFile(root+'/api/trippy/products.json')));
let i=0;await Promise.all(Array.from({length:6},async()=>{while(i<jobs.length)await jobs[i++]();}));
await fs.writeFile(process.env.VALIDATION_OUTPUT||'staging-validation.json',JSON.stringify(results,null,2));
console.log(JSON.stringify({checked:results.length,passed:results.filter(x=>x.match).length,failed:results.filter(x=>!x.match)},null,2));
