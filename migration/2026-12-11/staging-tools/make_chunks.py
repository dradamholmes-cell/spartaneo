import json,pathlib,tarfile,io
ROOT=pathlib.Path.home()/"workspace/spartaneo-recovery-2026-12-11"
sources=json.load(open(ROOT/'staging-tools/sources.json'))
# skip already uploaded embedded (source_url None)
items=[(p,v) for p,v in sorted(sources.items()) if v['source_url'] is not None or p=='/api/izzy-products.json']
chunks=[];cur=[];curb=0
for p,v in items:
    if curb+v['bytes']>20_000_000 and cur: chunks.append(cur);cur=[];curb=0
    cur.append((p,v));curb+=v['bytes']
if cur:chunks.append(cur)
out=ROOT/'staging-tools/chunks';out.mkdir(exist_ok=True)
meta=[]
for i,chunk in enumerate(chunks):
    fn=out/f'chunk-{i:02d}.tar.gz'
    with tarfile.open(fn,'w:gz',format=tarfile.USTAR_FORMAT,compresslevel=6) as tf:
        for p,v in chunk:
            tf.add(ROOT/'staging'/p.lstrip('/'),arcname=p.lstrip('/'))
    meta.append({"file":str(fn),"items":{p:[v['hash'],v['content_type'],v['bytes']] for p,v in chunk}})
    print(i,len(chunk),fn.stat().st_size//1000000,'MB')
json.dump(meta,open(ROOT/'staging-tools/chunks.json','w'))
print('max path',max(len(p) for p,_ in items))
