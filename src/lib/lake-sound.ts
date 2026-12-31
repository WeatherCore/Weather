// src/lib/lake-sound.ts
// 湖的声音：纯 Web Audio 合成的湖底环境音 + 岸石五声自动试音。
// 零外部音频文件、零 <audio> 元素；模块本身无副作用，只有 new 实例并显式 start() 后才创建 AudioContext。
// 石琴试音与 stone-chime.ts 的手动敲击互不共享上下文、互不抢占。

import { STONE_NOTES } from './stone-chime';
import type { WeatherKind, WeatherReading } from './weather-moon';

/** 六块岸石的频率：宫 261.63、商 293.66、角 329.63、徵 392、羽 440、高宫 523.25。 */
const STONE_FREQS: readonly number[] = STONE_NOTES.map((n) => n.freq);

/** 试音峰值音量：手动敲石是 0.26，湖自己试音只有约 0.035（轻七倍以上）。 */
export const LAKE_TRIAL_PEAK_GAIN = 0.035;
const CLOSE_DELAY_MS = 250;
const WEATHER_FADE_TC = 0.6;

/** 常规试音间隔：4.5–10 秒均匀随机，约 16% 概率落到 10–12 秒的偏长留白。 */
export function nextLakeTrialDelayMs(rng: () => number = Math.random): number {
  if (rng() < 0.16) return (10 + rng() * 2) * 1000;
  return (4.5 + rng() * 5.5) * 1000;
}

/** 开启后的第一声：0.7–1.05 秒内轻轻响起，保证 1.2 秒内确认湖开始呼吸。 */
export function firstLakeTrialDelayMs(rng: () => number = Math.random): number {
  return 700 + rng() * 350;
}

/** 偶发跟音（18% 概率）的间隔：0.7–1.1 秒。 */
export function nextLakeEchoDelayMs(rng: () => number = Math.random): number {
  return 700 + rng() * 400;
}

export type LakeSoundLayerKind = WeatherKind;

interface AmbientRig {
  windGain: GainNode;
  windFilter: BiquadFilterNode;
  rainGain: GainNode;
  rainLowpass: BiquadFilterNode;
  fogGain: GainNode;
  fogFilter: BiquadFilterNode;
  snowGain: GainNode;
}

interface VoiceNodes {
  osc: OscillatorNode;
  gain: GainNode;
}

export interface LakeSoundEngineOptions {
  /** 可注入随机源，便于确定性测试；默认 Math.random。 */
  rng?: () => number;
}

type AudioContextCtor = typeof AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext || w.webkitAudioContext || null;
}

/**
 * 湖声引擎：一个实例对应一路独立的湖底声场。
 * 生命周期：默认关闭 -> start() 创建上下文 -> stop() 立即淡出并在 250ms 后彻底关闭上下文。
 */
export class LakeSoundEngine {
  /** 当前是否处于开启意图状态（同步更新，外部可直接读）。 */
  public enabled = false;
  /** 会话令牌：每次 start / stop / destroy 都递增，所有异步回调必须校验它。 */
  public sessionId = 0;

  private readonly rng: () => number;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rig: AmbientRig | null = null;
  private loopSources: AudioScheduledSourceNode[] = [];
  private allNodes: AudioNode[] = [];
  private activeVoices = new Map<OscillatorNode, GainNode>();

  private trialTimer: number | null = null;
  private echoTimer: number | null = null;
  private closeTimer: number | null = null;
  private lastNoteIndex = -1;
  private currentKind: WeatherKind | null = null;
  private pageHidden = false;
  private listenersBound = false;

  constructor(options: LakeSoundEngineOptions = {}) {
    this.rng = options.rng ?? Math.random;
  }

  private readonly handleVisibilityChange = (): void => {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (document.hidden) {
      this.pageHidden = true;
      // 后台标签页立刻把总音量淡出并暂停试音排程，绝不偷响。
      this.masterGain.gain.setTargetAtTime(0, now, 0.12);
      this.clearTrialTimers();
    } else {
      this.pageHidden = false;
      this.masterGain.gain.setTargetAtTime(1, now, 0.4);
      if (this.trialTimer === null) {
        const session = this.sessionId;
        this.trialTimer = window.setTimeout(() => {
          this.trialTimer = null;
          this.runTrialStep(session);
        }, 900 + this.rng() * 900);
      }
    }
  };

  private readonly handlePageHide = (): void => {
    // 页面离开或进 bfcache 前彻底释放音频硬件，不等 250ms 延时（页面冻结后延时不一定执行）。
    this.destroy();
  };

  private bindLifecycleListeners(): void {
    if (this.listenersBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.listenersBound = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);
  }

