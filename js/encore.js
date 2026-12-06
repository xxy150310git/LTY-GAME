/* ==========================================================
   ⑤ 安可场 —— 一条命连打三段
   ------------------------------------------------------------
   段一 识曲 ×3 · 段二 接句 ×3 · 段三 复原 ×1
   血量 3 颗心，答错扣心，心尽即止。
   题型工厂复用 quiz.js，排序部分自带轻量实现。
   ========================================================== */

(function(){
  const S = window.JYW;
  const $ = s => document.querySelector(s);

  const LIVES = 3;
  const SEGS = [
    { key: 'guess',  n: 3, name: '第一段 · 识曲' },
    { key: 'lyric',  n: 3, name: '第二段 · 接句' },
    { key: 'order',  n: 1, name: '第三段 · 复原' }
  ];

  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  let g = null;          // 全局状态
  let raf = 0;
  let deadline = 0;
  let span = 1;
  let lockTimer = 0;

  /* ---------- 计时 ---------- */

  function clearTimer(){
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(lockTimer);
  }

  function startTimer(sec, onOut){
    clearTimer();
    const bar = $('#encoreTimer');
    deadline = performance.now() + sec * 1000;
    span = sec * 1000;
    bar.style.width = '100%';
    bar.classList.remove('warn');

    function loop(now){
      const left = deadline - now;
      const ratio = Math.max(0, left / span);
      bar.style.width = (ratio * 100).toFixed(2) + '%';
      if (ratio < 0.3) bar.classList.add('warn');
      if (left <= 0){ onOut(); return; }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
  }

  /* ---------- 血量 ---------- */

  function hud(){
    if (!g) return;
    $('#encoreScore').textContent = g.score;
    $('#encoreLeft').textContent = g.lives;
    const hearts = document.querySelectorAll('#encoreLife i');
    hearts.forEach((h, i) => h.classList.toggle('lost', i >= g.lives));
  }

  function loseLife(){
    g.lives--;
    hud();
    S.Audio.sfx('wrong');
    const box = $('#view-encore');
    box.classList.add('shake');
    setTimeout(() => box.classList.remove('shake'), 420);
  }

  /* ---------- 题型 ---------- */

  function itemFor(seg){
    for (let i = 0; i < 14; i++){
      const song = rnd(g.pool);
      if (!song) return null;

      if (seg === 'guess'){
        const it = S.Quiz.makeGuess(song, 'word');
        if (it) return { type: 'choose', song, item: it };
      }
      if (seg === 'lyric'){
        const it = S.Quiz.makeLyric(song);
        if (it && it.kind !== 'typo') return { type: 'choose', song, item: it };
      }
      if (seg === 'order'){
        if (song.lines.length >= 4) return { type: 'order', song };
      }
    }
    return null;
  }

  /* ---------- 渲染 ---------- */

  function paintChoose(cur){
    const it = cur.item;
    $('#encoreTag').textContent = it.tag;
    $('#encoreHint').textContent = it.hint || '';
    $('#encoreStage').innerHTML = '<div class="q-main">' + it.prompt + '</div>';

    const box = $('#encoreOpts');
    box.innerHTML = '';
    it.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      const mk = document.createElement('b');
      mk.style.cssText = 'opacity:.3;margin-right:10px;font-size:11px;font-weight:400';
      mk.textContent = 'ABCD'[i];
      b.appendChild(mk);
      b.appendChild(document.createTextNode(o));
      b.addEventListener('click', () => answerChoose(i, b));
      box.appendChild(b);
    });
  }

  let orderSel = -1, orderSlots = [];

  function paintOrder(cur){
    const song = cur.song;
    $('#encoreTag').textContent = '复原 · ' + song.title;
    $('#encoreHint').textContent = '';
    $('#encoreOpts').innerHTML = '';
    $('#encoreStage').innerHTML = '';

    orderSlots = shuffledDiff(song.lines);
    orderSel = -1;

    const tip = document.createElement('p');
    tip.className = 'ord-tip';
    tip.textContent = '点两句交换位置，排成原来的顺序';
    $('#encoreStage').appendChild(tip);

    const list = document.createElement('div');
    list.className = 'order-list';
    list.id = 'encoreOrderList';
    song.lines.forEach((_, i) => {
      const b = document.createElement('button');
      b.className = 'order-item';
      b.dataset.i = i;
      const no = document.createElement('span');
      no.className = 'no';
      no.textContent = i + 1;
      const tx = document.createElement('span');
      tx.className = 'tx';
      b.appendChild(no);
      b.appendChild(tx);
      b.addEventListener('click', () => tapOrder(i));
      list.appendChild(b);
    });
    $('#encoreStage').appendChild(list);

    const act = document.createElement('div');
    act.className = 'order-actions';
    act.style.marginTop = '18px';
    const sub = document.createElement('button');
    sub.className = 'btn-primary';
    sub.textContent = '提交';
    sub.id = 'encoreSubmit';
    sub.addEventListener('click', submitOrder);
    act.appendChild(sub);
    $('#encoreStage').appendChild(act);

    paintOrderText();
  }

  function paintOrderText(){
    const items = document.querySelectorAll('#encoreOrderList .order-item');
    items.forEach((el, i) => {
      el.classList.toggle('sel', i === orderSel);
      el.querySelector('.tx').textContent = orderSlots[i];
    });
  }

  function shuffledDiff(lines){
    let arr;
    let guard = 0;
    do {
      arr = shuffle(lines);
    } while (arr.join('|') === lines.join('|') && guard++ < 40);
    return arr;
  }

  function tapOrder(i){
    S.Audio.sfx('tap');
    if (orderSel === -1){ orderSel = i; paintOrderText(); return; }
    if (orderSel === i){ orderSel = -1; paintOrderText(); return; }
    [orderSlots[orderSel], orderSlots[i]] = [orderSlots[i], orderSlots[orderSel]];
    orderSel = -1;
    S.Audio.sfx('swap');
    paintOrderText();
  }

  /* ---------- 判定 ---------- */

  function answerChoose(i, btn){
    if (!g || g.locked) return;
    g.locked = true;
    clearTimer();

    const it = g.cur.item;
    const ok = it.options[i] === it.answer;
    const opts = Array.from(document.querySelectorAll('#encoreOpts .opt'));
    opts.forEach(b => b.disabled = true);

    if (ok){
      btn.classList.add('correct');
      g.score += 120 + Math.min(g.streak, 8) * 15;
      g.streak++;
      g.maxStreak = Math.max(g.maxStreak, g.streak);
      g.correct++;
      S.Audio.sfx('correct');
    } else {
      btn.classList.add('wrong');
      const ai = it.options.indexOf(it.answer);
      if (ai > -1) opts[ai].classList.add('correct');
      g.streak = 0;
      loseLife();
    }
    hud();
    lockTimer = setTimeout(next, ok ? 760 : 1350);
  }

  function submitOrder(){
    if (!g || g.locked) return;
    g.locked = true;
    clearTimer();

    const song = g.cur.song;
    const truth = song.lines;
    let wrong = 0;
    const items = Array.from(document.querySelectorAll('#encoreOrderList .order-item'));
    orderSlots.forEach((t, i) => {
      if (t !== truth[i]){ wrong++; items[i].classList.add('bad'); }
      else items[i].classList.add('good');
    });

    if (wrong === 0){
      g.score += 300;
      g.correct++;
      S.Audio.sfx('correct');
    } else if (wrong <= 2){
      g.score += 140;
      S.Audio.sfx('tap');
    } else {
      loseLife();
    }
    hud();
    lockTimer = setTimeout(next, 1500);
  }

  /* ---------- 流程 ---------- */

  function next(){
    if (!g) return;
    if (g.lives <= 0) return finish();

    if (g.idx >= g.segs[g.seg].n){
      g.seg++;
      g.idx = 0;
      if (g.seg >= g.segs.length) return finish();
      return segIntro();
    }

    const seg = g.segs[g.seg].key;
    const cur = itemFor(seg);
    if (!cur) return next();

    g.cur = cur;
    g.locked = false;
    g.idx++;
    if (cur.song && !g.used.includes(cur.song.id)) g.used.push(cur.song.id);

    $('#encoreStep').textContent =
      g.segs[g.seg].name + ' · ' + g.idx + '/' + g.segs[g.seg].n;

    if (cur.type === 'choose'){
      paintChoose(cur);
      startTimer(seg === 'lyric' ? 15 : 12, timeUp);
    } else {
      paintOrder(cur);
      startTimer(30, timeUp);
    }
  }

  function timeUp(){
    if (!g || g.locked) return;
    g.locked = true;
    g.streak = 0;
    S.Audio.sfx('wrong');
    loseLife();

    if (g.cur.type === 'choose'){
      const opts = Array.from(document.querySelectorAll('#encoreOpts .opt'));
      opts.forEach(b => b.disabled = true);
      const ai = g.cur.item.options.indexOf(g.cur.item.answer);
      if (ai > -1) opts[ai].classList.add('correct');
      $('#encoreHint').textContent = '超时了 —— 答案是「' + g.cur.item.answer + '」';
    } else {
      $('#encoreHint').textContent = '超时了 —— 原句顺序见结算';
    }
    lockTimer = setTimeout(next, 1500);
  }

  function segIntro(){
    const seg = g.segs[g.seg];
    $('#encoreStep').textContent = seg.name;
    $('#encoreTag').textContent = seg.name;
    $('#encoreHint').textContent = '';
    $('#encoreOpts').innerHTML = '';
    $('#encoreStage').innerHTML =
      '<div class="q-main" style="text-align:center;font-size:clamp(20px,3.4vw,26px)">' +
      seg.name + '</div>' +
      '<p style="text-align:center;color:var(--text-mute);font-size:12px;margin-top:10px">' +
      '剩余 ' + g.lives + ' 颗心 · 得分 ' + g.score + '</p>';
    S.Audio.sfx('tick');
    lockTimer = setTimeout(next, 1500);
  }

  function finish(){
    clearTimer();
    S.Audio.stopAll();
    S.Audio.sfx('finish');

    const totalQ = g.segs.reduce((a, s) => a + s.n, 0);
    const rate = g.correct / totalQ;
    const grade = g.lives <= 0 ? 'C'
                : rate >= 0.95 ? 'S'
                : rate >= 0.8  ? 'A'
                : rate >= 0.6  ? 'B' : 'C';

    // 一局涉及多首，按整体评级写给这些曲目的安可场星位
    g.used.forEach(id => S.Save.set(id, 'encore', grade));
    S.Save.bumpPlay();
    if (S.syncStar) S.syncStar();

    const s = g;
    S.Result.show({
      grade,
      title: '安可场 · ' + (s.lives > 0 ? '撑到最后' : '倒在第 ' + (s.seg + 1) + ' 段'),
      desc: {
        S: '灯全灭了你还站在台上，台下喊了第三次安可。',
        A: '一路稳稳当当，只在末尾差点岔气。',
        B: '撑住了，但中间有几段明显在硬扛。',
        C: '三段没连起来 —— 先去各训练室把单科补上。'
      }[grade],
      correct: s.correct + '/' + totalQ,
      score: s.score,
      combo: s.maxStreak,
      onAgain: () => start()
    });
  }

  /* ---------- 入口 ---------- */

  function start(){
    clearTimer();
    S.Audio.stopAll();
    S.Router.show('encore');

    g = {
      seg: 0, idx: 0,
      lives: LIVES,
      score: 0, correct: 0, streak: 0, maxStreak: 0,
      locked: false, cur: null,
      used: [],
      pool: shuffle(S.SONGS.slice()).slice(0, 14),
      segs: SEGS.map(x => ({ key: x.key, n: x.n, name: x.name }))
    };

    $('#encoreStep').textContent = '准备开演';
    $('#encoreScore').textContent = '0';
    hud();
    segIntro();
  }

  function abort(){
    clearTimer();
    S.Audio.stopAll();
    g = null;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const back = document.getElementById('encoreBack');
    if (back) back.addEventListener('click', () => { abort(); S.Router.show('home'); });
  });

  S.Encore = { start, abort, get state(){ return g; } };
})();
