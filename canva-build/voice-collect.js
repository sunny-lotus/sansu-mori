// ページの 中で うごかす：がい数・面積・分数で 出る 文を あつめる
(() => {
  const out = {}, box = document.createElement("div"); box.hidden = true; document.body.appendChild(box);
  const add = (a, lines) => { out[a] = out[a] || {}; for (const l of lines) if (!/ダミー/.test(l[1])) out[a][kKey(l)] = l; };
  const grab = (a, html, sel) => { box.innerHTML = html; add(a, kLines(sel, box)); };
  const talk = (a, lines) => grab(a, talkHTML(kTalk(lines)), ".bub");
  const dailyIntro = [["hana", "happy", "きょうの 1問だよ！ 前に といた 問題を、いっしょに ためそう。"], ["niji", "normal", "道具も ヒントも つかって いいよ。ゆっくり 考えよう。"]];
  const cand = (a, c, q) => {
    const S = [];
    const L = (lasts) => { for (const m of [1, 2, 3]) for (const l of lasts) S.push({ miss: m, last: l }); };
    S.push({ miss: 0 }, { solved: true });
    if (a === "gaisu") {
      if (c === 0) { const Ln = String(q.n).length; L([null, ...Array.from({ length: Ln }, (_, i) => i)]); for (let i = 0; i < Ln; i++) S.push({ miss: 0, X: { lookSay: true, look: i } }); }
      if (c === 1) { const u = q.u, r = rnd(q.n, "half", u); L([null, Math.floor(q.n / (u / 10)) * (u / 10), rnd(q.n, "half", u / 10), r - u, r + u, r + 1, r + 2 * u]); }
      if (c === 2) for (const m of [1, 2, 3]) for (const ng of [undefined, ["half"], ["up"], ["down"]]) S.push({ miss: m, X: { ng } });
      if (c === 3) for (const m of [0, 1, 2, 3]) for (const hit of [true, false]) S.push({ miss: m, X: { lastMsg: "ダミー。", hit } });
      if (c === 4) { const u = q.u || 10000, [Lo, Hi] = range(q.m, q.T, u), o = ["up", "down", "half"].filter((m) => m !== q.m).map((m) => range(m, q.T, u));
        L([null, [Hi, Lo], ...o, [Lo - 1, Hi], [Lo, Hi + 1], [Lo + 1, Hi], [Lo, Hi - 1], [Lo - 1, Hi + 1], [Lo + 1, Hi - 1], [q.T - u, Hi], [Lo, q.T + u], [q.T - u, q.T + u]]); }
    }
    if (a === "menseki") {
      if (c === 0) { const N = mCells(q).size; L([null, N - 1, N + 1]); }
      if (c === 1) L([null, q.h + q.w, 2 * (q.h + q.w), q.h * q.w + 1]);
      if (c === 2) { const ans = q.A / q.h; L([null, ans - 1, ans + 1]); }
      if (c >= 3) { const { W, H, cw, ch } = q, ans = W * H - cw * ch; L([null, W * H, (W - cw) * H, cw * (H - ch), (W - cw) * ch, W * (H - ch), W + H, 2 * (W + H), ans + 1]); }
    }
    if (a === "bunsu") for (const m of [1, 2, 3]) for (const why of [undefined, "den", "num", "form", "carry", "val", "den2", "swap"]) S.push({ miss: m, X: { why } });
    return S;
  };
  for (const a of ["gaisu", "menseki", "bunsu"]) {
    area = a; const AR = AREAS[a];
    talk(a, dailyIntro);
    AR.intro.forEach((ls) => talk(a, ls));
    AR.camps.forEach((camp, c) => {
      ci = c;
      camp.qs.forEach((q, i) => {
        qi = i;
        for (const st of cand(a, c, q)) {
          dailySession = null; newQ(); miss = st.miss || 0; solved = !!st.solved; last = st.last === undefined ? null : st.last; X = Object.assign({}, st.X || {});
          const body = AR.fns[c](q);
          talk(a, body.say);
          grab(a, `<section class="qcard">${body.card}</section>`, kQSel());
        }
      });
    });
  }
  // こたえた 数が 入る 文の うち、きまった 文
  add("gaisu", [["h", "1つ 見つけた！"], ["h", "ほかの 数も ためしてみて。"], ["n", "下が ぜんぶ 0だと、上がらないんだ。"], ["h", "下が ぜんぶ 0だと、上がらないんだ。"]]);
  box.remove(); area = "gaisu"; newQ();
  return JSON.stringify(Object.fromEntries(Object.entries(out).map(([a, m]) => [a, Object.values(m)])));
})()
