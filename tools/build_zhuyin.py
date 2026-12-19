#!/usr/bin/env python3
"""產生注音：掃描 js/ 裡所有含中文的字串，產生 js/zhuyin.js。

用法（改完 js/content.js 或介面文字之後執行一次）：
    pip install pypinyin opencc-python-reimplemented
    python3 tools/build_zhuyin.py

ZY_S：整句 → 每個中文字的注音（用空白分開），有整句的上下文，破音字比較準。
ZY_C：單一個字 → 最常用的注音（給程式裡組出來的句子用）。
臺灣的讀音和 pypinyin 不同的地方，寫在 OVERRIDE。
"""
import json, os, re, sys
from collections import Counter, defaultdict
from pypinyin import pinyin, Style
import opencc

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = ['js/content.js', 'js/ui.js', 'js/pilot.js', 'js/pwa.js']
HAN = re.compile(r'[\u3400-\u9fff]')
cc = opencc.OpenCC('t2s')

# 詞 → 注音（臺灣讀音／破音字修正），由長到短比對
OVERRIDE = {
    '繞著': 'ㄖㄠˋ ˙ㄓㄜ', '戴著': 'ㄉㄞˋ ˙ㄓㄜ', '陪著': 'ㄆㄟˊ ˙ㄓㄜ', '對著': 'ㄉㄨㄟˋ ˙ㄓㄜ', '著名': 'ㄓㄨˋ ㄇㄧㄥˊ',
    '轉著': 'ㄓㄨㄢˋ ˙ㄓㄜ', '牽著': 'ㄑㄧㄢ ˙ㄓㄜ', '跟著': 'ㄍㄣ ˙ㄓㄜ', '看著': 'ㄎㄢˋ ˙ㄓㄜ',
    '多長': 'ㄉㄨㄛ ㄔㄤˊ', '很長': 'ㄏㄣˇ ㄔㄤˊ', '越長': 'ㄩㄝˋ ㄔㄤˊ', '長度': 'ㄔㄤˊ ㄉㄨˋ', '長庚': 'ㄔㄤˊ ㄍㄥ', '還長': 'ㄏㄞˊ ㄔㄤˊ',
    '長得': 'ㄓㄤˇ ˙ㄉㄜ',
    '認識': 'ㄖㄣˋ ㄕˋ', '知識': 'ㄓ ㄕˋ', '研究': 'ㄧㄢˊ ㄐㄧㄡˋ', '星期': 'ㄒㄧㄥ ㄑㄧˊ', '危險': 'ㄨㄟˊ ㄒㄧㄢˇ',
    '一會': 'ㄧ ㄏㄨㄟˋ', '行星': 'ㄒㄧㄥˊ ㄒㄧㄥ', '轉成': 'ㄓㄨㄢˇ ㄔㄥˊ', '差不多': 'ㄔㄚ ㄅㄨˋ ㄉㄨㄛ', '空氣': 'ㄎㄨㄥ ㄑㄧˋ', '幾乎': 'ㄐㄧ ㄏㄨ',
    '倒著': 'ㄉㄠˋ ˙ㄓㄜ', '躺著': 'ㄊㄤˇ ˙ㄓㄜ', '斜斜地': 'ㄒㄧㄝˊ ㄒㄧㄝˊ ˙ㄉㄜ',
    '地上': 'ㄉㄧˋ ㄕㄤˋ', '目的地': 'ㄇㄨˋ ㄉㄧˋ ㄉㄧˋ', '慢慢地': 'ㄇㄢˋ ㄇㄢˋ ˙ㄉㄜ',
    '好幾': 'ㄏㄠˇ ㄐㄧˇ', '幾千': 'ㄐㄧˇ ㄑㄧㄢ', '幾十': 'ㄐㄧˇ ㄕˊ', '幾百': 'ㄐㄧˇ ㄅㄞˇ', '幾歲': 'ㄐㄧˇ ㄙㄨㄟˋ',
    '更靠近': 'ㄍㄥˋ ㄎㄠˋ ㄐㄧㄣˋ', '更新': 'ㄍㄥ ㄒㄧㄣ', '擋住': 'ㄉㄤˇ ㄓㄨˋ', '一頂': 'ㄧ ㄉㄧㄥˇ',
    '答對': 'ㄉㄚˊ ㄉㄨㄟˋ', '回答': 'ㄏㄨㄟˊ ㄉㄚˊ', '好認': 'ㄏㄠˇ ㄖㄣˋ',
    '還有': 'ㄏㄞˊ ㄧㄡˇ', '還不': 'ㄏㄞˊ ㄅㄨˋ', '還要': 'ㄏㄞˊ ㄧㄠˋ', '還在': 'ㄏㄞˊ ㄗㄞˋ', '還是': 'ㄏㄞˊ ㄕˋ', '還小': 'ㄏㄞˊ ㄒㄧㄠˇ',
    '還大': 'ㄏㄞˊ ㄉㄚˋ', '還熱': 'ㄏㄞˊ ㄖㄜˋ', '還久': 'ㄏㄞˊ ㄐㄧㄡˇ', '還快': 'ㄏㄞˊ ㄎㄨㄞˋ', '還沒': 'ㄏㄞˊ ㄇㄟˊ', '還可以': 'ㄏㄞˊ ㄎㄜˇ ㄧˇ',
    '重量': 'ㄓㄨㄥˋ ㄌㄧㄤˋ', '重新': 'ㄔㄨㄥˊ ㄒㄧㄣ', '好重': 'ㄏㄠˇ ㄓㄨㄥˋ', '多重': 'ㄉㄨㄛ ㄓㄨㄥˋ', '很重': 'ㄏㄣˇ ㄓㄨㄥˋ', '非常重': 'ㄈㄟ ㄔㄤˊ ㄓㄨㄥˋ',
    '彈珠': 'ㄉㄢˋ ㄓㄨ', '分類': 'ㄈㄣ ㄌㄟˋ', '一分': 'ㄧ ㄈㄣ',
    '乾掉': 'ㄍㄢ ㄉㄧㄠˋ', '地殼': 'ㄉㄧˋ ㄎㄜˊ', '都會被': 'ㄉㄡ ㄏㄨㄟˋ ㄅㄟˋ', '鋪過': 'ㄆㄨ ㄍㄨㄛˋ', '鋪平': 'ㄆㄨ ㄆㄧㄥˊ', '照片': 'ㄓㄠˋ ㄆㄧㄢˋ',
    '參宿四': 'ㄕㄣ ㄒㄧㄡˋ ㄙˋ', '視差': 'ㄕˋ ㄔㄚ', '量出': 'ㄌㄧㄤˊ ㄔㄨ', '量到': 'ㄌㄧㄤˊ ㄉㄠˋ', '量它': 'ㄌㄧㄤˊ ㄊㄚ',
    '少': None,
}
# 一、不 標本調（教育部國語辭典）；轉：繞圈、自轉、公轉都念 ㄓㄨㄢˋ
CHAR = {'一': 'ㄧ', '不': 'ㄅㄨˋ', '轉': 'ㄓㄨㄢˋ', '識': 'ㄕˋ', '期': 'ㄑㄧˊ', '微': 'ㄨㄟˊ', '危': 'ㄨㄟˊ', '究': 'ㄐㄧㄡˋ', '著': '˙ㄓㄜ', '垃': 'ㄌㄜˋ', '圾': 'ㄙㄜˋ'}


