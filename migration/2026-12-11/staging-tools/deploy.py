import json, pathlib, subprocess, sys, base64
ROOT=pathlib.Path.home()/"workspace/spartaneo-recovery-2026-12-11"
sources=json.load(open(ROOT/'staging-tools/sources.json'))
items=[]
for path,v in sorted(sources.items()):
    it={"path":path,"hash":v["hash"],"bytes":v["bytes"],"ct":v["content_type"],"url":v["source_url"]}
    if v["source_url"] is None:
        it["b64"]=base64.b64encode((ROOT/'staging'/path.lstrip('/')).read_bytes()).decode()
    items.append(it)
# batches: embedded first, then by bytes 70MB
batches=[]; cur=[]; curbytes=0
embedded=[i for i in items if i["url"] is None]
rest=[i for i in items if i["url"] is not None]
for i in embedded:
    if i["path"]=="/api/izzy-products.json": i["url"]="https://spartaneo.com/api/izzy-products?storefront=main"; del i["b64"]; rest.insert(0,i)
    else: batches.append([i])
for i in rest:
    if curbytes+i["bytes"]>70_000_000 and cur: batches.append(cur); cur=[]; curbytes=0
    cur.append(i); curbytes+=i["bytes"]
if cur: batches.append(cur)
print("batches",[(len(b),sum(i['bytes'] for i in b)//1000000) for b in batches])
JS=r'''
async () => {
 const ITEMS=__ITEMS__;
 const tok=await cloudflare.request({method:"GET",path:`/accounts/${accountId}/pages/projects/spartaneo-site/upload-token`});
 const jwt=tok.result.jwt;
 const H={Authorization:`Bearer ${jwt}`,"Content-Type":"application/json"};
 const api=async(p,body)=>{const r=await fetch("https://api.cloudflare.com/client/v4"+p,{method:"POST",headers:H,body:JSON.stringify(body)});
   const j=await r.json(); if(!j.success) throw new Error(p+" "+r.status+" "+JSON.stringify(j.errors)); return j;};
 const missing=new Set((await api("/pages/assets/check-missing",{hashes:ITEMS.map(i=>i.hash)})).result);
 const todo=ITEMS.filter(i=>missing.has(i.hash));
 const log={total:ITEMS.length,missing:todo.length,uploaded:0,bytes:0,mismatch:[],errors:[]};
 const b64=buf=>{const u=new Uint8Array(buf);let s="";for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
 let group=[],groupBytes=0;
 const flush=async()=>{ if(!group.length)return;
   await api("/pages/assets/upload",group);
   log.uploaded+=group.length; group=[];groupBytes=0; };
 for(const it of todo){
   try{
     let value;
     if(it.b64) value=it.b64;
     else{
       const r=await fetch(it.url,{headers:{"User-Agent":"Mozilla/5.0"}});
       if(!r.ok) throw new Error("fetch "+r.status+" "+it.url);
       const buf=await r.arrayBuffer();
       if(buf.byteLength!==it.bytes) log.mismatch.push([it.path,it.bytes,buf.byteLength]);
       value=b64(buf); log.bytes+=buf.byteLength;
     }
     group.push({key:it.hash,value,base64:true,metadata:{contentType:it.ct}});
     groupBytes+=it.bytes;
     if(groupBytes>16_000_000) await flush();
   }catch(e){ log.errors.push(it.path+": "+e.message); }
 }
 await flush();
 await api("/pages/assets/upsert-hashes",{hashes:ITEMS.map(i=>i.hash)});
 return log;
}
'''
start=int(sys.argv[1]) if len(sys.argv)>1 else 0
end=int(sys.argv[2]) if len(sys.argv)>2 else len(batches)
for idx in range(start,end):
    code=JS.replace("__ITEMS__",json.dumps(batches[idx]))
    args=json.dumps({"account_id":"378debddbf9eae372d44aa409f0a6987","code":code})
    print(f"batch {idx} items={len(batches[idx])}",flush=True)
    r=subprocess.run(["/opt/hatch/bin/cloudflare","execute","--arguments-json",args],capture_output=True,text=True,timeout=1800)
    print(r.stdout[-3000:]); print(r.stderr[-1000:],file=sys.stderr)
    if r.returncode!=0: sys.exit(r.returncode)
