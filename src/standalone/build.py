"""Builds the version that runs without Claude from the same source as the artifact. Run: python3 standalone/build.py
With a Firebase config in cloud-config.json ({"firebase":{...}}) it also adds sync between devices; that part needs "npm i firebase esbuild" in NODE_DIR."""
import hashlib,json,os,pathlib,re,shutil,subprocess
S=pathlib.Path(__file__).parent;R=S.parent;O=pathlib.Path(os.environ.get('OUT',R/'app'));CFG=pathlib.Path(os.environ.get('CLOUD_CONFIG',S/'cloud-config.json'));cloud=json.loads(CFG.read_text())
if O.exists():shutil.rmtree(O)
O.mkdir()
def once(s,a,b):
    assert s.count(a)==1,(s.count(a),a);return s.replace(a,b)
h=(R/'index.html').read_text()
h=re.sub(r'<meta name="claude:search"[^>]*>\n','',h);h=re.sub(r'<link[^>]*fonts\.googleapis[^>]*>\n','<link rel="stylesheet" href="fonts.css">\n',h);assert 'googleapis' not in h
h=once(h,'<meta name="viewport" content="width=device-width,initial-scale=1">','''<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'self';connect-src 'self' https://api.themoviedb.org https://image.tmdb.org;img-src 'self' data: blob: https://image.tmdb.org;font-src 'self' data:;style-src 'self' 'unsafe-inline';object-src 'none';base-uri 'none';form-action 'none'">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#2c3a3d">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="Wild Card">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">''')
h=once(h,'    <div class="panel" id="quick"></div>','    <div class="panel" id="backhint" hidden></div>\n    <div class="panel" id="quick"></div>')
h=once(h,'<script src="art.js"></script>','<script src="local.js"></script>\n<script src="art.js"></script>')
if cloud:
    to=['https://firestore.googleapis.com','https://identitytoolkit.googleapis.com','https://securetoken.googleapis.com']+([f"http://{cloud['emulator']}:{p}" for p in(9099,8080)] if cloud.get('emulator') else [])
    h=once(h,"connect-src 'self' ","connect-src 'self' "+' '.join(to)+' ')
    h=once(h,'<script src="app.js"></script>','<script src="cloud.js"></script>\n<script src="app.js"></script>')
    N=pathlib.Path(os.environ.get('NODE_DIR',S/'node_modules'));T=O/'_src';T.mkdir();shutil.copy(S/'cloud.src.js',T/'cloud.src.js');(T/'cloud-config.json').write_text(json.dumps(cloud))
    subprocess.run([str(N/'.bin/esbuild'),str(T/'cloud.src.js'),'--bundle','--minify','--format=iife','--target=safari15','--legal-comments=eof','--log-level=warning',f'--outfile={O}/cloud.js'],check=True,env={**os.environ,'NODE_PATH':str(N)});shutil.rmtree(T)
(O/'index.html').write_text(h)
j=(R/'app.js').read_text();assert '"/_blob/' in j;j=j.replace('"/_blob/','"_blob/');assert '/_blob/' not in j.replace('"_blob/','')
(O/'app.js').write_text(j)
(O/'style.css').write_text((R/'style.css').read_text()+(S/'extra.css').read_text())
for f in('art.js','sky.js','lang.js','lang-th.js','store.js','thai-font.css','thai-font-licence.txt','katex.js','katex-licence.txt'):shutil.copy(R/f,O/f)
for f in('local.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','tmdb.svg'):shutil.copy(S/f,O/f)
for f in(S/'fonts').iterdir():shutil.copy(f,O/f.name)
EXT='U+100-107,U+10A-113,U+116-11B,U+11E-123,U+126-127,U+12A-12B,U+12E-130,U+132-133,U+136-137,U+139-13E,U+141-148,U+14A-14D,U+150-151,U+154-15B,U+15E-161,U+164-165,U+16A-17E,U+218-21B'
LAT='U+20-7E,U+A0-A3,U+A5,U+A7-AB,U+AE-B0,U+B4,U+B6-B8,U+BA-BB,U+BF-FF,U+131,U+152-153,U+2C6,U+2DA,U+2DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122,U+2212'
(O/'fonts.css').write_text(''.join(f'@font-face{{font-family:"Jersey {n}";font-weight:400;font-display:block;src:url(jersey-{n}{x}.woff2) format("woff2");unicode-range:{u}}}\n' for n in(10,15) for x,u in(('',LAT),('-ext',EXT))))
files=sorted(p.name for p in O.iterdir() if p.suffix!='.txt')
v=hashlib.sha256(b''.join((O/f).read_bytes() for f in files)).hexdigest()[:10]
(O/'sw.js').write_text((S/'sw.js').read_text().replace('__VERSION__',v).replace('__FILES__',json.dumps(files)))
(O/'.nojekyll').write_text('')  # after the list above, so the app never tries to cache it
print('built','with sync' if cloud else 'this device only',v,len(files),'files',sum(p.stat().st_size for p in O.iterdir())//1024,'KB')