  private unbindLifecycleListeners(): void {
    if (!this.listenersBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.listenersBound = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
  }

  /**
   * 开启湖声。同步创建 AudioContext（必须在点击等用户手势链路内调用）。
   * 返回是否成功开启；重复开启幂等。
   */
  public start(): boolean {
    if (this.enabled && this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => {});
      }
      return true;
    }
    const Ctor = resolveAudioContextCtor();
    if (!Ctor) return false;

    // 若上一次关闭还在 250ms 等待窗口内：取消旧延时并立刻回收旧上下文，绝不留两条环境层叠响。
    this.clearCloseTimer();
    this.clearTrialTimers();
    if (this.ctx) this.teardownAudio();

    const session = ++this.sessionId;
    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      this.enabled = false;
      return false;
    }

    this.ctx = ctx;
    this.enabled = true;
    this.pageHidden = typeof document !== 'undefined' ? document.hidden : false;

    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0, now);
      master.gain.setTargetAtTime(this.pageHidden ? 0 : 1, now, 0.35);
      master.connect(ctx.destination);
      this.masterGain = master;
      this.allNodes.push(master);

      this.buildAmbientRig(ctx, master, now);
      this.applyWeatherLayers();

      // 打开后 1.2 秒内先轻轻弹一声，随后进入 4.5–12 秒的不规则试音。
      this.bindLifecycleListeners();
      this.scheduleNextTrial(firstLakeTrialDelayMs(this.rng), session);
      return true;
    } catch {
      // 任何节点创建异常都不抛出到页面，回收干净并回到关闭态。
      this.enabled = false;
      ++this.sessionId;
      this.teardownAudio();
      return false;
    }
  }

  /** 关闭湖声：立即把总音量压向 0，250ms 后停止全部循环源并 close AudioContext。 */
  public stop(): void {
    if (!this.enabled && !this.ctx) return;
    this.enabled = false;
    const capturedSession = ++this.sessionId;
    this.clearTrialTimers();
    this.clearCloseTimer();

    if (this.ctx && this.masterGain) {
      try {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      } catch {}
    }

    this.closeTimer = window.setTimeout(() => {
      this.closeTimer = null;
      // 竞态铁律：若这 250ms 内又重新开启（sessionId 已变或 enabled 为 true），绝不碰新会话。
      if (this.sessionId !== capturedSession || this.enabled) return;
      this.teardownAudio();
    }, CLOSE_DELAY_MS);
  }

  /** 切换开关；返回切换后的 enabled 状态。 */
  public toggle(): boolean {
    if (this.enabled) {
      this.stop();
      return false;
    }
    return this.start();
  }

  /** 用天气读数切换环境层；传 null（天气拉不到）安静退回基础风与湖汽层。 */
  public setWeather(reading: WeatherReading | null): void {
    this.setWeatherKind(reading ? reading.kind : null);
  }

  /** 直接按天气类别切换环境层（平滑 0.6s 时间常数淡入淡出）。 */
  public setWeatherKind(kind: WeatherKind | null): void {
    this.currentKind = kind;
    if (!this.enabled || !this.ctx || !this.rig) return;
    this.applyWeatherLayers();
  }

  /** 彻底停止并立即释放全部音频资源（用于 pagehide 或组件销毁）；可再次 start()。 */
  public destroy(): void {
    this.enabled = false;
    ++this.sessionId;
    this.clearTrialTimers();
    this.clearCloseTimer();
    this.teardownAudio();
    this.unbindLifecycleListeners();
  }

  private clearCloseTimer(): void {
    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
  }

  private clearTrialTimers(): void {
    if (this.trialTimer !== null) {
      window.clearTimeout(this.trialTimer);
      this.trialTimer = null;
    }
    if (this.echoTimer !== null) {
      window.clearTimeout(this.echoTimer);
      this.echoTimer = null;
    }
  }

  /** 3 秒粉/棕混合噪声缓冲：内存生成一次循环播放，不跑实时 JS 音频回调，CPU 占用极低。 */
  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 3));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = this.rng() * 2 - 1;
      brown = (brown + 0.02 * white) / 1.02;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.05;
      const sample = pink * 0.72 + brown * 2.2 * 0.28;
      data[i] = Math.max(-1, Math.min(1, sample));
    }
    return buffer;
  }

  private buildAmbientRig(ctx: AudioContext, master: GainNode, now: number): void {
    const noiseBuffer = this.createNoiseBuffer(ctx);

    const makeNoiseSource = (offsetSec: number): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      src.start(now, offsetSec);
      this.loopSources.push(src);
      return src;
    };

    const makeLfo = (hz: number, depth: number, param: AudioParam, targetNode: AudioNode): void => {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(hz, now);
      // 标记 LFO，便于测试与排查时把调制器与试音音符区分开。
      (lfo as unknown as { __isLfo?: boolean }).__isLfo = true;
      const depthGain = ctx.createGain();
      depthGain.gain.setValueAtTime(depth, now);
      lfo.connect(depthGain);
      depthGain.connect(param);
      // 在目标节点 disconnect 前 LFO 已统一 stop，这里保留 targetNode 引用便于阅读链路。
      void targetNode;
      lfo.start(now);
      this.loopSources.push(lfo);
      this.allNodes.push(depthGain);
    };

    // 1. 基础层：风声与湖汽（低通约 370Hz，0.075Hz LFO 同时呼吸滤波频率 ±120Hz 与振幅 ±0.018）。
    const windSource = makeNoiseSource(0);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.setValueAtTime(370, now);
    windFilter.Q.setValueAtTime(0.7, now);
    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0, now);
    windSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    makeLfo(0.075, 120, windFilter.frequency, windFilter);
    makeLfo(0.061, 0.018, windGain.gain, windGain);
    this.allNodes.push(windFilter, windGain);

    // 2. 雨层：高通 700Hz + 低通 3200Hz 的柔和雨声带（不做雷声爆音、不加密集水滴，干净耐听）。
    const rainSource = makeNoiseSource(0.83);
    const rainHighpass = ctx.createBiquadFilter();
    rainHighpass.type = 'highpass';
    rainHighpass.frequency.setValueAtTime(700, now);
    rainHighpass.Q.setValueAtTime(0.6, now);
    const rainLowpass = ctx.createBiquadFilter();
    rainLowpass.type = 'lowpass';
    rainLowpass.frequency.setValueAtTime(3200, now);
    rainLowpass.Q.setValueAtTime(0.5, now);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0, now);
    rainSource.connect(rainHighpass);
    rainHighpass.connect(rainLowpass);
    rainLowpass.connect(rainGain);
    rainGain.connect(master);
    this.allNodes.push(rainHighpass, rainLowpass, rainGain);

    // 3. 雾层：220Hz 极低频柔软空气层 + 0.05Hz 缓慢呼吸滤波，让空间变闷、变软。
    const fogSource = makeNoiseSource(1.61);
    const fogFilter = ctx.createBiquadFilter();
    fogFilter.type = 'lowpass';
    fogFilter.frequency.setValueAtTime(220, now);
    fogFilter.Q.setValueAtTime(0.8, now);
    const fogGain = ctx.createGain();
    fogGain.gain.setValueAtTime(0, now);
    fogSource.connect(fogFilter);
    fogFilter.connect(fogGain);
    fogGain.connect(master);
    makeLfo(0.05, 55, fogFilter.frequency, fogFilter);
    this.allNodes.push(fogFilter, fogGain);

    // 4. 雪层：1200Hz 带通极轻高处空气层；不另加自动高音，避免与五声试音打架。
    const snowSource = makeNoiseSource(2.27);
    const snowBandpass = ctx.createBiquadFilter();
    snowBandpass.type = 'bandpass';
    snowBandpass.frequency.setValueAtTime(1200, now);
    snowBandpass.Q.setValueAtTime(0.8, now);
    const snowGain = ctx.createGain();
    snowGain.gain.setValueAtTime(0, now);
    snowSource.connect(snowBandpass);
    snowBandpass.connect(snowGain);
    snowGain.connect(master);
    this.allNodes.push(snowBandpass, snowGain);

    this.rig = { windGain, windFilter, rainGain, rainLowpass, fogGain, fogFilter, snowGain };
  }

  /** 所有环境层切换统一走 setTargetAtTime(0.6s)，1–2 秒内平滑过渡，绝无咔哒硬切。 */
  private applyWeatherLayers(): void {
    if (!this.ctx || !this.rig) return;
    const now = this.ctx.currentTime;
    const kind = this.currentKind;
    const tc = WEATHER_FADE_TC;

    // 基础风与湖汽常开，但在雨/雾/雪里把音量与亮度稍微收低，让主天气层自然浮出来。
    const windLevels: Record<WeatherKind, number> = {
      clear: 0.06,
      cloudy: 0.06,
      rain: 0.045,
      storm: 0.05,
      fog: 0.032,
      snow: 0.036,
    };
    const windCutoffs: Record<WeatherKind, number> = {
      clear: 370,
      cloudy: 370,
      rain: 340,
      storm: 330,
      fog: 320,
      snow: 350,
    };

    const windTarget = kind ? windLevels[kind] : 0.06;
    const cutoffTarget = kind ? windCutoffs[kind] : 370;
    const rainTarget = kind === 'storm' ? 0.068 : kind === 'rain' ? 0.055 : 0;
    const rainCutoffTarget = kind === 'storm' ? 2800 : 3200;
    const fogTarget = kind === 'fog' ? 0.05 : 0;
    const snowTarget = kind === 'snow' ? 0.025 : 0;

    this.rig.windGain.gain.setTargetAtTime(windTarget, now, tc);
    this.rig.windFilter.frequency.setTargetAtTime(cutoffTarget, now, tc);
    this.rig.rainGain.gain.setTargetAtTime(rainTarget, now, tc);
    this.rig.rainLowpass.frequency.setTargetAtTime(rainCutoffTarget, now, tc);
    this.rig.fogGain.gain.setTargetAtTime(fogTarget, now, tc);
    this.rig.snowGain.gain.setTargetAtTime(snowTarget, now, tc);
  }

  private scheduleNextTrial(delayMs: number, session: number): void {
    if (!this.enabled || this.pageHidden || session !== this.sessionId) return;
    this.trialTimer = window.setTimeout(() => {
      this.trialTimer = null;
      this.runTrialStep(session);
    }, delayMs);
  }

  private runTrialStep(session: number): void {
    if (!this.enabled || this.pageHidden || session !== this.sessionId) return;
    const noteIndex = this.pickNoteIndex();
    this.lastNoteIndex = noteIndex;
    this.playStoneTone(STONE_FREQS[noteIndex], 0.86 + this.rng() * 0.28);

    // 约 18% 概率：隔 0.7–1.1 秒再轻轻跟一个五度内的五声邻音，像手指无意识碰了一下石头。
    if (this.rng() < 0.18) {
      const echoIndex = this.pickEchoIndex(noteIndex);
      this.echoTimer = window.setTimeout(() => {
        this.echoTimer = null;
        if (!this.enabled || this.pageHidden || session !== this.sessionId) return;
        this.playStoneTone(STONE_FREQS[echoIndex], 0.6 + this.rng() * 0.16);
      }, nextLakeEchoDelayMs(this.rng));
    }

    this.scheduleNextTrial(nextLakeTrialDelayMs(this.rng), session);
  }

  /** 相邻两次主音绝不连续重复同一音。 */
  private pickNoteIndex(): number {
    const n = STONE_FREQS.length;
    if (n <= 1) return 0;
    if (this.lastNoteIndex < 0 || this.lastNoteIndex >= n) {
      return Math.min(n - 1, Math.floor(this.rng() * n));
    }
    const idx = Math.floor(this.rng() * (n - 1));
    return idx >= this.lastNoteIndex ? idx + 1 : idx;
  }

  /** 跟音从纯五度/纯四度等五声近邻（音程 2–7 半音内）里挑；找不到再退回任意异音。 */
  private pickEchoIndex(fromIndex: number): number {
    const base = STONE_FREQS[fromIndex];
    const candidates: number[] = [];
    for (let i = 0; i < STONE_FREQS.length; i++) {
      if (i === fromIndex) continue;
      const semis = Math.abs(12 * Math.log2(STONE_FREQS[i] / base));
      if (semis >= 1.9 && semis <= 7.1) candidates.push(i);
    }
    if (candidates.length === 0) {
      return fromIndex === 0 ? 1 : fromIndex - 1;
    }
    return candidates[Math.min(candidates.length - 1, Math.floor(this.rng() * candidates.length))];
  }

  /** 一声极轻的石琴试音：纯正弦、0.015s 柔和起音、2.4s 自然散去，onended 立即断开节点。 */
  private playStoneTone(freq: number, velocityScale: number): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || !this.enabled || ctx.state === 'closed') return;
    try {
      const now = ctx.currentTime;
      const peak = LAKE_TRIAL_PEAK_GAIN * velocityScale;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      osc.connect(gain);
      gain.connect(master);
      this.activeVoices.set(osc, gain);

      osc.onended = () => {
        this.activeVoices.delete(osc);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };

      osc.start(now);
      osc.stop(now + 2.45);
    } catch {
      // 单个音符失败不影响环境层与后续试音。
    }
  }

  /** 停止所有循环源与未散尽的音符，断开全部节点并关闭 AudioContext（幂等）。 */
  private teardownAudio(): void {
    const ctx = this.ctx;
    this.rig = null;
    this.masterGain = null;

    for (const src of this.loopSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {}
      try {
        src.disconnect();
      } catch {}
    }
    this.loopSources = [];

    for (const [osc, gain] of this.activeVoices) {
      try {
        osc.onended = null;
        osc.stop();
      } catch {}
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {}
    }
    this.activeVoices.clear();

    for (const node of this.allNodes) {
      try {
        node.disconnect();
      } catch {}
    }
    this.allNodes = [];
    this.ctx = null;

    if (ctx) {
      try {
        if (typeof ctx.close === 'function' && ctx.state !== 'closed') {
          const closing = ctx.close();
          if (closing && typeof closing.catch === 'function') closing.catch(() => {});
        }
      } catch {}
    }
  }
}
