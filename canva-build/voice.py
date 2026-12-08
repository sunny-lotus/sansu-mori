# 花畑の 読み上げの 声を つくる（VOICEVOX を うごかしてから 使う。127.0.0.1:50021）
# python voice.py check 文.json       … エンジンの 読みを 出す（ふりがなと くらべる）
# python voice.py wav 文.json 出力先   … 声（wav）を つくる
# 文.json は [[hana|niji, 文, ふりがなで 読んだ 文], ...]
import json, re, sys, pathlib, urllib.request as U, urllib.parse as P
sys.stdout.reconfigure(encoding='utf-8')
BASE = 'http://127.0.0.1:50021/'
WHO = {'hana': 3, 'niji': 2}  # VOICEVOX:ずんだもん ／ VOICEVOX:四国めたん（2026-12-08 先生が えらんだ）
FIX = []  # [正しくない 読みに なる 字, 声に 出す 字]
fixfile = pathlib.Path(__file__).with_name('voice-fix.json')
if fixfile.exists():
    FIX = json.loads(fixfile.read_text(encoding='utf-8'))

def voice(t):
    for a, b in FIX:
        t = t.replace(a, b)
    for a, b in [('1辺', 'いっぺん'), ('2人', 'ふたり'), ('何cm', '何センチ'), ('cm', 'センチ'), ('□', 'しかく'), ('○', 'まる'), ('＋', 'たす'), ('－', 'ひく'), ('×', 'かける'), ('÷', 'わる'), ('＝', 'ワ、')]:
        t = t.replace(a, b)
    return t.replace(' ', '')

def query(t, who):
    q = json.load(U.urlopen(U.Request(BASE + 'audio_query?' + P.urlencode({'text': voice(t), 'speaker': WHO[who]}), method='POST')))
    q.update(speedScale=.95, outputSamplingRate=24000, outputStereo=False, prePhonemeLength=.05, postPhonemeLength=.1)
    return q

if __name__ == '__main__':
    L = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding='utf-8'))
    if sys.argv[1] == 'check':
        for t, y in dict.fromkeys((t, y) for _, t, y in L):
            print(t, '＞', re.sub(r"[/'_]", '', query(t, 'niji')['kana']))
    else:
        out = pathlib.Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
        for i, (who, t, _) in enumerate(L):
            q = query(t, who)
            (out / f'{i:03}.wav').write_bytes(U.urlopen(U.Request(BASE + f'synthesis?speaker={WHO[who]}', data=json.dumps(q).encode(), headers={'Content-Type': 'application/json'})).read())
        print(len(L))
