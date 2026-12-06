/* ==========================================================
   云同步 · Supabase
   ------------------------------------------------------------
   本地仍是主存档（localStorage），云端做备份 + 排行。
   - 设备身份：匿名 UUID，存 localStorage，不做账号系统
   - 合并策略：取并集，每首歌每个模式的评级「只升不降」
   - 断网/未配置时静默降级，游戏照常可玩
   ------------------------------------------------------------
   临时方案：迁移到 B 站 Toy 时只需替换本文件的 transport
   ========================================================== */

(function(){
  const S = window.JYW;

  const CFG = window.JYW_CONFIG || {};

  const CONF = {
    url: CFG.supabaseUrl || '',
    key: CFG.supabaseKey || '',
    table: 'jyw_progress',
    rankTable: 'jyw_scores'
  };

  const UID_KEY = 'jyw_uid_v1';
  const NICK_KEY = 'jyw_nick_v1';

  let uid = null;
  let online = false;
  let syncing = false;
  let failCount = 0;

  /* ---------- 身份 ---------- */

  function uuid(){
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function getUid(){
    if (uid) return uid;
    try{
      uid = localStorage.getItem(UID_KEY);
      if (!uid){ uid = uuid(); localStorage.setItem(UID_KEY, uid); }
    }catch(e){ uid = uuid(); }
    return uid;
  }

  function getNick(){
    try{ return localStorage.getItem(NICK_KEY) || ''; }catch(e){ return ''; }
  }

  function setNick(n){
    const v = String(n || '').trim().slice(0, 12);
    try{ localStorage.setItem(NICK_KEY, v); }catch(e){}
    return v;
  }

  /* ---------- 基础请求 ---------- */

  function ready(){
    return !!CONF.url && !!CONF.key;
  }

  async function req(path, opt){
    if (!ready()) throw new Error('supabase-not-configured');
    const res = await fetch(CONF.url + '/rest/v1/' + path, {
      method: (opt && opt.method) || 'GET',
      headers: Object.assign({
        'apikey': CONF.key,
        'Authorization': 'Bearer ' + CONF.key,
        'Content-Type': 'application/json'
      }, (opt && opt.headers) || {}),
      body: opt && opt.body ? JSON.stringify(opt.body) : undefined
    });
    if (!res.ok){
      const txt = await res.text().catch(() => '');
      throw new Error('http-' + res.status + ' ' + txt.slice(0, 120));
    }
    const ct = res.headers.get('content-type') || '';
    if (res.status === 204 || !ct.includes('json')) return null;
    return res.json();
  }

  /* ---------- 进度同步 ---------- */

  /* 本地 marks -> 云端行 */
  function rowsFromMarks(marks, nick){
    return Object.keys(marks).map(k => {
      const [song_id, mode] = k.split(':');
      return {
        uid: getUid(),
        song_id,
        mode,
        grade: marks[k],
        nick: nick || null,
        updated_at: new Date().toISOString()
      };
    });
  }

  /* 云端行 -> 合并进本地（只升不降由 Save.set 保证） */
  function mergeRows(rows){
    let changed = 0;
    (rows || []).forEach(r => {
      if (!r || !r.song_id || !r.mode || !r.grade) return;
      if (S.Save.set(r.song_id, r.mode, r.grade)) changed++;
    });
    return changed;
  }

  /* 匿名身份：无需登录，设备即账号 */
  function login(){
    return getUid();
  }

  /**
   * 双向同步：先拉云端合并到本地，再把本地整体推上去。
   * @param {boolean} silent 静默模式（启动时用，失败不打扰玩家）
   */
  async function sync(silent){
    if (!ready() || syncing) return { ok: false, reason: 'not-ready' };
    syncing = true;
    setBadge('syncing');

    try{
      const user = login();

      // 1) 拉
      const rows = await req(
        CONF.table + '?uid=eq.' + encodeURIComponent(user) +
        '&select=song_id,mode,grade'
      );
      const merged = mergeRows(rows);

      // 2) 推（upsert，主键 uid+song_id+mode）
      const payload = rowsFromMarks(S.Save.data.marks, getNick());
      if (payload.length){
        await req(CONF.table + '?on_conflict=uid,song_id,mode', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: payload
        });
      }

      online = true;
      failCount = 0;
      setBadge('ok');
      syncing = false;
      return { ok: true, merged, pushed: payload.length };
    }catch(e){
      failCount++;
      online = false;
      setBadge('off');
      syncing = false;
      if (!silent) console.warn('[云同步] ', e.message);
      return { ok: false, reason: e.message };
    }
  }

  /* 单条成绩上报（结算时调用，避免整表重推） */
  async function pushOne(songId, mode, grade){
    if (!ready()) return false;
    try{
      await req(CONF.table + '?on_conflict=uid,song_id,mode', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: [{
          uid: getUid(),
          song_id: songId,
          mode,
          grade,
          nick: getNick() || null,
          updated_at: new Date().toISOString()
        }]
      });
      online = true;
      setBadge('ok');
      return true;
    }catch(e){
      setBadge('off');
      return false;
    }
  }

  /* ---------- 排行榜 ---------- */

  /**
   * 总星数榜：按 uid 聚合 S/A 数量
   * 用 PostgREST 的视图或 rpc 都可以，这里走预建的视图 jyw_ranking
   */
  async function leaderboard(limit){
    if (!ready()) return { ok: false, rows: [] };
    try{
      const rows = await req(
        CONF.rankTable + '?select=nick,stars,updated_at&order=stars.desc&limit=' + (limit || 20)
      );
      return { ok: true, rows: rows || [] };
    }catch(e){
      return { ok: false, rows: [], reason: e.message };
    }
  }

  /* 上报自己的星数 */
  async function reportStars(stars){
    if (!ready()) return false;
    const nick = getNick();
    if (!nick) return false;         // 没填昵称就不上榜
    try{
      await req(CONF.rankTable + '?on_conflict=uid', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: [{
          uid: getUid(),
          nick,
          stars,
          updated_at: new Date().toISOString()
        }]
      });
      return true;
    }catch(e){ return false; }
  }

  /* ---------- 状态徽标 ---------- */

  function setBadge(state){
    const el = document.getElementById('syncBadge');
    if (!el) return;
    el.dataset.state = state;
    el.title = {
      syncing: '同步中…',
      ok: '已同步到云端',
      off: '离线（进度仍存在本机）',
      idle: '本地模式'
    }[state] || '';
  }

  function status(){
    return { configured: ready(), online, uid: getUid(), nick: getNick(), fails: failCount };
  }

  S.Cloud = {
    sync, pushOne, leaderboard, reportStars,
    getUid, getNick, setNick, status, setBadge,
    get online(){ return online; }
  };
})();
