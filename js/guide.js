/* ==========================================================
   首访引导 · 三步说明
   只在第一次打开时出现，localStorage: jyw_guide_v1
   ========================================================== */

(function(){
  const S = window.JYW;
  const KEY = 'jyw_guide_v1';

  const STEPS = [
    {
      no: '01',
      t: '这里是五间训练室',
      d: '没有先后顺序，也没有关卡。想练哪间就进哪间，五间随时开着。',
      h: '闻声识曲 · 歌词接句 · 应援打call · 歌词复原 · 安可场'
    },
    {
      no: '02',
      t: '每首歌有五颗星',
      d: '同一首歌在五个训练室里各有一颗星位。拿到 S 就点亮，共 100 颗。',
      h: '图鉴里能看到每首歌五个模式的进度'
    },
    {
      no: '03',
      t: '不必从第一首开始',
      d: '选曲页可以指定练哪一首，也可以随机。挑喜欢的先练，不熟的慢慢补。',
      h: '音游用 D F J K 四个键，手机点下方大键'
    }
  ];

  let idx = 0;

  function done(){
    try{ localStorage.setItem(KEY, '1'); }catch(e){}
    const el = document.getElementById('guide');
    if (el) el.hidden = true;
  }

  function paint(){
    const st = STEPS[idx];
    const el = document.getElementById('guide');
    if (!el) return;

    el.querySelector('#guideNo').textContent = st.no;
    el.querySelector('#guideTitle').textContent = st.t;
    el.querySelector('#guideDesc').textContent = st.d;
    el.querySelector('#guideHint').textContent = st.h;

    el.querySelectorAll('.guide-dots i').forEach((d, i) => {
      d.classList.toggle('on', i === idx);
    });
    el.querySelector('#guideNext').textContent =
      idx === STEPS.length - 1 ? '开始特训' : '下一步';
  }

  function next(){
    S.Audio.sfx('tap');
    idx++;
    if (idx >= STEPS.length) return done();
    paint();
  }

  function open(force){
    if (!force){
      try{ if (localStorage.getItem(KEY)) return; }catch(e){}
    }
    idx = 0;
    const el = document.getElementById('guide');
    if (!el) return;
    el.hidden = false;
    paint();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('guide');
    if (!el) return;

    el.querySelector('#guideNext').addEventListener('click', next);
    el.querySelector('#guideSkip').addEventListener('click', () => { S.Audio.sfx('tap'); done(); });

    // 主页标题旁的小问号可重看
    const again = document.getElementById('guideAgain');
    if (again) again.addEventListener('click', () => open(true));

    setTimeout(() => open(false), 420);
  });

  S.Guide = { open, reset(){ try{ localStorage.removeItem(KEY); }catch(e){} } };
})();
