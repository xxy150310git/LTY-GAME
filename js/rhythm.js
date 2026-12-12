/* ==========================================================
   ③ 应援打call —— 四轨下落音游（逐字谱 · 参考开源音游）
   ------------------------------------------------------------
   谱面参考 osu!mania / Phira(RPE) 的做法：
   · 音符分 Tap（type 1）与 Hold 长条（type 2，startTime→endTime）
     —— 旋律中的长音（简谱 "-"）生成 Hold，按住到尾判定
   · 谱面是数据：歌词是用户内容，可在选曲页「词」里粘贴全曲歌词
     （每行一句），生成全曲逐字谱，存本地、可导出 JSON 分享
   · 分段变奏：第二遍镜像、第三遍加重音双押，避免循环单调
   · 伴奏与谱面共用 AudioContext 时钟预调度，逐拍对齐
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

  /* ---------- 歌词来源 ---------- */

  const LYRIC_STRIP = /[\s，。！？、'"「」『』：；…·—\-.!?~,(（)）]/g;

  // 返回 [{chars:[字...], line:'原句'}]，优先用户自定义全曲歌词
  function lyricLines(song){
    const text = S.Lyrics ? S.Lyrics.get(song.id) : null;
    const src = text || (song.lines || []).join('\n');
    return src.split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => ({ line: l, chars: l.replace(LYRIC_STRIP, '').split('') }))
      .filter(x => x.chars.length);
  }

  /* ---------- 谱面生成 ---------- */

  function buildChart(song){
    const m = S.MELODIES[song.id];
    if (!m) return null;

    const raw = S.Audio.parseJianpu(m.jp);
    if (!raw.length) return null;

    const lines = lyricLines(song);
    if (!lines.length) return null;

    const spb = 60 / m.bpm;
    const loopLen = Math.max(...raw.map(n => n.beat + n.dur));
    const midis = raw.map(n => n.midi);
    const lo = Math.min(...midis);
    const span = Math.max(1, Math.max(...midis) - lo);

    const custom = !!(S.Lyrics && S.Lyrics.has(song.id));
    const allChars = [];
    lines.forEach((ln, li) => ln.chars.forEach(ch => allChars.push({ ch, li })));

    // 循环遍数：内置片段控制在 30 秒附近；全曲歌词放开到最多 12 遍
    const targetBeats = 30 * m.bpm / 60;
    const needRepeat = Math.ceil(allChars.length / raw.length);
    const REPEAT = Math.max(1, Math.min(custom ? 12 : 5, needRepeat,
      custom ? 12 : Math.max(2, Math.floor(targetBeats / loopLen))));

    const cap = REPEAT * raw.length;
    const use = allChars.slice(0, cap);

    const chart = [];
    let prevLane = -1;

    use.forEach((item, i) => {
      const n = raw[i % raw.length];
      const r = Math.floor(i / raw.length);
      const base = n.beat + r * loopLen;

      // 音高 → 轨道：整曲音域四等分
      let lane = Math.round((n.midi - lo) / span * 3);
      lane = Math.max(0, Math.min(3, lane));

      // 分段变奏：奇数遍镜像，避免重复感
      if (r % 2 === 1) lane = 3 - lane;

      // 同轨避让：窄音区连走时跳到对侧
      const prevN = chart[chart.length - 1];
      if (lane === prevLane && prevN && base - prevN.beat < 1.8){
        lane = (lane + 2) % 4;
      }
      prevLane = lane;

      // 长音（简谱 "-"，dur>=2）→ Hold 长条（Phira type 2）
      const note = {
        beat: base, lane, midi: n.midi, ch: item.ch,
        li: item.li, kind: n.dur >= 2 ? 'hold' : 'tap',
        durBeat: n.dur >= 2 ? n.dur - 1 : 0
      };
      note.endTime = (base + note.durBeat) * spb * 1000;
      chart.push(note);

      // 第三遍起（r % 3 === 2）小节首拍加重音双押 —— 谱面高潮段
      if (r % 3 === 2 && n.beat % 4 === 0 && note.kind === 'tap'){
        chart.push({
          beat: base, lane: (lane + 2) % 4, midi: n.midi + 7,
          kind: 'accent', li: item.li
        });
      }
    });

    chart.sort((a, b) => a.beat - b.beat || a.lane - b.lane);
    chart.forEach(c => { c.time = c.beat * spb * 1000; });
    return {
      notes: chart, bpm: m.bpm, spb, jp: m.jp,
      repeat: REPEAT, loopLen, lines, custom
    };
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
      el.className = 'rnote' + (c.kind === 'hold' ? ' holdhead' : '') + (c.kind === 'accent' ? ' accent' : '');
      if (c.ch) el.textContent = c.ch;
      el.dataset.i = i;
      el.dataset.lane = c.lane;
      el.style.left = (c.lane * laneW + 4) + '%';
      el.style.right = ((3 - c.lane) * laneW + 4) + '%';
      el.style.transform = 'translateY(-60px)';
      c.el = el;
      box.appendChild(el);

      // Hold 长条的尾条（细一些，从头部向上延伸）
      if (c.kind === 'hold'){
        const tail = document.createElement('div');
        tail.className = 'rhold';
        tail.style.left = (c.lane * laneW + 22) + '%';
        tail.style.right = ((3 - c.lane) * laneW + 22) + '%';
        c.tailEl = tail;
        box.appendChild(tail);
      }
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
        c.el.style.transform = 'translateY(' + (st.judgeY + 14) + 'px)';
        c.el.classList.add('missed');
      }
      if (c.tailEl) c.tailEl.classList.add('missed');
    } else {
      st.combo++;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.score += SCORE[kind] + Math.min(st.combo, 40) * 2;
      if (c.el){
        c.el.classList.add('hit-' + kind);
        c.el.style.transform = 'translateY(' + (st.judgeY - 6) + 'px)';
      }
      S.Audio.tone(S.Audio.midiToFreq(c.midi + 12), 0, 0.09, {
        type: 'triangle', gain: kind === 'perfect' ? 0.14 : 0.1
      });
      popJudge(kind);
    }
    hud();
  }

  // Hold 尾部松手判定：按满 → PERFECT bonus；提前松 → GOOD
  function holdRelease(c){
    if (!c || !c.holding) return;
    c.holding = false;
    const el = performance.now() - st.startAt;
    if (c.judge === 'miss') return;
    if (c.tailEl){
      c.tailEl.classList.add('done');
      c.tailEl.style.transform = 'translateY(' + st.judgeY + 'px)';
    }
    if (el >= c.endTime - st.win.good){
      st.combo++;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      st.score += 180 + Math.min(st.combo, 40);
      popJudge('perfect');
    } else {
      st.combo++;
      st.score += 80;
      popJudge('good');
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

  /* ---------- Karaoke 当前行 ---------- */

  let karaokeTimer = 0;
  function updateKaraoke(){
    if (!st || st.ended) return;
    const el = performance.now() - st.startAt;
    let best = null, bestD = Infinity;
    st.chart.forEach(c => {
      if (c.done || c.li == null) return;
      const d = Math.abs(c.time - el);
      if (d < bestD){ bestD = d; best = c; }
    });
    const box = $('#rhythmLyric');
    if (box){
      if (best && bestD < 4000){
        if (box.dataset.li !== String(best.li)){
          box.dataset.li = String(best.li);
          box.textContent = st.lines[best.li].line;
        }
        box.classList.add('show');
      } else {
        box.classList.remove('show');
      }
    }
  }

  /* ---------- 主循环 ---------- */

  function loop(){
    if (!st || st.ended) return;

    const el = performance.now() - st.startAt;
    const { judgeY } = st;
    const travel = st.travel;

    st.chart.forEach(c => {
      if (c.done){
        if (c.el && c.judge){
          c.fade = (c.fade || 0) + 16;
          if (c.fade > 300 && c.kind !== 'hold'){
            c.el.style.display = 'none';
          } else {
            const base = c.judge === 'miss' ? 0.5 : 1;
            c.el.style.opacity = String(base * (1 - Math.min(1, c.fade / 300)));
          }
        }
        if (c.tailEl && c.tailEl.classList.contains('done')){
          c.tailFade = (c.tailFade || 0) + 16;
          if (c.tailFade > 300) c.tailEl.style.display = 'none';
          else c.tailEl.style.opacity = String(1 - c.tailFade / 300);
        }
        return;
      }

      const y = judgeY * (1 - (c.time - el) / travel);
      if (c.el){
        c.el.style.transform = 'translateY(' + y.toFixed(1) + 'px)';
      }

      // Hold 长条：尾端在上、头端在下
      if (c.kind === 'hold' && c.tailEl){
        const yTail = judgeY * (1 - (c.endTime - el) / travel);
        const len = Math.max(0, y - yTail);
        c.tailEl.style.height = len.toFixed(1) + 'px';
        c.tailEl.style.transform = 'translateY(' + yTail.toFixed(1) + 'px)';
        // 按住时头部钉在判定线上，尾条继续下落
        if (c.holding){
          c.el.style.transform = 'translateY(' + (judgeY - 6) + 'px)';
        }
        // 按住状态到点自动完成
        if (c.holding && el >= c.endTime) holdRelease(c);
      }

      if (el - c.time > st.win.miss && !c.holding) judge(c, 'miss');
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
      if (c.done || c.lane !== lane || c.holding) return;
      const d = Math.abs(c.time - el);
      if (d < bestD){ bestD = d; best = c; }
    });

    if (best && bestD <= st.win.miss){
      const kind = bestD <= st.win.perfect ? 'perfect'
                 : bestD <= st.win.great   ? 'great'
                 : 'good';
      judge(best, kind);
      if (best.kind === 'hold'){
        best.holding = true;           // 头命中，进入长按状态
        best.el.classList.add('holding');
      }
    } else {
      S.Audio.tone(S.Audio.midiToFreq(48), 0, 0.05, { type: 'sine', gain: 0.05 });
    }
  }

  function release(lane){
    if (!st || st.ended) return;
    st.chart.forEach(c => {
      if (c.holding && c.lane === lane) holdRelease(c);
    });
  }

  /* ---------- 伴奏 ---------- */

  const BG_LEAD = 0.06;

  function startBg(chart){
    const m = S.MELODIES[st.song.id];
    if (!m) return;
    const last = st.chart[st.chart.length - 1];
    const needMs = last.time + 1500;
    const loopMs = chart.loopLen * chart.spb * 1000;
    const loops = Math.max(1, Math.min(24, Math.ceil(needMs / loopMs)));

    const bg = S.Audio.scheduleMelody(m.jp, m.bpm, {
      delay: 2.6 - BG_LEAD,
      loops, gain: 0.06, type: 'sine'
    });
    if (bg) st.startAt = bg.perfStart + 2600;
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

    const stage = $('#rhythmStage');
    stage.classList.remove('picking');
    const oldPick = stage.querySelector('.rpick, .reditor');
    if (oldPick) oldPick.remove();

    const { judgeY } = metrics();
    const last = chart.notes[chart.notes.length - 1];

    st = {
      song, token,
      chart: chart.notes,
      lines: chart.lines,
      total: chart.notes.length,
      startAt: performance.now() + 2600,
      travel: d.travel,
      win: d.win,
      judgeY,
      endAt: 2600 + last.time + Math.max(1400, (last.endTime || last.time) - last.time + 900),
      score: 0, combo: 0, maxCombo: 0,
      counts: { perfect: 0, great: 0, good: 0, miss: 0 },
      live: false, ended: false, raf: 0
    };

    $('#rSong').textContent = song.title;
    $('#rDiff').textContent = d.name;
    $('#rStep').textContent = (chart.custom ? '全曲' : '片段') + ' · 共 ' + st.total + ' 字';
    $('#rhythmHint').textContent = LABELS.join('  ');
    const lb = $('#rhythmLyric');
    if (lb){ lb.textContent = ''; delete lb.dataset.li; }
    mountNotes(chart.notes);
    hud();

    startBg(chart);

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
      karaokeTimer = setInterval(updateKaraoke, 250);
    }, 2600);
  }

  function settle(){
    if (!st || st.ended) return;
    st.ended = true;
    cancelAnimationFrame(st.raf);
    clearInterval(karaokeTimer);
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
    clearInterval(karaokeTimer);
    S.Audio.stopAll();
    st = null;
  }

  /* ---------- 歌词编辑器 ---------- */

  function editor(song){
    S.Router.show('rhythm');
    const stage = $('#rhythmStage');
    stage.classList.add('picking');
    $('#rhythmNotes').innerHTML = '';
    const old = stage.querySelector('.rpick, .reditor');
    if (old) old.remove();

    const wrap = document.createElement('div');
    wrap.className = 'reditor';
    wrap.innerHTML =
      '<h3>' + song.title + ' · 歌词</h3>' +
      '<p class="reditor-tip">每行一句，想打全曲就把整首歌词贴进来（空行自动忽略）。' +
      '保存在本机，可导出 JSON 分享给其他锦依卫。旋律长音处会出现长按（Hold）长条。</p>' +
      '<textarea class="reditor-ta" spellcheck="false" placeholder="第一行歌词&#10;第二行歌词&#10;……"></textarea>' +
      '<div class="reditor-bar">' +
      '<button class="rbtn save">保存开打</button>' +
      '<button class="rbtn clear">清除</button>' +
      '<button class="rbtn exp">导出</button>' +
      '<button class="rbtn imp">导入</button>' +
      '<button class="rbtn back">返回</button>' +
      '</div>' +
      '<input type="file" accept=".json,application/json" class="reditor-file" hidden>';

    const ta = wrap.querySelector('.reditor-ta');
    ta.value = (S.Lyrics && S.Lyrics.get(song.id)) || (song.lines || []).join('\n');

    wrap.querySelector('.save').addEventListener('click', () => {
      const has = S.Lyrics.set(song.id, ta.value);
      S.Audio.sfx('tap');
      if (has) start(song, diffKey); else picker();
    });
    wrap.querySelector('.clear').addEventListener('click', () => {
      S.Lyrics.set(song.id, '');
      ta.value = (song.lines || []).join('\n');
      S.Audio.sfx('tap');
    });
    wrap.querySelector('.exp').addEventListener('click', () => {
      const blob = new Blob([S.Lyrics.export()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'jinyiwei-lyrics.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    wrap.querySelector('.imp').addEventListener('click', () => {
      wrap.querySelector('.reditor-file').click();
    });
    wrap.querySelector('.reditor-file').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          const n = S.Lyrics.import(fr.result);
          ta.value = S.Lyrics.get(song.id) || ta.value;
          S.Audio.sfx('correct');
          wrap.querySelector('.reditor-tip').textContent = '已导入 ' + n + ' 首歌词 ✓';
        } catch(err){
          S.Audio.sfx('wrong');
          wrap.querySelector('.reditor-tip').textContent = '导入失败：' + err.message;
        }
      };
      fr.readAsText(f);
    });
    wrap.querySelector('.back').addEventListener('click', () => picker());

    stage.appendChild(wrap);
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
    const lb = $('#rhythmLyric');
    if (lb) lb.classList.remove('show');

    const stage = $('#rhythmStage');
    stage.classList.add('picking');
    $('#rhythmNotes').innerHTML = '';
    const old = stage.querySelector('.rpick, .reditor');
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

    if (S.Lyrics && S.Lyrics.count()){
      const tip = document.createElement('p');
      tip.className = 'rpick-tip';
      tip.textContent = '已有 ' + S.Lyrics.count() + ' 首自定义全曲歌词（曲目卡上的「词」可编辑）';
      wrap.appendChild(tip);
    }

    // 曲目网格
    const grid = document.createElement('div');
    grid.className = 'rpick-grid';
    S.SONGS.forEach(s => {
      const b = document.createElement('button');
      b.className = 'rsong';
      b.style.setProperty('--h', s.hue);
      const mark = S.Save.get(s.id, 'rhythm');
      const hasLyric = S.Lyrics && S.Lyrics.has(s.id);
      b.innerHTML = '<b>' + s.title + '</b><span>' + s.year + '</span>' +
                    (hasLyric ? '<em class="full">全曲</em>' : '') +
                    (mark ? '<em class="m-' + mark + '">' + mark + '</em>' : '');
      b.addEventListener('click', () => { S.Audio.sfx('tap'); start(s, diffKey); });

      // 「词」按钮：打开歌词编辑器
      const edit = document.createElement('i');
      edit.className = 'rsong-lyric';
      edit.textContent = '词';
      edit.title = '编辑歌词（全曲逐字谱）';
      edit.addEventListener('click', ev => {
        ev.stopPropagation();
        S.Audio.sfx('tap');
        editor(s);
      });
      b.appendChild(edit);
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
    if (i > -1 && !e.repeat){ e.preventDefault(); press(i); }
  });
  document.addEventListener('keyup', e => {
    const v = document.getElementById('view-rhythm');
    if (!v || !v.classList.contains('is-active')) return;
    const i = KEYS.indexOf(e.key.toLowerCase());
    if (i > -1) release(i);
  });

  document.addEventListener('DOMContentLoaded', () => {
    const back = document.getElementById('rhythmBack');
    if (back) back.addEventListener('click', () => { stop(); S.Router.show('home'); });

    [0, 1, 2, 3].forEach(i => {
      const k = document.getElementById('rKey' + i);
      if (!k) return;
      k.addEventListener('pointerdown', ev => { ev.preventDefault(); press(i); });
      k.addEventListener('pointerup',   ev => { ev.preventDefault(); release(i); });
      k.addEventListener('pointercancel', () => release(i));
      k.addEventListener('pointerleave', () => release(i));
    });
  });

  window.addEventListener('resize', () => {
    if (!st || st.ended) return;
    const m = metrics();
    st.judgeY = m.judgeY;
  });

  S.Rhythm = { picker, start, stop, press, release, editor, get state(){ return st; } };
})();
