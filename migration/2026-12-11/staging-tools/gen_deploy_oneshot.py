import json, base64, pathlib, gzip
ROOT=pathlib.Path.home()/"workspace/spartaneo-recovery-2026-12-11"
meta=json.load(open(ROOT/'staging-tools/chunks.json'))
urls={}
for line in open(ROOT/'staging-tools/chunk-urls.jsonl'):
    d=json.loads(line)
    if 'url' in d: urls[pathlib.Path(d['path']).name]=d['url']
chunks=[{"url":urls[f'chunk-{i:02d}.tar.gz'],"items":meta[i]['items']} for i in range(len(meta))]
src=json.load(open(ROOT/'staging-tools/sources.json'))
embedded=[]
for p,v in sorted(src.items()):
    if v['source_url'] is None and p!='/api/izzy-products.json':
        data=(ROOT/'staging'/p.lstrip('/')).read_bytes()
        embedded.append({"hash":v['hash'],"ct":v['content_type'],"b64":base64.b64encode(data).decode()})
manifest=json.load(open(ROOT/'staging-tools/manifest.json'))
payload=json.dumps({"chunks":chunks,"embedded":embedded,"manifest":manifest},separators=(',',':')).encode()
blob=base64.b64encode(gzip.compress(payload,9)).decode()
JS=open(ROOT/'staging-tools/deploy-oneshot.js').read().replace("__BLOB__",blob)
args={"account_id":"378debddbf9eae372d44aa409f0a6987","code":JS}
open(ROOT/'staging-tools/deploy-args.json','w').write(json.dumps(args))
print("code bytes",len(JS))
