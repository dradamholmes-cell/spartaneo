import json, pathlib, urllib.parse, hashlib, base64
from blake3 import blake3
ROOT=pathlib.Path.home()/"workspace/spartaneo-recovery-2026-12-11"
probes=json.load(open('/tmp/probes.json'))
redirects={}
for path,(status,loc,ct) in probes.items():
    if status in ('301','302','307','308') and loc and path not in ('/plato',):
        u=urllib.parse.urlparse(loc)
        target=(u.path+('?'+u.query if u.query else '')+('#'+u.fragment if u.fragment else '')) if u.netloc=='spartaneo.com' else loc
        redirects[path]=[int(status),target]
redirects.update({
 '/trippy/':[308,'/trippy'],'/rap-room/':[308,'/rap-room'],
 '/trippy':[307,'/#shirts'],'/rap-room':[307,'/boombox.html'],'/leolabs':[308,'/leolabs-v8.html'],
 '/buy-now':[307,'/'],'/support-izzy':[307,'/'],
 '/go/mostly-empty/lulu':[302,'https://www.lulu.com/shop/adam-holmes/mostly-empty-somewhat-divine/paperback/product-je88j99.html'],
 '/go/mostly-empty/printify':[302,'https://spartaneo.printify.me/product/32895486/halloween-ville'],
 '/games/defcon-overdrive':[307,'https://www.spartaneo.com/hatchet'],
 '/lab/cypher':[307,'/api/code-projects/cypher/live'],
 '/lab/leolabs-beat-lab-v7':[308,'/api/code-projects/leolabs-beat-lab-v7/live'],
 '/lab/ogb-news-red-sea':[308,'/news/red-sea'],
 '/book-manager/':[308,'/book-manager'],'/game/':[308,'/game'],'/comics/':[308,'/comics'],
})
pages=sorted([p for p,(s,l,c) in probes.items() if s=='200' and p != '/environment/bigfoot-mannequin.webp']+['/','/book-manager'])
# shirt mapping with Christmas bug preserved
products=json.load(open(ROOT/'backup/live-site/api/trippy/products.json'))['data']
christmas={p['id'] for p in sorted(products,key=lambda x:x['id'],reverse=True)[:5]}
shirtmap={p['id']:( 'https://spartaneo.printify.me/products' if p['id'] in christmas else p['buy_url']) for p in products}
sources=json.load(open(ROOT/'staging-tools/sources.json'))
assets=sorted(sources.keys())
# add shells
for p in sorted((ROOT/'staging/_shells').glob('*.html')):
    rel='/_shells/'+p.name; data=p.read_bytes()
    h=blake3(base64.b64encode(data)+b'html').hexdigest()[:32]
    sources[rel]={"hash":h,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest(),
      "source_url":None,"content_type":"text/html; charset=utf-8","backup_path":"captured-live-shell"}
    assets.append(rel)
