/* ==========================================================
   ④ 歌词复原 —— 点两句交换位置
   ========================================================== */

(function(){
  const S = window.JYW;
  const $ = s => document.querySelector(s);

  let song = null;
  let slots = [];      // 当前排列（句子字符串数组）
  let sel = -1;        // 选中的槽位
  let busy = false;

  const rnd = a => a[Math.floor(Math.random() * a.length)];

  function shuffledDiff(n, original){
    let arr;
    let guard = 0;
    do {
      arr = original.slice();
      for (let i = arr.length - 1; i > 0; i--){
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    } while (arr.join('|') === original.join('|') && guard++ < 40);
    return arr;
  }

  function render(){
    const list = $('#orderList');
    list.innerHTML = '';
    slots.forEach((text, i) => {
      const b = document.createElement('button');
      b.className = 'order-item' + (i === sel ? ' sel' : '');
      b.dataset.i = i;
      const no = document.createElement('span');
      no.className = 'no';
      no.textContent = i + 1;
      const tx = document.createElement('span');
      tx.className = 'tx';
      tx.textContent = text;
      b.appendChild(no);
      b.appendChild(tx);
      b.addEventListener('click', () => tap(i));
      list.appendChild(b);
    });
  }

  function tap(i){
    if (busy) return;
    S.Audio.sfx('tap');
    if (sel === -1){
      sel = i;
      render();
      return;
    }
    if (sel === i){
      sel = -1;
      render();
      return;
    }
    [slots[sel], slots[i]] = [slots[i], slots[sel]];
    sel = -1;
    S.Audio.sfx('swap');
    render();
  }

  function submit(){
    if (busy) return;
    busy = true;
    S.Audio.stopAll();

    const truth = song.lines;
    let wrong = 0;
    const items = Array.from(document.querySelectorAll('.order-item'));
    slots.forEach((t, i) => {
      if (t !== truth[i]){ wrong++; items[i].classList.add('bad'); }
      else items[i].classList.add('good');
    });

    const grade = wrong === 0 ? 'S' : wrong <= 2 ? 'A' : wrong <= 4 ? 'B' : 'C';
    S.Audio.sfx(wrong === 0 ? 'correct' : 'wrong');
    S.Save.set(song.id, 'order', grade);
    if (S.syncStar) S.syncStar();

    setTimeout(() => {
      busy = false;
      S.Save.bumpPlay();
      S.Result.show({
        grade,
        title: '歌词复原 · ' + song.title,
        desc: wrong === 0
          ? '一句不差。这首歌你大概闭着眼都能唱。'
          : wrong <= 2
            ? '大致对上了，只有 ' + wrong + ' 句走错了位置。'
            : '有 ' + wrong + ' 句没排对 —— 再看看原句的顺序吧。',
        correct: (truth.length - wrong) + '/' + truth.length,
        score: Math.max(0, 1000 - wrong * 180),
        combo: truth.length - wrong,
        onAgain: () => start(song)
      });
    }, 1700);
  }

  function reset(){
    if (busy) return;
    slots = shuffledDiff(slots.length, song.lines);
    sel = -1;
    S.Audio.sfx('tap');
    render();
  }

  function start(only){
    busy = false;
    sel = -1;

    // 不指定曲目时，先让玩家挑一首；挑完再进题
    if (!only){
      song = null;
      S.Router.show('order');
      $('#orderSong').textContent = '选一首';
      $('#orderYear').textContent = '—';
      $('#orderMeta').textContent = '想复原哪一首的歌词？';
      $('#orderList').innerHTML = '';
      document.getElementById('orderSubmit').style.display = 'none';
      document.getElementById('orderReset').style.display = 'none';

      S.SongPicker.open({
        mount: $('#orderList'),
        title: '选一首来复原',
        mode: 'order',
        onPick: s => start(s),
        onRandom: () => start(rnd(S.SONGS))
      });
      return;
    }

    document.getElementById('orderSubmit').style.display = '';
    document.getElementById('orderReset').style.display = '';

    song = only;
    slots = shuffledDiff(song.lines.length, song.lines);

    S.Router.show('order');
    $('#orderSong').textContent = song.title;
    $('#orderYear').textContent = song.year;
    $('#orderMeta').textContent = '共 ' + song.lines.length + ' 句 · 点两句交换位置';
    render();
  }

  /* 离开复原页时清掉选曲残留，避免下次进来重复 */
  function leave(){
    $('#orderList').innerHTML = '';
    S.Router.show('home');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const sb = document.getElementById('orderSubmit');
    const rs = document.getElementById('orderReset');
    const bk = document.getElementById('orderBack');
    if (sb) sb.addEventListener('click', submit);
    if (rs) rs.addEventListener('click', reset);
    if (bk) bk.addEventListener('click', leave);
  });

  S.Order = { start };
})();