def fix_tone(z):
    if z.endswith('˙'):
        return '˙' + z[:-1]
    return z


def read_run(run):
    s = cc.convert(run)
    if len(s) != len(run):
        s = ''.join(cc.convert(c) for c in run)
    out = [fix_tone(x[0]) for x in pinyin(s, style=Style.BOPOMOFO, errors=lambda t: ['-'] * len(t))]
    return out if len(out) == len(run) else ['-'] * len(run)


def reading(text):
    chars = list(text)
    res = [None] * len(chars)
    i = 0
    while i < len(chars):
        if HAN.match(chars[i]):
            j = i
            while j < len(chars) and HAN.match(chars[j]):
                j += 1
            run = ''.join(chars[i:j])
            r = read_run(run)
            for k, ch in enumerate(run):
                if ch in CHAR:
                    r[k] = CHAR[ch]
                # 「得」：跑得快、看得到 → ˙ㄉㄜ；得到、獲得 → ㄉㄜˊ
                if ch == '得':
                    prev = run[k - 1] if k else ''
                    r[k] = 'ㄉㄜˊ' if (not prev or prev in '現獲取值') else '˙ㄉㄜ'
            # 詞的修正
            for w in sorted((w for w in OVERRIDE if OVERRIDE[w]), key=len, reverse=True):
                start = 0
                while True:
                    p = run.find(w, start)
                    if p < 0:
                        break
                    for k, z in enumerate(OVERRIDE[w].split(' ')):
                        r[p + k] = z
                    start = p + 1
            res[i:j] = r
            i = j
        else:
            i += 1
    return [z for z, ch in zip(res, chars) if HAN.match(ch)]


