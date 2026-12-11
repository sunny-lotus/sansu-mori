# 算数の森の 読み上げの 声を つくる（VOICEVOX を うごかしてから 使う。127.0.0.1:50021）
# python voice.py check 文.json [出力.txt]   … エンジンの 読み（カナ）を 出す。おかしい 読みを さがす
# python voice.py wav 文.json 出力先        … 声（wav）を つくる
# python voice.py js 文.json 場所 出力.js     … 声（mp3）を まとめて ../common/voice-場所.js を つくる（ffmpeg が いる）
# 文.json は [[hana|niji|h|n, 文, (ふりがなで 読んだ 文)], ...]。文は 画面の 文と 同じ（kLines で 分けた 1文）
# 文.json の 作り方（がい数・面積・分数）：画面に 出る 文を ぜんぶ あつめる
#   node cdp.mjs file:///…/sansu-mori/index.html voice-collect.js 出力.json   → {gaisu:[…], menseki:[…], bunsu:[…]}
#   花畑は voice-texts-kawari.json（手で まとめた 一覧）
# 作り直し：python voice.py js voice-texts-gaisu.json gaisu ../common/voice-gaisu.js（menseki・bunsu・kawari も 同じ）
# 読みの 直しは voice-fix.json（上から じゅんに 置きかえる）。声が ない 文は、その 文だけ 端末の 声で 読む
import base64, hashlib, json, os, re, sys, pathlib, subprocess, urllib.request as U, urllib.parse as P
sys.stdout.reconfigure(encoding='utf-8')
BASE = 'http://127.0.0.1:50021/'
WHO = {'hana': 3, 'niji': 2, 'h': 3, 'n': 2}  # VOICEVOX:ずんだもん ／ VOICEVOX:四国めたん（2026-12-08 先生が えらんだ）
FIX = []  # [正しくない 読みに なる 字, 声に 出す 字]
fixfile = pathlib.Path(__file__).with_name('voice-fix.json')
if fixfile.exists():
    FIX = json.loads(fixfile.read_text(encoding='utf-8'))

def voice(t):
    for a, b in FIX:
        t = t.replace(a, b)
    # 1字だけの「数」は「かず」（「分数」「がい数」「回数」など 前に 字が つく ことばは そのまま）
    t = re.sub(r'(?<![一-龥々])(?<!がい)数(?=[」がにをのはだでもかと。、！？ ]|$)', 'かず', t)
    for a, b in [('1辺', 'いっぺん'), ('2人', 'ふたり'), ('cm²', '平方センチメートル'), ('m²', '平方メートル'), ('何cm', '何センチ'), ('cm', 'センチ'),
                 ('□', 'しかく'), ('○', 'まる'), ('＋', 'たす'), ('－', 'ひく'), ('−', 'ひく'), ('×', 'かける'), ('÷', 'わる'), ('＝', 'ワ、'),
                 ('↓', 'やじるし'), ('↑', 'やじるし'), ('▲', 'さんかく'), ('●', 'まる'), ('　', '、')]:
        t = t.replace(a, b)
    t = re.sub(r'(\d)m(?![a-z])', r'\1メートル', t)
    t = re.sub(r'(\d+)こ', r'\1個', t)  # 11こ を「イチイッコ」と 読まないように
    return t.replace(' ', '')

def query(t, who):
    q = json.load(U.urlopen(U.Request(BASE + 'audio_query?' + P.urlencode({'text': voice(t), 'speaker': WHO[who]}), method='POST')))
    q.update(speedScale=.95, outputSamplingRate=24000, outputStereo=False, prePhonemeLength=.05, postPhonemeLength=.1)
    return q

def synth(t, who):
    q = query(t, who)
    return U.urlopen(U.Request(BASE + f'synthesis?speaker={WHO[who]}', data=json.dumps(q).encode(), headers={'Content-Type': 'application/json'})).read()

def key(who, t):
    return who[0] + t.replace(' ', '')

if __name__ == '__main__':
    L = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding='utf-8'))
    if sys.argv[1] == 'check':
        out = []
        for l in L:
            out.append(l[1] + ' ＞ ' + re.sub(r"[/_]", '', query(l[1], 'niji')['kana']))
        txt = '\n'.join(dict.fromkeys(out))
        if len(sys.argv) > 3:
            pathlib.Path(sys.argv[3]).write_text(txt, encoding='utf-8')
        else:
            print(txt)
    elif sys.argv[1] == 'wav':
        out = pathlib.Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
        for i, l in enumerate(L):
            (out / f'{i:03}.wav').write_bytes(synth(l[1], l[0]))
        print(len(L))
    else:  # js
        import imageio_ffmpeg
        ff = imageio_ffmpeg.get_ffmpeg_exe()
        area, dst = sys.argv[3], pathlib.Path(sys.argv[4])
        clips = {}
        for l in L:
            k = key(l[0], l[1])
            if k in clips:
                continue
            # 声の キャッシュ（同じ 声・同じ 読みなら 作り直さない）。VOICE_CACHE に フォルダを 書くと 使う
            cache = os.environ.get('VOICE_CACHE')
            cf = pathlib.Path(cache) / (hashlib.sha1((l[0][0] + voice(l[1])).encode()).hexdigest() + '.wav') if cache else None
            if cf and cf.exists():
                wav = cf.read_bytes()
            else:
                wav = synth(l[1], l[0])
                if cf:
                    cf.parent.mkdir(parents=True, exist_ok=True); cf.write_bytes(wav)
            mp3 = subprocess.run([ff, '-hide_banner', '-loglevel', 'error', '-f', 'wav', '-i', 'pipe:0', '-ac', '1', '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '24k', '-f', 'mp3', 'pipe:1'],
                                 input=wav, stdout=subprocess.PIPE, check=True).stdout
            clips[k] = base64.b64encode(mp3).decode()
        head = f'// 読み上げの 声（VOICEVOX:ずんだもん、VOICEVOX:四国めたん）。場所：{area}。canva-build/voice.py で 作った。h＝はなまらいおん、n＝にじまらいおん\n'
        dst.write_text(head + 'Object.assign(window.K_VOICE = window.K_VOICE || {}, ' + json.dumps(clips, ensure_ascii=False, separators=(',', ':'))
                       + f');\n(window.K_VOICE_DONE = window.K_VOICE_DONE || {{}})["{area}"] = 1;\n', encoding='utf-8', newline='\n')
        print(area, len(clips), f'{dst.stat().st_size / 1e6:.2f} MB')
