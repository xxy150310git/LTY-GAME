/* ==========================================================
   曲目选择器（通用）
   ------------------------------------------------------------
   给「闻声识曲 / 歌词接句 / 歌词复原」提供按曲目练习的入口，
   而不是只能随机抽。
   ========================================================== */

(function(){
  const S = window.JYW;

  /**
   * @param {Object} o
   * @param {string} o.title    面板标题
   * @param {string} o.mode     模式 id（用于显示星标）
   * @param {Function} o.onPick 选中回调，收到 song
   * @param {Function} o.onRandom 随机按钮回调（可选）
   * @param {HTMLElement} o.mount 挂载容器
   */
  let lastMount = null;    // 上一次的挂载点，切换时清掉残留

  function open(o){
    const mount = o.mount;

    // 上一次可能挂在别的容器里（比如从复原页跳到识曲），先清掉那份残余
    if (lastMount && lastMount !== mount){
      lastMount.innerHTML = '';
    }
    lastMount = mount;

    mount.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'spick';

    const head = document.createElement('div');
    head.className = 'spick-head';
    head.innerHTML =
      '<p class="spick-title">' + o.title + '</p>' +
      '<p class="spick-sub">点一首直接开练，不认识的先随机</p>';
    wrap.appendChild(head);

    if (o.onRandom){
      const rb = document.createElement('button');
      rb.className = 'spick-random';
      rb.innerHTML = '<b>随机来一首</b><span>从 20 首里抽</span>';
      rb.addEventListener('click', () => { S.Audio.sfx('tap'); o.onRandom(); });
      wrap.appendChild(rb);
    }

    const grid = document.createElement('div');
    grid.className = 'spick-grid';
    S.SONGS.forEach(s => {
      const b = document.createElement('button');
      b.className = 'spick-item';
      b.style.setProperty('--h', s.hue);

      const g = S.Save.get(s.id, o.mode);
      const lit = S.Save.lit(g);

      b.innerHTML =
        '<span class="si-title">' + s.title + '</span>' +
        '<span class="si-meta">' + s.year + ' · ' + s.by + '</span>' +
        (g ? '<em class="si-mark m-' + g + '">' + g + '</em>' : '<em class="si-mark none">·</em>');

      if (lit) b.classList.add('lit');
      b.addEventListener('click', () => { S.Audio.sfx('tap'); o.onPick(s); });
      grid.appendChild(b);
    });
    wrap.appendChild(grid);

    mount.appendChild(wrap);
  }

  S.SongPicker = { open };
})();
