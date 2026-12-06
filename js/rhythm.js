/* ==========================================================
   ③ 应援打call —— 四轨下落音游
   ------------------------------------------------------------
   谱面由 melody.js 的示意旋律自动生成：音高决定轨道，
   长音拆双击，小节首拍加重音双押，循环三遍。
   伴奏仍是 Web Audio 实时合成，不引入任何音频文件。
   ========================================================== */

(function(){
  const S = window.JYW;
  const $ = s => document.querySelector(s);

  const KEYS   = ['d', 'f', 'j', 'k'];
  const LABELS = ['D', 'F', 'J', 'K'];
  const JUDGE_OFFSET = 74;   // 判定线距舞台底部的高度(px)

  const DIFF = {
    easy: {
      name: '轻松', desc: '慢速下落 · 判定宽松',
      travel: 2200,
      win: { perfect: 85, great: 145, good: 200, miss: 260 }
    },
    normal: {
      name: '标准', desc: '常速下落 · 判定收紧',
      travel: 1550,
      win: { perfect: 58, great: 105, good: 155, miss: 205 }
    }
  };

  let st = null;
  let diffKey = 'easy';

  /* ---------- 谱面生成 ----------
     原则：谱面时刻只取节拍网格上的点（整拍 / 半拍），
     伴奏从同一音频时钟逐拍对齐 —— 音符永远踩在音乐里。 */

  function buildChart(song){
    const m = S.MELODIES[song.id];
    if (!m) return null;

    const raw = S.Audio.parseJianpu(m.jp);
    if (!raw.length) return null;

    const spb = 60 / m.bpm;                       // 每拍秒数
    const loopLen = Math.max(...raw.map(n => n.beat + n.dur));
    const midis = raw.map(n => n.midi);
    const lo = Math.min(...midis);
    const span = Math.max(1, Math.max(...midis) - lo);

    const chart = [];

    // 目标单局 30 秒：慢歌循环少遍，快歌多遍，避免慢歌拖到 45 秒以上
    const targetBeats = 30 * m.bpm / 60;
    const REPEAT = Math.max(1, Math.min(3, Math.floor(targetBeats / loopLen)));

    for (let r = 0; r < REPEAT; r++){
      let prev = null;
      raw.forEach(n => {
        const base = n.beat + r * loopLen;

        // 音高 → 轨道：整曲音域四等分
        let lane = Math.round((n.midi - lo) / span * 3);
        lane = Math.max(0, Math.min(3, lane));
        if (r % 2 === 1) lane = 3 - lane;          // 第二遍镜像，避免重复感

        // 同轨避让：旋律常在窄音区连走，连打一条轨手感很差，跳到对侧
        if (prev && prev.lane === lane && base - prev.beat < 1.8){
          lane = (lane + 2) % 4;
        }

        // 主旋律音：永远排在旋律发声的那一拍上
        const note = { beat: base, lane, midi: n.midi, kind: 'tap', main: true };
        chart.push(note);
        prev = note;

        // 慢歌一拍太宽：补半拍 off-beat 弱拍（0.5 是标准节拍点，swing 手感）
        if (m.bpm <= 100){
          chart.push({
            beat: base + 0.5, lane: (lane + 1) % 4,
            midi: n.midi, kind: 'tap', weak: true
          });
        }

        // 长音：旋律拖的每一拍都落一个弱拍（正好踩鼓点），不多不少
        for (let k = 1; k < n.dur; k++){
          chart.push({
            beat: base + k, lane: (lane + (k % 2 ? 2 : 1)) % 4,
            midi: n.midi, kind: 'tap', weak: true
          });
        }

        // 小节首拍加重音：与主旋律同拍同刻的双押
        if (n.beat % 4 === 0){
          chart.push({
            beat: base, lane: (lane + 2) % 4,
            midi: n.midi + 7, kind: 'accent'
          });
        }
      });
    }

    chart.sort((a, b) => a.beat - b.beat || a.lane - b.lane);

    /* 同轨过近的音符会互相抢判定，去重 —— 但主旋律音永远优先保留 */
    const kept = [];
    const lastBeat = [-9, -9, -9, -9];
    chart.forEach(c => {
      const lb = lastBeat[c.lane];
      if (c.beat - lb < 0.3){
        // 主旋律音可以顶掉同轨的填充音
        const prevC = kept[kept.length - 1];
        if (c.main && prevC && prevC.lane === c.lane && !prevC.main){
          kept[kept.length - 1] = c;
          lastBeat[c.lane] = c.beat;
        }
        return;
      }
      lastBeat[c.lane] = c.beat;
      kept.push(c);
    });

    kept.forEach(c => { c.time = c.beat * spb * 1000; });
    return { notes: kept, bpm: m.bpm, spb, jp: m.jp, repeat: REPEAT, loopLen };
  }

  /* ---------- 舞台尺寸 ---------- */

  function metrics(){
    const stage = $('#rhythmStage');
    const h = stage.clientHeight;
    return { h, judgeY: h - JUDGE_OFFSET };
  }

  /* ---------- 渲染 ---------- */

  function mountNotes(chart){
    const box = $('#rhythmNotes');
    box.innerHTML = '';
    const { judgeY } = metrics();
    const laneW = 100 / 4;

    chart.forEach((c, i) => {
      const el = document.createElement('div');
      el.className = 'rnote' + (c.kind === 'accent' ? ' accent' : '');
      el.dataset.i = i;
      el.dataset.lane = c.lane;
      // 轨道内居中，留出 4% 边距（相对舞台宽），避免长条横杠观感
      el.style.left = (c.lane * laneW + 4) + '%';
      el.style.right = ((3 - c.lane) * laneW + 4) + '%';
      el.style.transform = 'translateY(-60px)';
      c.el = el;
      box.appendChild(el);
    });
  }

  /* ---------- 判定 ---------- */

  const WEIGHT = { perfect: 1, great: 0.75, good: 0.45, miss: 0 };
  const SCORE  = { perfect: 300, great: 210, good: 120, miss: 0 };

  function judge(c, kind){
    if (c.done) return;
    c.done = true;
    c.judge = kind;
    st.counts[kind]++;

    if (kind === 'miss'){
      st.combo = 0;
      if (c.el){
        // 定格在判定线下方一点，不再跟着时钟往下走
        c.el.style.transform = 'translateY(' + (st.judgeY + 14) + 'px)';
        c.el.classList.add('missed');
      }
    } else {
      st.combo++;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.score += SCORE[kind] + Math.min(st.combo, 40) * 2;
      if (c.el){
        c.el.classList.add('hit-' + kind);
        // 命中后钉在判定线上，再淡出
        c.el.style.transform = 'translateY(' + (st.judgeY - 6) + 'px)';
      }
      S.Audio.tone(S.Audio.midiToFreq(c.midi + 12), 0, 0.09, {
        type: 'triangle', gain: kind === 'perfect' ? 0.14 : 0.1
      });
      popJudge(kind);
    }
    hud();
  }

  let popTimer = 0;
  function popJudge(kind){
    const el = $('#rhythmPop');
    if (!el) return;
    el.textContent = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD' }[kind] || '';
    el.className = 'rpop show ' + kind;
    clearTimeout(popTimer);
    popTimer = setTimeout(() => { el.className = 'rpop'; }, 260);
  }

  function hud(){
    if (!st) return;
    $('#rScore').textContent = st.score;
    $('#rCombo').textContent = st.combo;
    const box = $('#rComboBox');
    if (st.combo >= 5) box.classList.add('hot'); else box.classList.remove('hot');
  }

  /* ---------- 主循环 ---------- */

  function loop(){
    if (!st || st.ended) return;

    const el = performance.now() - st.startAt;
    const { judgeY } = st;
    const travel = st.travel;

    st.chart.forEach(c => {
      if (c.done){
        // 判定过的音符淡出，避免堆在判定线上挡住视野
        if (c.el && c.judge){
          c.fade = (c.fade || 0) + 16;
          if (c.fade > 300){
            c.el.style.display = 'none';
          } else {
            const base = c.judge === 'miss' ? 0.5 : 1;
            c.el.style.opacity = String(base * (1 - c.fade / 300));
          }
        }
        return;
      }
      const y = judgeY * (1 - (c.time - el) / travel);
      if (c.el){
        c.el.style.transform = 'translateY(' + y.toFixed(1) + 'px)';
      }
      if (el - c.time > st.win.miss) judge(c, 'miss');
    });

    if (el > st.endAt) return settle();
    st.raf = requestAnimationFrame(loop);
  }

  /* ---------- 按键 ---------- */

  function press(lane){
    if (!st || st.ended || !st.live) return;
    const el = performance.now() - st.startAt;

    const key = $('#rKey' + lane);
    if (key){
      key.classList.add('down');
      setTimeout(() => key.classList.remove('down'), 90);
    }

    let best = null, bestD = Infinity;
    st.chart.forEach(c => {
      if (c.done || c.lane !== lane) return;
      const d = Math.abs(c.time - el);
      if (d < bestD){ bestD = d; best = c; }
    });

    if (best && bestD <= st.win.miss){
      const kind = bestD <= st.win.perfect ? 'perfect'
                 : bestD <= st.win.great   ? 'great'
                 : 'good';
      judge(best, kind);
    } else {
      S.Audio.tone(S.Audio.midiToFreq(48), 0, 0.05, { type: 'sine', gain: 0.05 });
    }
  }

  /* ---------- 伴奏 ----------
     不再用 setTimeout 链循环（每遍误差累积），
     改为一次性按 AudioContext 时钟预调度整局伴奏，
     谱面以伴奏第一拍为原点计时 —— 逐拍严格对齐。 */

  const BG_LEAD = 0.06;   // 与 audio.js 内 lead 一致

  function startBg(chart){
    const m = S.MELODIES[st.song.id];
    if (!m) return;
    const last = st.chart[st.chart.length - 1];
    // 伴奏循环到谱面最后一个音符之后再留 1.5 秒
    const needMs = last.time + 1500;
    const loopMs = chart.loopLen * chart.spb * 1000;
    const loops = Math.max(1, Math.min(6, Math.ceil(needMs / loopMs)));

    const bg = S.Audio.scheduleMelody(m.jp, m.bpm, {
      // 伴奏第一拍正好落在倒数结束的那一刻（startAt）
      delay: 2.6 - BG_LEAD,
      loops, gain: 0.06, type: 'sine'
    });
    if (bg) st.startAt = bg.perfStart + 2600;   // 谱面时钟原点与伴奏 t0 同步
  }

  /* ---------- 开局 / 结算 ---------- */

  function start(song, key){
    stop();
    diffKey = key || diffKey;
    const d = DIFF[diffKey];
    const chart = buildChart(song);
    if (!chart) return;

    const token = Date.now();
    S.Router.show('rhythm');

    // 退出选曲面板，恢复谱面容器
    const stage = $('#rhythmStage');
    stage.classList.remove('picking');
    const oldPick = stage.querySelector('.rpick');
    if (oldPick) oldPick.remove();

    const { judgeY } = metrics();
    const last = chart.notes[chart.notes.length - 1];

    st = {
      song, token,
      chart: chart.notes,
      total: chart.notes.length,
      startAt: performance.now() + 2600,     // 留出倒数
      travel: d.travel,
      win: d.win,
      judgeY,
      endAt: 2600 + last.time + 1400,
      score: 0, combo: 0, maxCombo: 0,
      counts: { perfect: 0, great: 0, good: 0, miss: 0 },
      live: false, ended: false, raf: 0
    };

    $('#rSong').textContent = song.title;
    $('#rDiff').textContent = d.name;
    $('#rStep').textContent = '共 ' + st.total + ' 个音符';
    $('#rhythmHint').textContent = LABELS.join('  ');
    mountNotes(chart.notes);
    hud();

    // 预调度伴奏：必须在用户手势回调内执行（AudioContext 权限），
    // 同时把谱面时钟原点对齐到伴奏第一拍
    startBg(chart);

    // 倒数
    const cd = $('#rhythmCount');
    let n = 3;
    cd.textContent = n;
    cd.classList.add('show');
    const tk = setInterval(() => {
      n--;
      if (n > 0){ cd.textContent = n; S.Audio.sfx('tick'); }
      else {
        clearInterval(tk);
        cd.textContent = 'GO';
        S.Audio.sfx('correct');
        setTimeout(() => { cd.classList.remove('show'); }, 420);
      }
    }, 800);

    setTimeout(() => {
      if (!st || st.token !== token) return;
      st.live = true;
      loop();
    }, 2600);
  }

  function settle(){
    if (!st || st.ended) return;
    st.ended = true;
    cancelAnimationFrame(st.raf);
    S.Audio.stopAll();
    S.Audio.sfx('finish');

    const c = st.counts;
    const acc = (c.perfect * WEIGHT.perfect + c.great * WEIGHT.great + c.good * WEIGHT.good) / st.total;
    const grade = acc >= 0.92 ? 'S' : acc >= 0.82 ? 'A' : acc >= 0.68 ? 'B' : 'C';
    const hit = c.perfect + c.great + c.good;

    S.Save.set(st.song.id, 'rhythm', grade);
    S.Save.bumpPlay();
    if (S.syncStar) S.syncStar();

    const s = st;
    S.Result.show({
      grade,
      title: '应援打call · ' + s.song.title,
      desc: {
        S: '荧光棒整齐划一，台下那片蓝海是你带起来的。',
        A: '节奏基本咬住了，只有几拍手滑。',
        B: '跟着鼓点走会轻松些 —— 别抢拍。',
        C: '手忙脚乱也没关系，应援本来就是热闹事。'
      }[grade],
      correct: hit + '/' + s.total,
      score: s.score,
      combo: s.maxCombo,
      counts: s.counts,
      onAgain: () => start(s.song, diffKey)
    });
  }

  function stop(){
    if (st){
      st.ended = true;
      cancelAnimationFrame(st.raf);
    }
    S.Audio.stopAll();
    st = null;
  }

  /* ---------- 选曲面板 ---------- */

  function picker(){
    stop();
    S.Router.show('rhythm');
    $('#rScore').textContent = '0';
    $('#rCombo').textContent = '0';
    $('#rComboBox').classList.remove('hot');
    $('#rStep').textContent = '选一首，开始应援';
    $('#rSong').textContent = '应援打call';
    $('#rhythmHint').textContent = LABELS.join('  ');

    const stage = $('#rhythmStage');
    stage.classList.add('picking');
    $('#rhythmNotes').innerHTML = '';
    const old = stage.querySelector('.rpick');
    if (old) old.remove();

    const wrap = document.createElement('div');
    wrap.className = 'rpick';

    // 难度切换
    const diffBar = document.createElement('div');
    diffBar.className = 'rpick-diff';
    ['easy', 'normal'].forEach(k => {
      const b = document.createElement('button');
      b.className = 'rdiff' + (k === diffKey ? ' on' : '');
      b.innerHTML = '<b>' + DIFF[k].name + '</b><span>' + DIFF[k].desc + '</span>';
      b.addEventListener('click', () => {
        diffKey = k;
        S.Audio.sfx('tap');
        Array.from(diffBar.children).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
      });
      diffBar.appendChild(b);
    });
    wrap.appendChild(diffBar);

    // 曲目网格
    const grid = document.createElement('div');
    grid.className = 'rpick-grid';
    S.SONGS.forEach(s => {
      const b = document.createElement('button');
      b.className = 'rsong';
      b.style.setProperty('--h', s.hue);
      const mark = S.Save.get(s.id, 'rhythm');
      b.innerHTML = '<b>' + s.title + '</b><span>' + s.year + '</span>' +
                    (mark ? '<em class="m-' + mark + '">' + mark + '</em>' : '');
      b.addEventListener('click', () => { S.Audio.sfx('tap'); start(s, diffKey); });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    stage.appendChild(wrap);
  }

  /* ---------- 事件 ---------- */

  document.addEventListener('keydown', e => {
    const v = document.getElementById('view-rhythm');
    if (!v || !v.classList.contains('is-active')) return;
    const i = KEYS.indexOf(e.key.toLowerCase());
    if (i > -1){ e.preventDefault(); press(i); }
  });

  document.addEventListener('DOMContentLoaded', () => {
    const back = document.getElementById('rhythmBack');
    if (back) back.addEventListener('click', () => { stop(); S.Router.show('home'); });

    [0, 1, 2, 3].forEach(i => {
      const k = document.getElementById('rKey' + i);
      if (!k) return;
      // 触摸与鼠标统一用 pointerdown，移动端零延迟
      k.addEventListener('pointerdown', ev => { ev.preventDefault(); press(i); });
    });
  });

  window.addEventListener('resize', () => {
    if (!st || st.ended) return;
    const m = metrics();
    st.judgeY = m.judgeY;
  });

  S.Rhythm = { picker, start, stop, press, get state(){ return st; } };
})();
