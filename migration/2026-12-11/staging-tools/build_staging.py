import pathlib, re, shutil, json, hashlib, mimetypes, urllib.parse
from blake3 import blake3
ROOT=pathlib.Path.home()/"workspace/spartaneo-recovery-2026-12-11"
LS=ROOT/"backup/live-site"; ST=ROOT/"staging"
if ST.exists(): shutil.rmtree(ST)
ST.mkdir()
# rename map rel->staging rel (None=skip)
def staging_rel(rel):
    if rel.startswith("_external/"): return None
    if rel=="api/trippy/products/index__q-f53d90b8.html": return None
    if rel=="api/trippy/config/index.html": return None
    if rel=="api/arcade/lobby/index.html": return "api/arcade/lobby.json"
    m=re.match(r"(api/books/[^/]+/asset/social)/index\.html$",rel)
    if m: return m.group(1)+".jpg"
    m=re.match(r"(api/code-projects/[^/]+/live)/index\.html$",rel)
    if m: return m.group(1)+".html"
    rel=re.sub(r"__q-[0-9a-f]+(?=\.)","",rel)
    return rel
def source_url(rel, srel):
    # live URL to fetch exact bytes from (deploy-time), or None = embed local
    if srel in ("api/trippy/products.json","api/trippy/config.json","api/izzy-products.json","api/arcade/lobby.json"): return None
    if srel.startswith("api/books/") and srel.endswith("/social.jpg"):
        return "https://spartaneo.com/"+srel[:-4]
    if srel.startswith("api/code-projects/") and srel.endswith("/live.html"):
        return "https://spartaneo.com/"+srel[:-5]
    return "https://spartaneo.com/"+urllib.parse.quote(srel)
manifest={}; sources={}; seen={}
for p in sorted(LS.rglob("*")):
    if not p.is_file(): continue
    rel=str(p.relative_to(LS)); srel=staging_rel(rel)
    if srel is None: continue
    data=p.read_bytes(); sha=hashlib.sha256(data).hexdigest()
    if srel in seen:
        assert seen[srel]==sha, (srel,rel)
        continue
    seen[srel]=sha
    dest=ST/srel; dest.parent.mkdir(parents=True,exist_ok=True); dest.write_bytes(data)
    ext=pathlib.Path(srel).suffix[1:]
    import base64
    h=blake3(base64.b64encode(data)+ext.encode()).hexdigest()[:32]
    manifest["/"+srel]=h
    sources["/"+srel]={"hash":h,"bytes":len(data),"sha256":sha,"source_url":source_url(rel,srel),
        "content_type":mimetypes.guess_type(srel)[0] or "application/octet-stream","backup_path":rel}
# fix content types
fixes={".glb":"model/gltf-binary",".webp":"image/webp",".webmanifest":"application/manifest+json",".mjs":"text/javascript",".mp3":"audio/mpeg",".pdf":"application/pdf",".json":"application/json"}
for k,v in sources.items():
    for ext,ct in fixes.items():
        if k.endswith(ext): v["content_type"]=ct
    if k.endswith(".html"): v["content_type"]="text/html; charset=utf-8"
    if k.endswith(".js"): v["content_type"]="text/javascript; charset=utf-8"
    if k.endswith(".css"): v["content_type"]="text/css; charset=utf-8"
(ROOT/"staging-tools/manifest.json").write_text(json.dumps(manifest,indent=1,sort_keys=True))
(ROOT/"staging-tools/sources.json").write_text(json.dumps(sources,indent=1,sort_keys=True))
print(len(manifest),"files",sum(v["bytes"] for v in sources.values()))
print("over25MiB",[k for k,v in sources.items() if v["bytes"]>25*1024*1024])
print("largest",sorted(sources.items(),key=lambda x:-x[1]["bytes"])[:5])
