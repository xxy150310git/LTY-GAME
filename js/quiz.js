/* ==========================================================
   ① 闻声识曲   ② 歌词接句
   ========================================================== */

(function(){
  const S = window.JYW;
  const $  = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  const TOTAL = 10;

  let q = null;         // 本局状态
  let raf = 0;          // 计时器句柄
  let deadline = 0;
  let timerSpan = 1;

  /* ---------- 工具 ---------- */
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  function shuffle(a){
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function splitLine(line){
    const parts = line.split(/\s+/).filter(Boolean);
    if (parts.length >= 2){
      const cut = Math.ceil(parts.length / 2);
      return [parts.slice(0, cut).join(' '), parts.slice(cut).join(' ')];
    }
    const n = line.length;
    const cut = Math.max(2, Math.round(n * 0.52));
    return [line.slice(0, cut), line.slice(cut)];
  }

  function otherTitles(song, n){
    return shuffle(S.SONGS.filter(s => s.id !== song.id).map(s => s.title)).slice(0, n);
  }

  /* ---------- 出题 ---------- */

  function makeGuess(song, sub){
    const tune = sub === 'tune' && S.MELODIES[song.id];
    return {
      song,
      kind: tune ? 'tune' : 'word',
      tag: tune ? '听曲猜歌' : '看词猜歌',
      prompt: rnd(song.lines),
      hint: tune
        ? '听完在下面选出曲名'
        : `发行于 ${song.year} 年`,
      options: shuffle([song.title, ...otherTitles(song, 3)]),
      answer: song.title
    };
  }

  function makeLyricPick(song){
    const [head, tail] = splitLine(rnd(song.lines));
    if (!tail || tail === head || tail.length < 2) return null;

    const pool = [];
    S.SONGS.forEach(s => {
      if (s.id === song.id) return;
      s.lines.forEach(l => {
        const t = splitLine(l)[1];
        if (t && t !== tail && t.length >= 2) pool.push(t);
      });
    });
    const distract = shuffle([...new Set(pool)]).slice(0, 3);
    if (distract.length < 3) return null;

    return {
      song, kind: 'pick', tag: '接下句',
      prompt: head, hint: '把后面的半句接上',
      options: shuffle([tail, ...distract]), answer: tail
    };
  }

  function makeLyricBlank(song){
    const parts = rnd(song.lines).split(/\s+/).filter(Boolean);
    const cands = parts.map((p, i) => i).filter(i => parts[i].length >= 2);
    if (!cands.length) return null;

    const i = rnd(cands);
    const word = parts[i];
    const masked = parts.map((p, k) => (k === i ? '＿＿' : p)).join(' ');

    const sameLen = [], anyLen = [];
    S.SONGS.forEach(s => s.lines.forEach(l => {
      l.split(/\s+/).filter(Boolean).forEach(w => {
        if (w === word) return;
        anyLen.push(w);
        if (w.length === word.length) sameLen.push(w);
      });
    }));

    let distract = shuffle([...new Set(sameLen)]).slice(0, 3);
    if (distract.length < 3){
      distract = distract.concat(
        shuffle([...new Set(anyLen)].filter(w => !distract.includes(w) && w.length >= 2)).slice(0, 3 - distract.length)
      );
    }
    if (distract.length < 3) return null;

    return {
      song, kind: 'blank', tag: '填词',
      prompt: masked, hint: '选出被遮住的词',
      options: shuffle([word, ...distract]), answer: word
    };
  }

  const CHAR_POOL = '的一是不了在人有我他这个们中来上大为和国地到以说时要就出会可也你对生能而子那得于着下自之年过发后作里用道行所然家种事成方多经去法学如都同现当没动面起看定天分还进好小部其些主样理心她本前开但因只从想实日军者意无力它与长把几民第公此已工使情明性知全三又关点正业外将两高间由问很最重并物手应战向头文体政美相见被利什二等产或新己制身果加西斯月话合回特代内信表化老给世位次度门任常先海通教儿原东声提立及比员解水名真论处走义各入几口认条平系气题活尔更别打女变四神总何电数安少报才结反受目太量再感';

  function makeLyricTypo(song){
    const line = rnd(song.lines);
    const chars = Array.from(line);
    const cands = chars.map((c, i) => i).filter(i => /[\u4e00-\u9fa5]/.test(chars[i]));
    if (cands.length < 5) return null;

    const ti = rnd(cands);
    let repl = chars[ti];
    let guard = 0;
    while (repl === chars[ti] && guard++ < 30) repl = CHAR_POOL[Math.floor(Math.random() * CHAR_POOL.length)];
    chars[ti] = repl;

    return {
      song, kind: 'typo', tag: '错词抓捕',
      prompt: line, typoChars: chars, typoIdx: ti,
      hint: '这句里有一个字被改掉了 —— 点它出来',
      options: [], answer: repl
    };
  }

  function makeLyric(song){
    const r = Math.random();
    const order = r < 0.55 ? ['pick', 'blank', 'typo']
                : r < 0.82 ? ['blank', 'pick', 'typo']
                : ['typo', 'pick', 'blank'];
    for (const t of order){
      const it = t === 'pick'  ? makeLyricPick(song)
               : t === 'blank' ? makeLyricBlank(song)
               : makeLyricTypo(song);
      if (it) return it;
    }
    return null;
  }

  /* ---------- 计时 ---------- */

  function clearTimer(){
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function startTimer(sec){
    clearTimer();
    const bar = $('#timerBar');
    deadline = performance.now() + sec * 1000;
    timerSpan = sec * 1000;
    bar.style.width = '100%';
    bar.classList.remove('warn');
    q.remain = 1;
    let last = Math.ceil(sec);

    function loop(now){
      const left = deadline - now;
      const ratio = Math.max(0, left / timerSpan);
      q.remain = ratio;
      bar.style.width = (ratio * 100).toFixed(2) + '%';
      if (ratio < 0.3) bar.classList.add('warn');
      const s = Math.ceil(left / 1000);
      if (s !== last && s <= 3 && s > 0){ S.Audio.sfx('tick'); last = s; }
      if (left <= 0){ timeUp(); return; }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
  }

  /* ---------- 渲染 ---------- */

  function render(item){
    const stage = $('#questionArea');
    const optBox = $('#optionsArea');
    $('#qTag').textContent = item.tag;
    $('#qHint').textContent = item.hint || '';
    optBox.innerHTML = '';
    stage.innerHTML = '';

    /* 错词抓捕：逐字可点 */
    if (item.kind === 'typo'){
      const box = document.createElement('div');
      box.className = 'q-main';
      Array.from(item.prompt).forEach((c, i) => {
        if (c === ' '){
          const sp = document.createElement('span');
          sp.className = 'sp';
          sp.textContent = ' ';
          box.appendChild(sp);
        } else {
          const el = document.createElement('span');
          el.className = 'char';
          el.dataset.i = i;
          el.textContent = c;
          el.addEventListener('click', () => checkTypo(i, el));
          box.appendChild(el);
        }
      });
      stage.appendChild(box);
      return;
    }

    /* 听曲猜歌 */
    if (item.kind === 'tune'){
      const b = document.createElement('button');
      b.className = 'listen-btn';
      b.innerHTML = '<span class="eq"><i></i><i></i><i></i><i></i></span><span>听一听</span>';
      b.addEventListener('click', () => playTune(item, b));
      stage.appendChild(b);

      const ph = document.createElement('div');
      ph.className = 'q-main';
      ph.style.color = 'rgba(232,244,255,.28)';
      ph.style.fontFamily = 'var(--sans)';
      ph.style.fontSize = '15px';
      ph.style.letterSpacing = '.12em';
      ph.textContent = '— 点击播放，猜猜是哪一首 —';
      stage.appendChild(ph);

      // 进入自动播放一次
      setTimeout(() => playTune(item, b), 320);
    } else {
      /* 普通题面 */
      const box = document.createElement('div');
      box.className = 'q-main';
      box.textContent = item.prompt;
      stage.appendChild(box);
    }

    /* 选项（听曲与看词共用） */
    item.options.forEach((o, i) => {
      const btn = document.createElement('button');
      btn.className = 'opt';
      const mark = document.createElement('b');
      mark.style.cssText = 'opacity:.3;margin-right:10px;font-size:11px;font-weight:400';
      mark.textContent = 'ABCD'[i];
      btn.appendChild(mark);
      btn.appendChild(document.createTextNode(o));
      btn.addEventListener('click', () => choose(i, btn));
      optBox.appendChild(btn);
    });
  }

  let tuneToken = 0;
  function playTune(item, btn){
    const m = S.MELODIES[item.song.id];
    if (!m) return;
    const my = ++tuneToken;
    S.Audio.stopAll();
    btn.classList.add('playing');
    S.Audio.playMelody(m.jp, m.bpm).then(() => {
      if (my === tuneToken) btn.classList.remove('playing');
    });
  }

  /* ---------- 判定 ---------- */

  function choose(i, btn){
    if (!q || q.locked) return;
    q.locked = true;
    clearTimer();

    const opts = $$('#optionsArea .opt');
    opts.forEach(b => b.disabled = true);

    const ok = q.cur.options[i] === q.cur.answer;

    if (ok){
      btn.classList.add('correct');
      S.Audio.sfx('correct');
    } else {
      btn.classList.add('wrong');
      S.Audio.sfx('wrong');
      const ai = q.cur.options.indexOf(q.cur.answer);
      if (ai > -1) opts[ai].classList.add('correct');
      opts.forEach(b => {
        if (b !== btn && !b.classList.contains('correct')) b.classList.add('dim');
      });
    }

    score(ok);
    setTimeout(skip, ok ? 820 : 1560);
  }

  function checkTypo(i, el){
    if (!q || q.locked) return;
    q.locked = true;
    clearTimer();
    S.Audio.stopAll();

    el.classList.add('picked');
    const ok = i === q.cur.typoIdx;
    const right = $('#questionArea').querySelector('.char[data-i="' + q.cur.typoIdx + '"]');

    if (ok){
      if (right) right.classList.add('right');
      S.Audio.sfx('correct');
    } else {
      if (right) right.classList.add('right');
      S.Audio.sfx('wrong');
      $('#qHint').textContent = '被改掉的是这个字 —— 原句见下方';
    }

    score(ok);
    setTimeout(skip, ok ? 900 : 1650);
  }

  function timeUp(){
    if (!q || q.locked) return;
    q.locked = true;
    clearTimer();
    S.Audio.sfx('wrong');

    const opts = $$('#optionsArea .opt');
    opts.forEach(b => b.disabled = true);

    if (q.cur.kind === 'typo'){
      const right = $('#questionArea').querySelector('.char[data-i="' + q.cur.typoIdx + '"]');
      if (right){ right.classList.add('right'); }
    } else {
      const ai = q.cur.options.indexOf(q.cur.answer);
      if (ai > -1) opts[ai].classList.add('correct');
    }

    score(false);
    setTimeout(skip, 1600);
  }

  function score(ok){
    if (ok){
      q.correct++;
      q.combo++;
      q.maxCombo = Math.max(q.maxCombo, q.combo);
      const gain = 100 + Math.round(q.remain * 50) + Math.min(q.combo, 12) * 10;
      q.score += gain;
      // 单题只累计，评级在整局结束时统一写入
      q.hits.push({ id: q.cur.song.id, ok: true });
      flashGain(gain);
    } else {
      q.combo = 0;
      q.hits.push({ id: q.cur.song.id, ok: false });
    }
    hud();
  }

  function flashGain(n){
    const foot = $('.play-foot');
    const tag = document.createElement('span');
    tag.textContent = '+' + n;
    tag.style.cssText = 'margin-left:auto;color:var(--jade);font-weight:700;animation:fadeUp .9s forwards';
    foot.appendChild(tag);
    setTimeout(() => tag.remove(), 950);
  }

  function hud(){
    $('#scoreNow').textContent = q.score;
    $('#correctNow').textContent = q.correct;
    $('#comboNum').textContent = q.combo;
    const box = $('#comboBox');
    if (q.combo >= 2) box.classList.add('hot');
    else box.classList.remove('hot');
  }

  function skip(){
    q.idx++;
    if (q.idx >= q.total) finish();
    else next();
  }

  /* ---------- 流程 ---------- */

  function next(){
    if (!q) return;
    if (q.idx >= q.total){ finish(); return; }

    const song = q.queue[q.idx];
    let item = null;
    let guard = 0;
    while (!item && guard++ < 12){
      item = q.mode === 'guess' ? makeGuess(song, q.sub) : (makeLyric(song) || makeGuess(song, 'word'));
    }
    if (!item) item = makeGuess(song, 'word');

    q.cur = item;
    q.locked = false;
    $('#playStep').textContent = '第 ' + (q.idx + 1) + ' / ' + q.total + ' 题';
    hud();
    render(item);

    const sec = item.kind === 'tune' ? 16 : (q.mode === 'guess' ? 12 : 15);
    startTimer(sec);
  }

  function finish(){
    clearTimer();
    S.Audio.stopAll();
    S.Audio.sfx('finish');
    const rate = q.correct / q.total;
    const grade = rate >= 0.9 ? 'S' : rate >= 0.8 ? 'A' : rate >= 0.65 ? 'B' : 'C';

    /* 单曲练习只有一题：答对就该给这首 S，不因"整局只有 1 题"而打折 */
    const single = q.total === 1;
    q.hits.forEach(h => S.Save.set(h.id, q.mode, single ? (h.ok ? 'S' : 'C') : (h.ok ? grade : 'C')));

    S.Save.bumpPlay();
    if (S.syncStar) S.syncStar();
    S.Result.show({
      grade: single ? (q.correct ? 'S' : 'C') : grade,
      title: single
        ? '单曲练习 · ' + ((S.SONGS.find(s => s.id === q.hits[0].id) || {}).title || '')
        : (q.mode === 'guess' ? '识曲训练结束' : '接句训练结束'),
      desc: (single
        ? (q.correct ? '这一首记住了 —— 星位已点亮。' : '再看一眼原句，下一遍就熟了。')
        : {
            S: '天钿在观众席上跳了起来，荧光棒挥出了残影。',
            A: '台下亮起大半片蓝，只差一点点就全亮了。',
            B: '中途卡了几次，但你还是把那几首唱完了。',
            C: '……别灰心，我陪你再来一遍。'
          }[grade]),
      correct: q.correct + '/' + q.total,
      score: q.score,
      combo: q.maxCombo,
      onAgain: () => (single ? start(q.mode, q.sub) : start(q.mode, q.sub))
    });
  }

  /* ---------- 子模式选择 ---------- */

  let pendSub = null;      // 当前停在选曲页时的练法

  function picker(){
    S.Router.show('quiz');
    $('#playMode').textContent = '闻声识曲';
    $('#playStep').textContent = '先选一种练法';
    $('#qTag').textContent = '训练方式';
    $('#qHint').textContent = '';
    $('#optionsArea').innerHTML = '';
    $('#timerBar').style.width = '100%';
    $('#comboBox').classList.remove('hot');
    $('#comboNum').textContent = '0';
    $('#scoreNow').textContent = '0';
    $('#correctNow').textContent = '0';

    const stage = $('#questionArea');
    stage.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'picker';
    [
      { sub: 'word', t: '看词猜歌', d: '给一句歌词，猜是哪一首', s: '10 题 · 每题 12 秒' },
      { sub: 'tune', t: '听曲猜歌', d: '听 4 秒旋律，猜是哪一首', s: '10 题 · 每题 16 秒' }
    ].forEach(o => {
      const b = document.createElement('button');
      b.className = 'pick-card';
      b.innerHTML = '<b>' + o.t + '</b><span>' + o.d + '</span><em>' + o.s + '</em>';
      b.addEventListener('click', () => { S.Audio.sfx('tap'); pickSong('guess', o.sub); });
      wrap.appendChild(b);
    });

    // 歌词接句直接进选曲
    const b2 = document.createElement('button');
    b2.className = 'pick-card';
    b2.innerHTML = '<b>歌词接句</b><span>上一句给你，下一句呢</span><em>10 题 · 每题 15 秒</em>';
    b2.addEventListener('click', () => { S.Audio.sfx('tap'); pickSong('lyric', 'word'); });
    wrap.appendChild(b2);

    stage.appendChild(wrap);
  }

  /* 选曲页：让玩家指定练哪一首，而不是只能随机 */
  function pickSong(mode, sub){
    pendSub = sub;
    S.Router.show('quiz');
    $('#playMode').textContent = mode === 'guess' ? '闻声识曲' : '歌词接句';
    $('#playStep').textContent = sub === 'tune' ? '听曲猜歌 · 选曲' : '看词猜歌 · 选曲';
    $('#qTag').textContent = '选择曲目';
    $('#qHint').textContent = '';
    $('#optionsArea').innerHTML = '';

    const stage = $('#questionArea');
    stage.innerHTML = '';
    S.SongPicker.open({
      mount: stage,
      title: mode === 'guess'
        ? (sub === 'tune' ? '想练哪一首的旋律？' : '想练哪一首的歌词？')
        : '想练哪一首的接句？',
      mode,
      onPick: song => start(mode, sub, song),
      onRandom: () => start(mode, sub)
    });
  }

  function start(mode, sub, only){
    const total = only ? 1 : TOTAL;
    q = {
      mode, sub: sub || 'word',
      idx: 0, correct: 0, combo: 0, maxCombo: 0, score: 0,
      locked: false, cur: null, remain: 1, hits: [],
      total,
      queue: only ? [only] : shuffle(S.SONGS.slice()).slice(0, TOTAL)
    };
    S.Router.show('quiz');
    $('#playMode').textContent = only
      ? (mode === 'guess' ? '单曲练习' : '单曲练习')
      : (mode === 'guess'
          ? (q.sub === 'tune' ? '闻声识曲 · 听曲' : '闻声识曲 · 看词')
          : '歌词接句');
    hud();
    next();
  }

  function abort(){
    clearTimer();
    S.Audio.stopAll();
    q = null;
  }

  /* 键盘 1-4 / Esc */
  document.addEventListener('keydown', e => {
    if (!q || q.locked) return;
    if (!document.getElementById('view-quiz').classList.contains('is-active')) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 4){
      const btn = $$('#optionsArea .opt')[n - 1];
      if (btn) btn.click();
    }
  });

  S.Quiz = {
    start, picker, abort,
    makeGuess, makeLyric,          // 供安可场复用出题
    get state(){ return q; }
  };
})();
