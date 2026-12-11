# 算数の森 Canva向け版を つくる（index.html から、絵と スクリプトを 1つの HTML に まとめる）
# つかい方： python build.py
# できるもの： ../sansu-mori/算数の森-Canva向け版.html
import base64, io, os, re, pathlib, sys
from PIL import Image

project = pathlib.Path(__file__).resolve().parent.parent
ROOT = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else project if (project / 'index.html').exists() else project / 'sansu-mori'
SRC = ROOT / 'index.html'
OUT = ROOT / (sys.argv[2] if len(sys.argv) > 2 else '算数の森-Canva向け版.html')  # 2つ目に 名前を 書くと、べつの 名前で 作る
BASE = 'https://sunny-lotus.github.io/sansu-mori/'
CANVA_PORTAL = 'https://penguin-90wz32.my.canva.site/dahzri1h10u'  # まなびひろば（Canva版）

cache = {}
def data_uri(rel):
    if rel in cache:
        return cache[rel]
    p = ROOT / rel
    im = Image.open(p)
    big = 1400 if '/painted/room-' in rel or rel.endswith(('bg-mori.jpg', 'bg-harappa.jpg', 'ground-forest.jpg')) else 720
    if max(im.size) > big:
        im.thumbnail((big, big))
    b = io.BytesIO()
    if im.mode in ('RGBA', 'LA', 'P'):
        im.convert('RGBA').save(b, 'WEBP', quality=82, method=6)
    else:
        im.convert('RGB').save(b, 'WEBP', quality=80, method=6)
    cache[rel] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
    return cache[rel]

s = SRC.read_text(encoding='utf-8')

# 1) らいおんの 絵の スクリプトと QR の 部品を 中に 入れる
lions = (ROOT / 'common/lions.js').read_text(encoding='utf-8')
lions = lions.replace('const base = document.currentScript.src.replace(/[^/]*$/, "") + "img/";', 'const base = "common/img/";')
lions = lions.replace('`<img src="${base}${file}.png" alt="" draggable="false">`', '`<img src="${__canvaAsset(base + file + ".png")}" alt="" draggable="false">`')
lions = lions.replace('new Image().src = base + f + ".png";', 'new Image().src = __canvaAsset(base + f + ".png");')
assert '__canvaAsset' in lions
qr = (ROOT / 'common/qrcode.min.js').read_text(encoding='utf-8')
def need(a, b):
    global s
    if a not in s:
        sys.exit('見つからない: ' + a[:80])
    s = s.replace(a, b)

# 2) 名前で よぶ 絵（テント・家具・らいおん）は __canvaAsset で
dyn = {}
for p in sorted((ROOT / 'common/img').rglob('*')):
    rel = p.relative_to(ROOT).as_posix()
    if p.is_file() and (rel.startswith('common/img/camp/') or re.search(r'/(hana-[a-z]+|niji)\.png$', rel)):
        if p.stem in ('ground-frame',):
            continue
        dyn[rel] = data_uri(rel)
assets = 'const __canvaAssets=' + '{' + ','.join(f'"{k}":"{v}"' for k, v in dyn.items()) + '};\nfunction __canvaAsset(p){if(!__canvaAssets[p])throw Error("Missing embedded image: "+p);return __canvaAssets[p];}\n'
need(f'<script src="{BASE}common/lions.js"></script>', '<script>\n' + assets + lions + '\n</script>')
need(f'<script src="{BASE}common/qrcode.min.js"></script>', '<script>\n' + qr + '\n</script>')
need('const paintedCampImg = (name) => `' + BASE + 'common/img/camp/painted/${name}.png`;', 'const paintedCampImg = (name) => __canvaAsset("common/img/camp/painted/" + name + ".png");')
need('`' + BASE + 'common/img/camp/${n}.png`', '__canvaAsset("common/img/camp/" + n + ".png")')

# 3) のこりの 絵の URL は、その場で データに
def lit(m):
    return data_uri(m.group(1))
