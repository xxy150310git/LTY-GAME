/* ==========================================================
   排行榜 · 总星数榜
   ------------------------------------------------------------
   只展示昵称与星数，不收集其他信息。
   未配置 Supabase 或离线时给出明确提示，而不是空白。
   ========================================================== */

(function(){
  const S = window.JYW;
  const $ = s => document.querySelector(s);

  let loading = false;

  function renderRows(rows){
    const list = $('#rankList');
    if (!list) return;
    list.innerHTML = '';

    if (!rows || !rows.length){
      list.innerHTML =
        '<p class="rank-empty">还没有人上榜 —— 点亮第一颗星就会出现在这里。</p>';
      return;
    }

    const myUid = S.Cloud ? S.Cloud.getUid() : null;

    rows.slice(0, 30).forEach((r, i) => {
      const el = document.createElement('div');
      el.className = 'rank-row' + (r.uid === myUid ? ' me' : '');
      if (i < 3) el.classList.add('top' + (i + 1));

      const no = document.createElement('span');
      no.className = 'rank-no';
      no.textContent = i + 1;

      const nick = document.createElement('span');
      nick.className = 'rank-nick';
      nick.textContent = r.nick || '匿名锦依卫';

      const bar = document.createElement('span');
      bar.className = 'rank-bar';
      const fill = document.createElement('i');
      fill.style.width = Math.max(2, Math.min(100, (r.stars / 100) * 100)) + '%';
      bar.appendChild(fill);

      const num = document.createElement('span');
      num.className = 'rank-num';
      num.innerHTML = '<b>' + r.stars + '</b><em>星</em>';

      el.appendChild(no);
      el.appendChild(nick);
      el.appendChild(bar);
      el.appendChild(num);
      list.appendChild(el);
    });
  }

  async function load(){
    if (loading) return;
    loading = true;

    const stat = $('#rankStat');
    const me = $('#rankMe');
    const nickInput = $('#rankNick');

    if (!S.Cloud || !S.Cloud.status().configured){
      if (stat) stat.textContent = '当前为本地模式';
      if (me) me.hidden = true;
      $('#rankList').innerHTML =
        '<div class="rank-empty">' +
          '<div class="rank-empty-icon">☁</div>' +
          '<p>这一版是离线模式，进度只存在本机。</p>' +
          '<p class="rank-empty-sub">云端排行榜还没接通 —— 等正式上线后，你的星数会自动出现在这里。</p>' +
        '</div>';
      loading = false;
      return;
    }

    if (stat) stat.textContent = '加载中…';
    if (me){
      me.hidden = false;
      if (nickInput) nickInput.value = S.Cloud.getNick();
    }

    // 先把自己的成绩推上去，再拉榜
    await S.Cloud.reportStars(S.Save.stars());

    const r = await S.Cloud.leaderboard(30);
    if (r.ok){
      if (stat) stat.textContent = '共 ' + r.rows.length + ' 位锦依卫';
      renderRows(r.rows);
    } else {
      if (stat) stat.textContent = '暂时连不上';
      $('#rankList').innerHTML =
        '<div class="rank-empty">' +
          '<div class="rank-empty-icon">⚠</div>' +
          '<p>拿不到榜单数据。</p>' +
          '<p class="rank-empty-sub">可能是网络问题。你的进度已经存在本机，不会丢 —— 稍后重试即可。</p>' +
        '</div>';
    }
    loading = false;
  }

  function open(){
    S.Router.show('rank');
    load();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('rankBtn');
    if (btn) btn.addEventListener('click', () => { S.Audio.sfx('tap'); open(); });

    const back = document.getElementById('rankBack');
    if (back) back.addEventListener('click', () => S.Router.show('home'));

    const save = document.getElementById('rankSave');
    if (save){
      save.addEventListener('click', async () => {
        const v = S.Cloud.setNick(document.getElementById('rankNick').value);
        S.Audio.sfx('correct');
        save.textContent = v ? '已保存' : '已清空';
        if (v) await S.Cloud.reportStars(S.Save.stars());
        setTimeout(() => { save.textContent = '保存'; load(); }, 700);
      });
    }
  });

  S.Rank = { open, load };
})();
