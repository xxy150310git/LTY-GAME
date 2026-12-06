/* ==========================================================
   设置 · 音量 / 动效 / 清档
   偏好存在 localStorage: jyw_pref_v1
   ========================================================== */

(function(){
  const S = window.JYW;
  const KEY = 'jyw_pref_v1';

  let pref = { vol: 0.32, motion: true, cloud: true };

  function load(){
    try{
      const raw = localStorage.getItem(KEY);
      if (raw){
        const p = JSON.parse(raw);
        if (p && typeof p === 'object'){
          if (typeof p.vol === 'number') pref.vol = Math.max(0, Math.min(1, p.vol));
          if (typeof p.motion === 'boolean') pref.motion = p.motion;
          if (typeof p.cloud === 'boolean') pref.cloud = p.cloud;
        }
      }
    }catch(e){}
    return pref;
  }

  function save(){
    try{ localStorage.setItem(KEY, JSON.stringify(pref)); }catch(e){}
  }

  function apply(){
    S.Audio.setVolume(pref.vol);
    document.documentElement.classList.toggle('no-motion', !pref.motion);
  }

  function syncUI(){
    const range = document.getElementById('volRange');
    const val = document.getElementById('volVal');
    if (range) range.value = Math.round(pref.vol * 100);
    if (val) val.textContent = Math.round(pref.vol * 100) + '%';

    const tg = document.getElementById('toggleMotion');
    if (tg) tg.dataset.on = pref.motion ? '1' : '0';

    const tgc = document.getElementById('toggleCloud');
    if (tgc) tgc.dataset.on = pref.cloud ? '1' : '0';

    refreshCloud();
  }

  /* 云同步状态文案 */
  function refreshCloud(){
    const el = document.getElementById('cloudState');
    if (!el) return;
    if (!S.Cloud || !S.Cloud.status().configured){
      el.textContent = '未配置，仅存本机';
      return;
    }
    if (!pref.cloud){
      el.textContent = '已关闭，仅存本机';
      return;
    }
    const st = S.Cloud.status();
    el.textContent = st.online ? '已连接 · 进度会备份到云端' : '等待连接…';
  }

  function open(){
    syncUI();
    const sheet = document.getElementById('settingSheet');
    if (sheet) sheet.hidden = false;
  }

  function close(){
    const sheet = document.getElementById('settingSheet');
    if (sheet) sheet.hidden = true;
    const tip = document.getElementById('resetTip');
    if (tip) tip.textContent = '';
  }

  document.addEventListener('DOMContentLoaded', () => {
    load();
    apply();

    const btn = document.getElementById('settingBtn');
    if (btn) btn.addEventListener('click', () => { S.Audio.sfx('tap'); open(); });

    const range = document.getElementById('volRange');
    if (range){
      range.addEventListener('input', () => {
        pref.vol = range.value / 100;
        S.Audio.setVolume(pref.vol);
        document.getElementById('volVal').textContent = range.value + '%';
        save();
      });
      // 松手时给一声，方便判断音量
      range.addEventListener('change', () => S.Audio.sfx('correct'));
    }

    const tg = document.getElementById('toggleMotion');
    if (tg){
      tg.addEventListener('click', () => {
        pref.motion = !pref.motion;
        tg.dataset.on = pref.motion ? '1' : '0';
        apply();
        save();
        S.Audio.sfx('tap');
      });
    }

    const tgc = document.getElementById('toggleCloud');
    if (tgc){
      tgc.addEventListener('click', () => {
        pref.cloud = !pref.cloud;
        tgc.dataset.on = pref.cloud ? '1' : '0';
        save();
        S.Audio.sfx('tap');
        refreshCloud();
        if (pref.cloud && S.Cloud && S.Cloud.status().configured){
          S.Cloud.sync(true).then(r => {
            if (r && r.ok && S.syncStar) S.syncStar();
            refreshCloud();
          });
        }
      });
    }

    const reset = document.getElementById('btnReset');
    const tip = document.getElementById('resetTip');
    if (reset){
      let armed = false;
      reset.addEventListener('click', () => {
        if (!armed){
          armed = true;
          reset.textContent = '再点一次确认清空';
          reset.classList.add('armed');
          if (tip) tip.textContent = '清空后所有星位与分数都会消失';
          setTimeout(() => {
            armed = false;
            reset.textContent = '清空全部记录';
            reset.classList.remove('armed');
            if (tip) tip.textContent = '';
          }, 4000);
          return;
        }
        S.Save.reset();
        if (S.syncStar) S.syncStar();
        if (S.Router) S.Router.show('home');
        reset.textContent = '已清空';
        reset.classList.remove('armed');
        if (tip) tip.textContent = '记录已清空';
        setTimeout(() => {
          reset.textContent = '清空全部记录';
          close();
        }, 900);
      });
    }

    const closeBtn = document.getElementById('btnCloseSet');
    if (closeBtn) closeBtn.addEventListener('click', close);

    const sheet = document.getElementById('settingSheet');
    if (sheet){
      sheet.addEventListener('click', e => { if (e.target === sheet) close(); });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && sheet && !sheet.hidden) close();
    });
  });

  S.Settings = {
    open, close, load, save, apply, refreshCloud,
    get pref(){ return pref; }
  };
})();