def strings(src):
    """取出 JS 檔案裡的字串常值（樣板字串會切開 ${...}）。"""
    out = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if src.startswith('//', i):
            i = src.find('\n', i)
            i = n if i < 0 else i
            continue
        if src.startswith('/*', i):
            i = src.find('*/', i + 2) + 2
            continue
        if c in '\'"`':
            q = c
            i += 1
            buf = ''
            while i < n and src[i] != q:
                if src[i] == '\\':
                    buf += src[i:i + 2].replace('\\n', '\n')
                    i += 2
                    continue
                if q == '`' and src.startswith('${', i):
                    out.append(buf)
                    buf = ''
                    depth = 0
                    i += 2
                    while i < n:
                        if src[i] == '{':
                            depth += 1
                        elif src[i] == '}':
                            if depth == 0:
                                break
                            depth -= 1
                        elif src[i] in '\'"`':
                            # 跳過裡面的字串，但也收集
                            q2 = src[i]
                            j = i + 1
                            b2 = ''
                            while j < n and src[j] != q2:
                                if src[j] == '\\':
                                    j += 2
                                    continue
                                b2 += src[j]
                                j += 1
                            out.append(b2)
                            i = j
                        i += 1
                    i += 1
                    continue
                buf += src[i]
                i += 1
            out.append(buf)
            i += 1
            continue
        i += 1
    return [s for s in out if HAN.search(s)]


def main():
    allstr = []
    for f in SRC:
        with open(os.path.join(ROOT, f), encoding='utf-8') as fh:
            allstr += strings(fh.read())
    S = {}
    cnt = defaultdict(Counter)
    for s in dict.fromkeys(allstr):
        r = reading(s)
        S[s] = ' '.join(r)
        for ch, z in zip([c for c in s if HAN.match(c)], r):
            cnt[ch][z] += 1
    C = {ch: (CHAR.get(ch) or c.most_common(1)[0][0]) for ch, c in cnt.items()}
    # 也把常用的數字、單位字放進去
    for ch in '零一二三四五六七八九十百千萬億公斤歲年天小時分秒度':
        if ch not in C:
            C[ch] = read_run(ch)[0]
    with open(os.path.join(ROOT, 'js/zhuyin.js'), 'w', encoding='utf-8') as fh:
        fh.write("'use strict';\n/* 由 tools/build_zhuyin.py 自動產生，請不要手動修改 */\n")
        fh.write('const ZY_S=' + json.dumps(S, ensure_ascii=False, separators=(',', ':')) + ';\n')
        fh.write('const ZY_C=' + json.dumps(C, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'{len(S)} 句、{len(C)} 個字')
    if '--check' in sys.argv:
        multi = {ch: c for ch, c in cnt.items() if len(c) > 1}
        for ch, c in sorted(multi.items()):
            print(ch, dict(c))


if __name__ == '__main__':
    main()
