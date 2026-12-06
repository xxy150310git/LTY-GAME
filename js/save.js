/* ==========================================================
   存档 · localStorage
   星：{ "songId:modeId": "S"|"A"|"B"|"C" }  S/A 视为点亮
   ========================================================== */

(function(){
  const S = window.JYW;
  const KEY = 'jyw_save_v1';

  let data = { marks: {}, plays: 0, since: Date.now() };

  function load(){
    try{
      const raw = localStorage.getItem(KEY);
      if (raw){
        const p = JSON.parse(raw);
        if (p && typeof p === 'object'){
          data.marks = p.marks || {};
          data.plays = p.plays || 0;
          data.since = p.since || Date.now();
        }
      }
    }catch(e){ /* 忽略损坏存档 */ }
    return data;
  }

  function persist(){
    try{ localStorage.setItem(KEY, JSON.stringify(data)); }catch(e){}
  }

  function rank(g){ return ({ C:1, B:2, A:3, S:4 })[g] || 0; }

  function get(songId, modeId){
    return data.marks[songId + ':' + modeId] || null;
  }

  /* 只升不降 */
  function set(songId, modeId, grade){
    const k = songId + ':' + modeId;
    const prev = data.marks[k];
    if (!prev || rank(grade) > rank(prev)){
      data.marks[k] = grade;
      persist();
      return true;   // 有提升
    }
    return false;
  }

  function lit(g){ return g === 'S' || g === 'A'; }

  function stars(){
    return Object.keys(data.marks).filter(k => lit(data.marks[k])).length;
  }

  function modeStars(modeId){
    return S.SONGS.filter(s => lit(data.marks[s.id + ':' + modeId])).length;
  }

  function bumpPlay(){ data.plays++; persist(); }

  /* 清空全部记录（设置面板用，需二次确认） */
  function reset(){
    data = { marks: {}, plays: 0, since: Date.now() };
    try{ localStorage.removeItem(KEY); }catch(e){}
  }

  S.Save = {
    load, persist, get, set, stars, modeStars, lit, bumpPlay, reset, rank,
    get data(){ return data; }        // getter：reset 后引用依然有效
  };
})();
