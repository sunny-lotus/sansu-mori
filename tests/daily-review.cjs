const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('../../manabiquest-work/node_modules/jsdom');
const root = path.resolve(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script src="https:\/\/sunny-lotus.github.io\/sansu-mori\/(common\/[^" ]+)"><\/script>/g, (_, file) => {
  const source = fs.readFileSync(path.join(root, file), 'utf8').replaceAll('document.currentScript.src', JSON.stringify('https://sunny-lotus.github.io/sansu-mori/' + file));
  return '<script>' + source + '</script>';
});
const errors = [], vc = new VirtualConsole();
vc.on('jsdomError', error => errors.push(error.message));
const dom = new JSDOM(html, { url: 'https://school.example/', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
const w = dom.window, d = w.document;
w.scrollTo = () => {};
w.matchMedia = () => ({ matches: true, addEventListener() {} });
w.eval([...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n') + '\nwindow.runTest=code=>eval(code);');
const run = w.runTest;
const json = code => JSON.parse(run('JSON.stringify(' + code + ')'));

try {
  assert.equal(d.querySelector('.daily-entry'), null, 'Daily review is hidden before first clear');
  run('startDaily()');
  assert.equal(run('view'), 'forest');
  // An old save and an old QR have neither fraction fields nor daily date.
  const old = { cleared: [true, false, false, false, false], mats: { donguri: 5, maki: 4, tane: 3 }, lv: { tent: 3 }, pos: { tent: [40, 70] } };
  w.localStorage.setItem('sansu-mori-v1', JSON.stringify(old));
  run('prog=fixProg(load()); render()');
  assert.equal(run('prog.daily'), '');
  assert.equal(run('prog.mats.konomi'), 0);
  const oldQR = Buffer.from(JSON.stringify({ c: '10000', m: [5, 4, 3], l: old.lv, p: old.pos })).toString('base64url');
  assert.equal(json(`unpackSave(${JSON.stringify(oldQR)})`).daily, '');
  assert.equal(json(`unpackSave(${JSON.stringify(oldQR)})`).lv.tent, 3);
  assert.equal(run('validDailyDate("2026-02-30")'), false);
  assert.equal(run('validDailyDate("2028-02-29")'), true);
  assert(d.querySelector('.daily-entry'));
  const added = ['treehouse', 'swing', 'nut-garland', 'h-nut-basket', 't-nut-lantern'];
  run('prog.mats={donguri:999,maki:999,tane:999,ishi:999,konomi:999};save();go("site")');
  for (const key of added) {
    const before = run('prog.mats.konomi');
    const cost = run(`nextCost(itemOf('${key}')).konomi`);
    run(`build('${key}')`);
    assert.equal(run(`lvOf('${key}')`), 1);
    assert.equal(run('prog.mats.konomi'), before - cost);
  }
  run('build("treehouse")');
  assert.equal(run('lvOf("treehouse")'), 2);
  const afterBuild = run('prog.mats.konomi');
  run('build("treehouse")');
  assert.equal(run('prog.mats.konomi'), afterBuild, 'Finished item cannot spend materials again');
  run('prog.pos.treehouse=[35,75];prog.rare.kinnomi=3;save();colorMenu("treehouse");setCol("treehouse","w");setCol("treehouse","w",true)');
  assert.equal(run('prog.col.treehouse.c'), 'w');
  assert.equal(run('prog.rare.kinnomi'), 2);
  // Render every cleared question and all hint levels through the existing frame.
  let questions = 0;
  for (const area of ['gaisu', 'menseki', 'bunsu', 'kawari']) {
    for (let camp = 0; camp < 5; camp++) {
      run(`closeModal();prog=blank();clr('${area}')[${camp}]=true;save();`);
      const choices = json('dailyChoices()');
      assert(choices.length && choices.every(c => c.area === area && c.camp === camp));
      for (const selected of choices) {
        run(`dailySession=${JSON.stringify(selected)};area=dailySession.area;ci=dailySession.camp;qi=dailySession.question;view='camp';newQ();intro=-1;`);
        for (let level = 0; level <= 3; level++) {
          run(`miss=${level};render()`);
          assert(d.querySelector('.qcard .tool, .qcard svg'), `Interactive tool retained in ${area}/${camp}/${selected.question}/${level}`);
          assert(d.querySelector('.step').textContent.includes('1／1'));
          assert(d.querySelector('.step .cur'));
        }
        questions++;
      }
      // Go through a real answer checker, retaining its selected question index.
      run('newQ();intro=-1;render()');
      if (area === 'gaisu' && camp === 0) {
        run('const q=CAMPS[ci].qs[qi];c1Tap(String(q.n).length-1-q.p)');
        assert(run('solved'));
      } else if (area === 'menseki') {
        d.getElementById('a1').value = run('mAnswer(ci,A().camps[ci].qs[qi])');
        run('mCheck()');
        assert(run('solved'));
      } else if (area === 'kawari') {
        const choice = run('!!A().camps[ci].qs[qi].c');
        if (run("A().camps[ci].qs[qi].t === 'fill'")) run("X.fill={1:'2',2:'3',3:'4',4:'5'};kFill();");
        else if (!choice) d.getElementById('a1').value = run('kAnswer(A().camps[ci].qs[qi])');
        if (!run('solved')) run(choice ? 'kCheck(kAnswer(A().camps[ci].qs[qi]))' : 'kCheck()');
        assert(run('solved'));
      } else if (area === 'bunsu') {
        const q = json('A().camps[ci].qs[qi]');
        let n, denominator = q.d;
        if (camp === 0) n = q.k;
        if (camp === 1) n = q.w * q.d + q.n;
        if (camp === 2) { n = q.a * q.c / q.b; denominator = q.c; }
        if (camp >= 3) n = (q.x[0] * q.d + q.x[1]) + (camp === 3 ? 1 : -1) * (q.y[0] * q.d + q.y[1]);
        const whole = d.getElementById('fw');
        if (whole) { whole.value = Math.floor(n / denominator); n %= denominator; }
        d.getElementById('fn').value = n;
        const den = d.getElementById('fd');
        if (den) den.value = denominator;
        run('fCheck()');
        assert(run('solved'), `Fraction checker camp ${camp}`);
      } else {
        run('solved=true');
      }
      const before = json('prog');
      run('nextQ()');
      const after = json('prog');
      const mat = run('A().camps[ci].mat');
      const rare = run(`RARES.find(r=>r.area==='${area}').key`);
      assert.equal(after.mats[mat], before.mats[mat] + 1);
      assert.equal(after.rare[rare], before.rare[rare] + 1);
      assert.equal(after.daily, run('localDay()'));
      assert.deepEqual(after.cleared, before.cleared);
      assert.deepEqual(after.area, before.area);
      for (let i = 0; i < 15; i++) run('nextQ()');
      assert.deepEqual(json('prog'), after, 'Enter-repeat gives no extra rewards');
      run('closeModal();go("forest")');
      assert(d.querySelector('.daily-entry').disabled);
      assert(d.querySelector('.daily-entry').textContent.includes('また あした'));
      run('startDaily()');
      assert.equal(run('dailySession'), null);
      const roundTrip = json('unpackSave(packSave())');
      assert.equal(roundTrip.daily, after.daily);
      // QR carried to another device blocks the same day's review.
      run('prog=fixProg(unpackSave(packSave()));save();startDaily()');
      assert.equal(run('dailySession'), null);
      run('prog.daily="2026-01-01";save();render()');
      assert(!d.querySelector('.daily-entry').disabled);
      run('startDaily();solved=true;go("forest");nextQ()');
      assert.equal(run('dailySession'), null, 'Leaving a review clears its session');
      assert.equal(run('solved'), false);
    }
  }
  // A second tab finished this same day while the current review was open.
  run('prog=blank();prog.cleared[0]=true;save();startDaily();solved=true');
  const stored = json('prog');
  stored.daily = run('localDay()'); stored.mats.donguri = 10; stored.rare.kira = 2;
  w.localStorage.setItem('sansu-mori-v1', JSON.stringify(stored));
  run('nextQ()');
  assert.equal(run('prog.mats.donguri'), 10);
  assert.equal(run('prog.rare.kira'), 2);
  const RealDate = w.Date;
  const tomorrow = new RealDate(); tomorrow.setDate(tomorrow.getDate() + 1);
  w.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [tomorrow.getTime()])); }
  };
  run('closeModal();go("forest")');
  assert(!d.querySelector('.daily-entry').disabled, 'Review opens again on the next local calendar day');
  run('startDaily()');
  assert(run('dailySession !== null'));
  w.Date = RealDate;
  // Regular camps still advance normally and cannot grant a question twice.
  run('closeModal();prog=blank();save();area="gaisu";startCamp(0);solved=true;nextQ()');
  assert.equal(run('qi'), 1);
  assert.equal(run('prog.mats.donguri'), 1);
  run('nextQ()');
  assert.equal(run('prog.mats.donguri'), 1);
  assert.equal(run('prog.daily'), '');
  assert.deepEqual(errors, []);
  console.log(`PASS ${questions} daily questions at 4 hint levels; furniture costs/colours; legacy saves/QR; daily limits, tab race and normal rewards.`);
} finally { w.close(); }
