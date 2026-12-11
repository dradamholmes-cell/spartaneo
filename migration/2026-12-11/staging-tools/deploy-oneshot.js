async () => {
 const bin=atob("__BLOB__");const gz=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)gz[i]=bin.charCodeAt(i);
 const P=JSON.parse(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
 const CHUNKS=P.chunks,EMBEDDED=P.embedded,MANIFEST=P.manifest,EXPECTED=630;
 const tok=await cloudflare.request({method:"GET",path:`/accounts/${accountId}/pages/projects/spartaneo-site/upload-token`});
 const H={Authorization:`Bearer ${tok.result.jwt}`,"Content-Type":"application/json"};
 const api=async(p,body)=>{const r=await fetch("https://api.cloudflare.com/client/v4"+p,{method:"POST",headers:H,body:JSON.stringify(body)});
   const j=await r.json(); if(!j.success) throw new Error(p+" "+r.status+" "+JSON.stringify(j.errors)); return j;};
 const b64=u=>{let s="";for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
 const done=new Set(); let uploaded=0,bytes=0; const errors=[];
 let group=[],groupBytes=0;
 const flush=async()=>{if(!group.length)return;await api("/pages/assets/upload",group);uploaded+=group.length;group=[];groupBytes=0;};
 const push=async(hash,ct,data)=>{if(done.has(hash))return;done.add(hash);
   group.push({key:hash,value:b64(data),base64:true,metadata:{contentType:ct}});
   groupBytes+=data.length;bytes+=data.length;if(groupBytes>16000000)await flush();};
 for(const e of EMBEDDED){const b2=atob(e.b64);const u=new Uint8Array(b2.length);
   for(let i=0;i<b2.length;i++)u[i]=b2.charCodeAt(i);await push(e.hash,e.ct,u);}
 await flush();
 const dec=new TextDecoder();
 for(let ci=0;ci<CHUNKS.length;ci++){
   const c=CHUNKS[ci];
   let resp;
   try{resp=await fetch(c.url);}catch(err){errors.push("chunk "+ci+" fetch threw "+err.message);
     if(ci===0)return{fatal:"chunk0 fetch threw",error:err.message,uploaded};continue;}
   if(!resp.ok){errors.push("chunk "+ci+" fetch "+resp.status);
     if(ci===0)return{fatal:"chunk0 fetch status",status:resp.status,uploaded};continue;}
   const buf=new Uint8Array(await new Response(resp.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
   let off=0;
   while(off+512<=buf.length){
     const name=dec.decode(buf.subarray(off,off+100)).replace(/\0.*$/s,"");
     if(!name)break;
     const prefix=dec.decode(buf.subarray(off+345,off+500)).replace(/\0.*$/s,"");
     const full="/"+(prefix?prefix+"/"+name:name);
     const size=parseInt(dec.decode(buf.subarray(off+124,off+136)).replace(/\0| /g,"")||"0",8);
     const type=String.fromCharCode(buf[off+156]);
     const data=buf.subarray(off+512,off+512+size);
     off+=512+Math.ceil(size/512)*512;
     if(type!=="0"&&type!=="\0")continue;
     const it=c.items[full];
     if(!it){errors.push("unknown "+full);continue;}
     if(size!==it[2])errors.push("size "+full+" "+size+"!="+it[2]);
     await push(it[0],it[1],data);
   }
   await flush();
 }
 await flush();
 if(done.size<EXPECTED)return{uploaded,unique:done.size,expected:EXPECTED,errors,note:"assets incomplete, deployment NOT created"};
 await api("/pages/assets/upsert-hashes",{hashes:Object.values(MANIFEST)});
 const form=new FormData();
 form.append("manifest",JSON.stringify(MANIFEST));
 form.append("branch","migration-staging-2026-12-11");
 form.append("commit_message","Priority Zero migration staging 2026-12-11");
 const dep=await cloudflare.request({method:"POST",path:`/accounts/${accountId}/pages/projects/spartaneo-site/deployments`,body:form});
 const r=dep.result||{};
 return{uploaded,unique:done.size,expected:EXPECTED,bytes,errors,
   deployment:{id:r.id,url:r.url,environment:r.environment,stage:r.latest_stage}};
}
