import json,pathlib,subprocess,sys
ROOT=pathlib.Path.home()/"workspace/spartaneo-recovery-2026-12-11"
meta=json.load(open(ROOT/'staging-tools/chunks.json'))
urls={}
for line in open(ROOT/'staging-tools/chunk-urls.jsonl'):
    try:
        d=json.loads(line)
        if 'url' in d: urls[pathlib.Path(d['path']).name]=d['url']
    except: pass
JS=r'''
async () => {
 const URL_="__URL__", ITEMS=__ITEMS__;
 const tok=await cloudflare.request({method:"GET",path:`/accounts/${accountId}/pages/projects/spartaneo-site/upload-token`});
 const H={Authorization:`Bearer ${tok.result.jwt}`,"Content-Type":"application/json"};
 const api=async(p,body)=>{const r=await fetch("https://api.cloudflare.com/client/v4"+p,{method:"POST",headers:H,body:JSON.stringify(body)});
   const j=await r.json(); if(!j.success) throw new Error(p+" "+r.status+" "+JSON.stringify(j.errors)); return j;};
 const hashes=Object.values(ITEMS).map(v=>v[0]);
 const missing=new Set((await api("/pages/assets/check-missing",{hashes})).result);
 if(!missing.size) return {uploaded:0,skipped:Object.keys(ITEMS).length};
 const resp=await fetch(URL_); if(!resp.ok) throw new Error("chunk fetch "+resp.status);
 const buf=new Uint8Array(await new Response(resp.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
 const dec=new TextDecoder(); const b64=u=>{let s="";for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
 let off=0,uploaded=0,group=[],groupBytes=0; const errors=[];
 const flush=async()=>{if(!group.length)return;await api("/pages/assets/upload",group);uploaded+=group.length;group=[];groupBytes=0;};
 while(off+512<=buf.length){
   const name=dec.decode(buf.subarray(off,off+100)).replace(/\0.*$/s,"");
   if(!name) break;
   const prefix=dec.decode(buf.subarray(off+345,off+500)).replace(/\0.*$/s,"");
   const full="/"+(prefix?prefix+"/"+name:name);
   const size=parseInt(dec.decode(buf.subarray(off+124,off+136)).replace(/\0| /g,"")||"0",8);
   const type=String.fromCharCode(buf[off+156]);
   const data=buf.subarray(off+512,off+512+size);
   off+=512+Math.ceil(size/512)*512;
   if(type!=="0"&&type!=="\0") continue;
   const it=ITEMS[full]; if(!it){errors.push("unknown "+full);continue;}
   if(!missing.has(it[0])) continue;
   if(size!==it[2]) errors.push("size "+full+" "+size+"!="+it[2]);
   group.push({key:it[0],value:b64(data),base64:true,metadata:{contentType:it[1]}});
   groupBytes+=size;
   if(groupBytes>16_000_000) await flush();
 }
 await flush();
 await api("/pages/assets/upsert-hashes",{hashes});
 return {uploaded,missing:missing.size,errors};
}
'''
start=int(sys.argv[1]); end=int(sys.argv[2])
for i in range(start,end):
    code=JS.replace("__URL__",urls[f'chunk-{i:02d}.tar.gz']).replace("__ITEMS__",json.dumps(meta[i]['items']))
    args=json.dumps({"account_id":"378debddbf9eae372d44aa409f0a6987","code":code})
    r=subprocess.run(["/opt/hatch/bin/cloudflare","execute","--arguments-json",args],capture_output=True,text=True,timeout=900)
    print(i,r.stdout[-800:].replace('\\n',' '),r.stderr[-300:],flush=True)
    if r.returncode!=0: sys.exit(1)