s = re.sub(re.escape(BASE) + r'(common/img/[A-Za-z0-9/_.-]+\.(?:png|jpg))', lit, s)
left = re.findall(re.escape(BASE) + r'common/img/[^"\'`)\s]*', s)
if left:
    sys.exit('のこった 絵: ' + str(left[:5]))

# 4) 音も中に入れ、学校の端末でGitHubから読み込まずに再生する
audio = {}
for p in (ROOT / 'common/audio').glob('*'):
    if p.suffix not in ('.mp3', '.wav') or 'preview' in p.name or p.stem.endswith('-v1') and p.stem == 'forest-komorebi-v1':
        continue
    mime = 'audio/mpeg' if p.suffix == '.mp3' else 'audio/wav'
    audio[p.stem] = 'data:' + mime + ';base64,' + base64.b64encode(p.read_bytes()).decode()
for name in ('marimba-c2', 'marimba-c4', 'marimba-g4', 'glock-c5', 'glock-c6', 'toy-whistle'):
    p = ROOT.parent / 'manabi-portal' / 'common/audio' / (name + '.wav')
    if not p.exists():
        p = ROOT.parent / 'manabi-portal-publish' / 'common/audio' / (name + '.wav')
    audio[name] = 'data:audio/wav;base64,' + base64.b64encode(p.read_bytes()).decode()
audio_script = 'const __canvaAudio=' + __import__('json').dumps(audio, separators=(',', ':')) + ';\n'
need('const paintedCampImg = ', audio_script + 'const paintedCampImg = ')
need("fetch('common/audio/forest-komorebi-v2.mp3')", 'fetch(__canvaAudio["forest-komorebi-v2"])')
need("fetch(item.effect ? 'common/audio/' + item.id + '.wav' : 'https://sunny-lotus.github.io/manabi-portal/common/audio/' + item.id + '.wav')", 'fetch(__canvaAudio[item.id])')

# QRの読取部品も同梱する
jsqr_license = (ROOT / 'common/jsQR-LICENSE.txt').read_text(encoding='utf-8').replace('*/', '* /')
jsqr = '/* jsQR, Copyright Cosmo Wolfe.\n' + jsqr_license + '\n*/\n' + (ROOT / 'common/jsQR.js').read_text(encoding='utf-8')
s = s.replace('<head>', '<head>\n<script>' + jsqr.replace('</script', '<\\/script') + '</script>')
s = re.sub(r'function loadJsQR\(\) \{[\s\S]*?\n\}', 'function loadJsQR() { return Promise.resolve(window.jsQR); }', s, count=1)
s = re.sub(r'<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*', '', s)
# 読み上げの 声：Canva版は 先に 作った 声を 入れない（2026-12-10 先生「声はそもそもなしで」。ぜんぶ 入れると 18.7MB）。
# 「きく」ボタンは 端末の 声で 読む。VOICE_AREAS=kawari,gaisu などと 書くと、その 場所の 声だけ 入れる
want = [a for a in os.environ.get('VOICE_AREAS', '').split(',') if a]
voices = 'window.K_VOICE = window.K_VOICE || {}; window.K_VOICE_DONE = {gaisu: 1, menseki: 1, bunsu: 1, kawari: 1};\n'
voices += ''.join(p.read_text(encoding='utf-8') for p in sorted((ROOT / 'common').glob('voice-*.js')) if p.stem[6:] in want)
need('function loadVoice(a) {', voices.replace('</script', '<\\/script') + 'function loadVoice(a) {')
# 5) まなびひろばへ もどる ボタンは Canva版へ
need("location.href='https://sunny-lotus.github.io/manabi-portal/'", "location.href='" + CANVA_PORTAL + "'")

OUT.write_text(s, encoding='utf-8', newline='\n')
if OUT.stat().st_size >= 10_000_000:
    sys.exit('10MBを超えました')
print('できた', OUT.name, f'{OUT.stat().st_size/1e6:.2f} MB', '絵', len(cache))
