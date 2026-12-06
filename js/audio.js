/* ==========================================================
   音频引擎 · Web Audio 程序化合成
   无任何音频文件：音效与旋律全部实时合成
   ========================================================== */

(function(){
  const S = window.JYW;
  let ctx = null;
  let master = null;
  let activeNodes = [];
  let volPref = 0.32;

  function ensure(){
    if (!ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volPref;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /* 单音 */
  function tone(freq, at, dur, opt){
    opt = opt || {};
    const c = ensure();
    const t0 = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();

    osc.type = opt.type || 'triangle';
    osc.frequency.value = freq;

    lp.type = 'lowpass';
    lp.frequency.value = opt.cutoff || 2600;
    lp.Q.value = 0.6;

    const peak = (opt.gain == null ? 0.22 : opt.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);

    const rec = { osc, g, stopAt: t0 + dur + 0.05 };
    activeNodes.push(rec);
    osc.onended = () => {
      const i = activeNodes.indexOf(rec);
      if (i > -1) activeNodes.splice(i, 1);
      try { g.disconnect(); } catch(e){}
    };
  }

  /* 噪声（用于"咔嚓"类的打击音） */
  function noise(at, dur, gain){
    const c = ensure();
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i=0;i<len;i++) d[i] = (Math.random()*2-1) * (1 - i/len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2;
    const g = c.createGain();
    g.gain.value = gain == null ? 0.18 : gain;
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(c.currentTime + at);
  }

  const NOTES = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
  function midiToFreq(m){ return 440 * Math.pow(2, (m - 69) / 12); }

  /* 简谱解析：1-7 音级，' 升八度，, 降八度，- 延长，"|" 小节线，0 休止 */
  const DEG = { '1':0, '2':2, '3':4, '4':5, '5':7, '6':9, '7':11 };

  function parseJianpu(text){
    const toks = text.trim().split(/\s+/);
    const out = [];
    let beat = 0;
    for (const raw of toks){
      if (!raw || raw === '|') continue;
      if (raw === '-'){
        if (out.length) out[out.length-1].dur += 1;
        beat += 1;
        continue;
      }
      const head = raw[0];
      if (head === '0'){ beat += 1; continue; }
      if (!(head in DEG)) continue;
      let oct = 0;
      for (const ch of raw.slice(1)){
        if (ch === "'") oct++;
        else if (ch === ',') oct--;
      }
      out.push({ beat, midi: 60 + DEG[head] + 12*oct, dur: 1 });
      beat += 1;
    }
    return out;
  }

  /* 播放旋律，返回 Promise */
  function playMelody(jianpu, bpm, opts){
    opts = opts || {};
    const c = ensure();
    const notes = parseJianpu(jianpu);
    if (!notes.length) return Promise.resolve();
    const spb = 60 / (bpm || 100);
    const total = notes.reduce((m,n)=> Math.max(m, n.beat + n.dur), 0) * spb;
    const lead = 0.06;

    notes.forEach(n => {
      tone(midiToFreq(n.midi), lead + n.beat*spb, Math.max(0.09, n.dur*spb*0.88), {
        type: opts.type || 'triangle',
        gain: opts.gain || 0.2,
        cutoff: opts.cutoff || 3000
      });
    });

    // 轻微的低音铺底，让单音不那么干
    if (opts.bass !== false){
      const roots = [0, Math.floor(total/2)];
      roots.forEach((rt, i) => {
        tone(midiToFreq(48 + (i? 7:0)), lead + rt, 0.9, {
          type:'sine', gain:0.1, cutoff: 500
        });
      });
    }

    return new Promise(res => setTimeout(res, (total + lead + 0.25) * 1000));
  }

  /* 预调度旋律到音频时钟（音游用）：一次性按 AudioContext 时间排好 N 遍，
     返回 t0（旋律第一拍的音频时刻）与 perfStart（调用时的 performance.now），
     二者严格同步 —— 谱面以 t0+lead 为原点即可与伴奏逐拍对齐，零漂移。 */
  function scheduleMelody(jianpu, bpm, opts){
    opts = opts || {};
    const c = ensure();
    const notes = parseJianpu(jianpu);
    if (!notes.length) return null;
    const spb = 60 / (bpm || 100);
    const loopSec = notes.reduce((m,n)=> Math.max(m, n.beat + n.dur), 0) * spb;
    const loops = opts.loops || 1;
    const lead = 0.06;
    const t0 = c.currentTime + (opts.delay == null ? 0.12 : opts.delay);
    const perfStart = performance.now();

    for (let r = 0; r < loops; r++){
      const off = r * loopSec;
      notes.forEach(n => {
        tone(midiToFreq(n.midi), lead + off + n.beat*spb,
             Math.max(0.09, n.dur*spb*0.88), {
          type: opts.type || 'triangle',
          gain: opts.gain || 0.2,
          cutoff: opts.cutoff || 3000
        });
      });
    }
    return { t0, lead, perfStart, loopSec, spb };
  }

  function stopAll(){
    const c = ensure();
    activeNodes.slice().forEach(rec => {
      try { rec.g.gain.cancelScheduledValues(c.currentTime); } catch(e){}
      try { rec.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.02); } catch(e){}
      try { rec.osc.stop(c.currentTime + 0.06); } catch(e){}
    });
    activeNodes = [];
  }

  /* ---------- 音效 ---------- */
  const SFX = {
    tap(){ tone(midiToFreq(88), 0, 0.05, {type:'sine', gain:0.1}); },
    hover(){ tone(midiToFreq(93), 0, 0.04, {type:'sine', gain:0.05}); },
    correct(){
      tone(midiToFreq(76), 0.00, 0.12, {type:'triangle', gain:0.2});
      tone(midiToFreq(83), 0.09, 0.20, {type:'triangle', gain:0.18});
    },
    wrong(){
      tone(midiToFreq(60), 0.00, 0.16, {type:'sawtooth', gain:0.11, cutoff:1200});
      tone(midiToFreq(55), 0.10, 0.22, {type:'sawtooth', gain:0.1, cutoff:1000});
    },
    tick(){ tone(midiToFreq(96), 0, 0.03, {type:'square', gain:0.05}); },
    finish(){
      [72,76,79,84].forEach((m,i)=> tone(midiToFreq(m), i*0.11, 0.5, {type:'triangle', gain:0.16}));
    },
    swap(){ tone(midiToFreq(81), 0, 0.06, {type:'sine', gain:0.09}); }
  };

  S.Audio = {
    ensure, tone, noise, parseJianpu, playMelody, scheduleMelody, stopAll,
    sfx(name){ const f = SFX[name]; if (f) f(); },
    midiToFreq,
    /* 主音量 0~1，设置面板用 */
    setVolume(v){
      const vol = Math.max(0, Math.min(1, v));
      if (master) master.gain.setTargetAtTime(vol, ctx.currentTime, 0.02);
      else volPref = vol;
      volPref = vol;
    },
    getVolume(){ return volPref; }
  };
})();
