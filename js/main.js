/* ==========================================================
   主控 · 路由 / 主页 / 图鉴 / 结算 / 背景
   ========================================================== */

(function(){
  const S = window.JYW;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  /* ---------- 图标 ---------- */
  const ICONS = {
    ear: '<svg viewBox="0 0 48 48" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 29v-6a11 11 0 0 1 22 0v6"/><rect x="9" y="26" width="8" height="13" rx="4"/><rect x="31" y="26" width="8" height="13" rx="4"/><path d="M20 15.5c1.6-1.6 4-2 5.6-1"/></svg>',
    quote: '<svg viewBox="0 0 48 48" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M17 31c-4.2 0-6.6-3-6.6-7.2 0-6 4.2-10.2 10.4-11.4"/><path d="M17 31v-8h-5"/><path d="M36 31c-4.2 0-6.6-3-6.6-7.2 0-6 4.2-10.2 10.4-11.4"/><path d="M36 31v-8h-5"/></svg>',
    beat: '<svg viewBox="0 0 48 48" fill="none" stroke-width="1.8" stroke-linecap="round"><rect x="19" y="7" width="8" height="27" rx="4" transform="rotate(14 23 20)"/><path d="M23 36l-3 7"/><path d="M10 20l3 1M36 14l3-1"/></svg>',
    sort: '<svg viewBox="0 0 48 48" fill="none" stroke-width="1.8" stroke-linecap="round"><path d="M10 15h28M10 24h19M10 33h10"/><path d="M33 29v10M33 39l-3.5-3.5M33 39l3.5-3.5"/></svg>',
    star: '<svg viewBox="0 0 48 48" fill="none" stroke-width="1.8" stroke-linejoin="round"><path d="M24 8l4.8 10.2 11 1.5-8 7.6 2 10.9L24 33.1 14.2 38.2l2-10.9-8-7.6 11-1.5z"/></svg>'
  };

  /* ---------- 路由 ---------- */
  const Router = {
    show(id){
      $$('.view').forEach(v => v.classList.toggle('is-active', v.id === 'view-' + id));
      // 答题/复原页为纵向撑满布局，需去掉 APP 底部留白以免溢出
      document.getElementById('app')
        .classList.toggle('is-playing', id === 'quiz' || id === 'order');
      if (id === 'home') renderModes();
      if (id === 'gallery') renderGallery();
      window.scrollTo(0, 0);
      syncStar();
    }
  };
  S.Router = Router;
  S.syncStar = syncStar;

  let cloudTimer = 0;
  function syncStar(){
    const n = S.Save.stars();
    const el = document.getElementById('starCount');
    if (el) el.textContent = n;
    const g = document.getElementById('galleryStat');
    if (g) g.textContent = '已点亮 ' + n + ' / 100 星';

    // 星数变化后延迟上报，避免连续写档时反复请求
    if (S.Cloud && S.Cloud.status().configured &&
        !(S.Settings && S.Settings.pref && S.Settings.pref.cloud === false)){
      clearTimeout(cloudTimer);
      cloudTimer = setTimeout(() => {
        S.Cloud.sync(true).then(r => {
          if (r.ok) S.Cloud.reportStars(S.Save.stars());
        });
      }, 1200);
    }
  }

  /* ---------- 主页卡片 ---------- */
  function renderModes(){
    const grid = document.getElementById('modeGrid');
    if (!grid) return;
    grid.innerHTML = '';
    S.MODES.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'mode-card'
        + (i === 4 ? ' wide' : '')
        + (m.ready ? '' : ' soon');
      b.innerHTML =
        '<span class="mode-no">' + m.no + '</span>' +
        '<span class="mode-icon">' + (ICONS[m.icon] || '') + '</span>' +
        '<span class="mode-name">' + m.name + '</span>' +
        '<span class="mode-desc">' + m.desc + '</span>' +
        '<span class="mode-foot">' +
          '<span class="stars">★ ' + S.Save.modeStars(m.id) + ' / 20</span>' +
          '<span class="' + (m.ready ? '' : 'badge-soon') + '">' +
            (m.ready ? '进入 →' : '待开放') +
          '</span>' +
        '</span>';
      b.addEventListener('click', () => enter(m));
      grid.appendChild(b);
    });
  }

  function enter(m){
    S.Audio.sfx('tap');
    if (m.id === 'guess')      return S.Quiz.picker();
    if (m.id === 'lyric')      return S.Quiz.start('lyric');
    if (m.id === 'order')      return S.Order.start();
    if (m.id === 'rhythm')     return S.Rhythm.picker();
    if (m.id === 'encore')     return S.Encore.start();
  }

  /* ---------- 图鉴 ---------- */
  function renderGallery(){
    const grid = document.getElementById('cardGrid');
    if (!grid) return;
    grid.innerHTML = '';
    S.SONGS.forEach(s => {
      const card = document.createElement('div');
      card.className = 'song-card';
      card.style.setProperty('--h', s.hue);

      const marks = S.MODES.map(m => {
        const g = S.Save.get(s.id, m.id);
        const cls = g === 'S' ? 's' : (g === 'A' ? 'filled' : '');
        return '<i class="' + cls + '"></i>';
      }).join('');

      card.innerHTML =
        '<div class="yr">' + s.year + '</div>' +
        '<h3>' + s.title + '</h3>' +
        '<div class="by">' + s.by + '</div>' +
        '<p class="quote">' + s.quote + '</p>' +
        '<div class="marks">' + marks + '</div>' +
        (s.trilogy ? '<span class="tril">三部曲 ' + '①②③'[s.trilogy - 1] + '</span>' : '');

      grid.appendChild(card);
    });
    syncStar();
  }

  /* ---------- 结算 ---------- */
  const Result = {
    show(o){
      const ov = document.getElementById('overlay');
      const grade = document.getElementById('grade');
      grade.textContent = o.grade;
      grade.className = 'grade g-' + o.grade;
      document.getElementById('sheetTitle').textContent = o.title;
      document.getElementById('sheetDesc').textContent = o.desc;
      document.getElementById('stCorrect').textContent = o.correct;
      document.getElementById('stScore').textContent = o.score;
      document.getElementById('stCombo').textContent = o.combo;

      /* 判定明细：音游传 counts，其他模式隐藏 */
      const det = document.getElementById('sheetDetail');
      if (o.counts){
        const order = [
          ['perfect', 'PERFECT'], ['great', 'GREAT'],
          ['good', 'GOOD'], ['miss', 'MISS']
        ];
        det.innerHTML = order.map(([k, label]) =>
          '<div class="det-item ' + k + '">' +
            '<b>' + (o.counts[k] || 0) + '</b>' +
            '<span>' + label + '</span>' +
          '</div>'
        ).join('');
        det.hidden = false;
      } else {
        det.hidden = true;
        det.innerHTML = '';
      }

      const again = document.getElementById('btnAgain');
      const home  = document.getElementById('btnHome');

      again.onclick = () => {
        ov.hidden = true;
        S.Audio.sfx('tap');
        if (o.onAgain) o.onAgain();
      };
      home.onclick = () => {
        ov.hidden = true;
        S.Audio.sfx('tap');
        Router.show('home');
      };

      ov.hidden = false;
      syncStar();
    }
  };
  S.Result = Result;

  /* ---------- 背景荧光棒 ---------- */
  function buildSticks(){
    const box = document.getElementById('sticks');
    if (!box) return;
    const n = window.innerWidth < 700 ? 42 : 78;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < n; i++){
      const s = document.createElement('i');
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.height = (16 + Math.random() * 34).toFixed(1) + 'vh';
      s.style.opacity = (0.1 + Math.random() * 0.34).toFixed(2);
      s.style.animationDelay = (-Math.random() * 6).toFixed(2) + 's';
      s.style.animationDuration = (3.6 + Math.random() * 3.4).toFixed(2) + 's';
      if (Math.random() > 0.86) s.style.background =
        'linear-gradient(to top, rgba(127,227,212,0), rgba(127,227,212,.8) 45%, rgba(200,255,246,.2))';
      frag.appendChild(s);
    }
    box.appendChild(frag);
  }

  /* ---------- 天钿 ---------- */
  function initTian(){
    const line = document.getElementById('tianLine');
    const btn = document.getElementById('tianNext');
    if (!line) return;
    let i = 0;
    const say = () => {
      i = (i + 1) % S.TIAN_MOODS.length;
      line.style.opacity = 0;
      setTimeout(() => {
        line.textContent = S.TIAN_MOODS[i];
        line.style.transition = 'opacity .3s';
        line.style.opacity = 1;
      }, 160);
      S.Audio.sfx('tap');
    };
    line.style.transition = 'opacity .3s';
    if (btn) btn.addEventListener('click', say);
  }

  /* ---------- 启动 ---------- */
  function init(){
    S.Save.load();
    buildSticks();
    renderModes();
    syncStar();
    initTian();

    // 顶栏
    document.getElementById('starChip').addEventListener('click', () => Router.show('gallery'));
    document.getElementById('galleryBtn').addEventListener('click', () => Router.show('gallery'));
    document.getElementById('galleryBack').addEventListener('click', () => Router.show('home'));

    // 启动时静默拉一次云端进度（失败就纯本地，不打扰玩家）
    if (S.Cloud){
      if (S.Cloud.status().configured){
        S.Cloud.setBadge('syncing');
        S.Cloud.sync(true).then(r => {
          if (r && r.ok){
            syncStar();          // 云端可能补回了本机没有的记录
            if (S.Settings && S.Settings.refreshCloud) S.Settings.refreshCloud();
          }
        });
      } else {
        S.Cloud.setBadge('idle');
      }
    }

    // 答题返回
    document.getElementById('quizBack').addEventListener('click', () => {
      S.Quiz.abort();
      Router.show('home');
    });
    document.getElementById('soonBack').addEventListener('click', () => Router.show('home'));

    // 全局解锁音频（首次交互）
    const unlock = () => {
      S.Audio.ensure();
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
    };
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);

    // 视差（关闭动效时跳过，省电也省性能）
    window.addEventListener('pointermove', e => {
      if (S.Settings && S.Settings.pref && !S.Settings.pref.motion) return;
      const x = (e.clientX / window.innerWidth - 0.5);
      const y = (e.clientY / window.innerHeight - 0.5);
      document.querySelectorAll('.aurora-a').forEach(el => {
        el.style.transform = 'translate3d(' + (x * 22) + 'px,' + (y * 22) + 'px,0)';
      });
      document.querySelectorAll('.aurora-b').forEach(el => {
        el.style.transform = 'translate3d(' + (-x * 26) + 'px,' + (-y * 26) + 'px,0)';
      });
    }, { passive: true });

    // 版权提示（首次）
    try{
      if (!localStorage.getItem('jyw_notice')){
        localStorage.setItem('jyw_notice', '1');
      }
    }catch(e){}

    /* ---------- 全局键盘快捷键 ---------- */
    document.addEventListener('keydown', e => {
      const active = document.querySelector('.view.is-active');
      const id = active ? active.id : '';
      const inSheet = (document.getElementById('overlay') && !document.getElementById('overlay').hidden)
                   || (document.getElementById('settingSheet') && !document.getElementById('settingSheet').hidden)
                   || (document.getElementById('guide') && !document.getElementById('guide').hidden);

      // Esc：从任意训练室回大厅
      if (e.key === 'Escape' && !inSheet && id !== 'view-home'){
        e.preventDefault();
        if (S.Quiz) S.Quiz.abort();
        if (S.Rhythm) S.Rhythm.stop();
        if (S.Encore) S.Encore.abort();
        Router.show('home');
        return;
      }

      // 主页数字键 1-5 进对应训练室
      if (id === 'view-home' && !inSheet && /^[1-5]$/.test(e.key)){
        const cards = document.querySelectorAll('#modeGrid > *');
        const card = cards[parseInt(e.key, 10) - 1];
        if (card){ e.preventDefault(); card.click(); }
      }

      // 图鉴里按 g 切换
      if (e.key === 'g' && !inSheet && (id === 'view-home' || id === 'view-gallery')){
        e.preventDefault();
        Router.show(id === 'view-gallery' ? 'home' : 'gallery');
      }
    });

    // 跳转链接
    const skip = document.getElementById('skipLink');
    if (skip){
      skip.addEventListener('click', e => {
        e.preventDefault();
        const main = document.getElementById('stage');
        if (main){ main.setAttribute('tabindex', '-1'); main.focus(); }
      });
    }
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
