/* ==========================================================
   自定义歌词（用户内容模式，参考 osu! 谱面理念）
   ------------------------------------------------------------
   内置歌词只有名句片段；想打全曲逐字谱，
   在音游选曲页点「词」粘贴完整歌词（每行一句），
   存在本地 localStorage，随存档走，不影响曲库文件。
   可导出为 JSON 分享给其他锦依卫（文件 → 导入）。
   ========================================================== */

(function(){
  const S = window.JYW;
  const KEY = 'jyw_lyrics_v1';

  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch(e){ data = {}; }

  function persist(){
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch(e){}
  }

  S.Lyrics = {
    /** 是否有自定义全曲歌词 */
    has(id){ return !!(data[id] && data[id].trim()); },
    /** 取歌词文本（无自定义时返回 null，谱面回退到内置片段） */
    get(id){ return S.Lyrics.has(id) ? data[id].trim() : null; },
    /** 保存（空文本视为清除） */
    set(id, text){
      if (text && text.trim()) data[id] = text.trim();
      else delete data[id];
      persist();
      return S.Lyrics.has(id);
    },
    /** 全量导出（分享用） */
    export(){ return JSON.stringify({ app: 'jinyiwei', lyrics: data }); },
    /** 导入（合并） */
    import(json){
      const d = typeof json === 'string' ? JSON.parse(json) : json;
      if (!d || !d.lyrics) throw new Error('格式不对：需要 { "lyrics": {...} }');
      Object.assign(data, d.lyrics);
      persist();
      return Object.keys(d.lyrics).length;
    },
    count(){ return Object.keys(data).length; }
  };
})();