worker=f'''// Spartaneo Priority Zero staging Worker (Pages advanced mode _worker.js)
// Source of truth: 2026-12-11 live backup. No ChatGPT Sites dependency.
// Shirt catalog = captured snapshot (see REPORT.md); production freshness needs
// PRINTIFY_API_TOKEN re-issued by Leo + complete-v1 logic port. Never legacy repo catalog.
const REDIRECTS={json.dumps(redirects,sort_keys=True)};
const PAGES=new Set({json.dumps(pages)});
const ASSETS=new Set({json.dumps(sorted(assets))});
const SHIRTS={json.dumps(shirtmap,sort_keys=True)};
const API={{"/api/trippy/products":"/api/trippy/products.json","/api/trippy/config":"/api/trippy/config.json","/api/izzy-products":"/api/izzy-products.json","/api/arcade/lobby":"/api/arcade/lobby.json"}};
function notFound(){{return new Response("Not Found",{{status:404,headers:{{"content-type":"text/plain;charset=UTF-8"}}}});}}
async function asset(env,url,path,req,ct){{
  let target=new URL(path,url);
  for(let i=0;i<4;i++){{
    const r=await env.ASSETS.fetch(new Request(target,{{method:req.method,headers:req.headers}}));
    if([301,302,307,308].includes(r.status)){{
      const loc=r.headers.get("location"); if(!loc) return r;
      target=new URL(loc,url); continue;
    }}
    if(r.status===404) return notFound();
    const h=new Headers(r.headers);
    if(ct) h.set("content-type",ct);
    if(path.startsWith("/assets/")) h.set("cache-control","public, max-age=31536000, immutable");
    return new Response(req.method==="HEAD"?null:r.body,{{status:r.status,headers:h}});
  }}
  return notFound();
}}
export default {{async fetch(req,env){{
  const url=new URL(req.url); const path=decodeURIComponent(url.pathname);
  if(req.method!=="GET"&&req.method!=="HEAD"){{
    return new Response(JSON.stringify({{error:"not_implemented_on_staging",detail:"Write APIs need DB/secrets reimplementation; see REPORT.md"}}),{{status:501,headers:{{"content-type":"application/json"}}}});
  }}
  if(path.startsWith("/tools")||path.startsWith("/signin-with-chatgpt")||path.startsWith("/plato")||path.startsWith("/studio")) return notFound();
  const red=REDIRECTS[path];
  if(red) return new Response(null,{{status:red[0],headers:{{location:red[1]}}}});
  let m=path.match(/^\\/trippy\\/product\\/([^/]+)$/);
  if(m){{
    if(!/^[0-9a-f]{{24}}$/.test(m[1])) return notFound();
    return new Response(null,{{status:302,headers:{{location:SHIRTS[m[1]]||"https://spartaneo.printify.me/products"}}}});
  }}
  if(API[path]){{
    const r=await asset(env,url,API[path],req,"application/json");
    const h=new Headers(r.headers); h.set("cache-control","no-store");
    return new Response(r.body,{{status:r.status,headers:h}});
  }}
  m=path.match(/^\\/api\\/izzy-product\\/([0-9a-f]{{24}})$/);
  if(m){{
    const r=await env.ASSETS.fetch(new URL("/api/izzy-products.json",url));
    const data=await r.json(); const item=(data.data||[]).find(x=>x.id===m[1]);
    if(!item) return notFound();
    return new Response(JSON.stringify({{data:item}}),{{headers:{{"content-type":"application/json","cache-control":"no-store"}}}});
  }}
  m=path.match(/^\\/api\\/books\\/([^/]+)\\/asset\\/social$/);
  if(m) return asset(env,url,`/api/books/${{m[1]}}/asset/social.jpg`,req,"image/jpeg");
  m=path.match(/^\\/api\\/code-projects\\/([^/]+)\\/live$/);
  if(m) return asset(env,url,`/api/code-projects/${{m[1]}}/live.html`,req,"text/html; charset=utf-8");
  if(/^\\/shop\\/product\\/[^/]+$/.test(path)) return asset(env,url,"/_shells/shop-product.html",req,"text/html; charset=utf-8");
  if(/^\\/trippy\\/order\\/[^/]+$/.test(path)) return asset(env,url,"/_shells/trippy-order.html",req,"text/html; charset=utf-8");
  if(/^\\/stores\\/[^/]+$/.test(path)) return asset(env,url,"/_shells/stores.html",req,"text/html; charset=utf-8");
  if(/^\\/lab\\/[^/]+$/.test(path)&&!PAGES.has(path)&&!ASSETS.has(path)) return asset(env,url,"/_shells/lab.html",req,"text/html; charset=utf-8");
  if(PAGES.has(path)){{
    const idx=path==="/" ? "/index.html" : (path.endsWith("/")?path+"index.html":path+"/index.html");
    return asset(env,url,idx,req,"text/html; charset=utf-8");
  }}
  if(ASSETS.has(path)&&!path.endsWith("/index.html")&&path!=="/index.html") return asset(env,url,path,req);
  return notFound();
}}}};
'''
(ROOT/'staging/_worker.js').write_text(worker)
data=worker.encode(); h=blake3(base64.b64encode(data)+b'js').hexdigest()[:32]
sources['/_worker.js']={"hash":h,"bytes":len(data),"sha256":hashlib.sha256(data).hexdigest(),"source_url":None,"content_type":"application/javascript","backup_path":"generated"}
manifest={k:v['hash'] for k,v in sources.items()}
(ROOT/'staging-tools/sources.json').write_text(json.dumps(sources,indent=1,sort_keys=True))
(ROOT/'staging-tools/manifest.json').write_text(json.dumps(manifest,indent=1,sort_keys=True))
print(len(manifest),'manifest entries; worker',len(data),'pages',len(pages),'redirects',len(redirects))
