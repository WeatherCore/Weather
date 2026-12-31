// src/lib/stone-chime.ts
// 湖心石琴：Web Audio 合成的五声音阶（宫商角徵羽高宫），零外部音频资源。
// 只在 404 与湖岸总图调用 initStoneChime() 后启用；用户手势（点击石头或按 m）才创建/恢复 AudioContext。
// 键盘 m 在输入框、命令行、灯箱、修饰键组合下全部让位。

import '../styles/stone-chime.css';

export interface StoneNote {
  name: string;
  western: string;
  freq: number;
}

/** 六块岸石：宫 C4、商 D4、角 E4、徵 G4、羽 A4、高宫 C5（C 宫五声音阶）。 */
export const STONE_NOTES: StoneNote[] = [
  { name: '宫', western: 'C4', freq: 261.63 },
  { name: '商', western: 'D4', freq: 293.66 },
  { name: '角', western: 'E4', freq: 329.63 },
  { name: '徵', western: 'G4', freq: 392.0 },
  { name: '羽', western: 'A4', freq: 440.0 },
  { name: '宫', western: 'C5', freq: 523.25 },
];

type AudioCtor = typeof AudioContext;

interface ChimeRuntime {
  ctx: AudioContext | null;
  step: number;
  timers: Map<HTMLElement, number>;
}

const runtime: ChimeRuntime = { ctx: null, step: 0, timers: new Map() };

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (runtime.ctx && runtime.ctx.state !== 'closed') return runtime.ctx;
  try {
    const Ctor: AudioCtor | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return null;
    runtime.ctx = new Ctor();
    return runtime.ctx;
  } catch {
    return null;
  }
}

/** 敲一块石头：正弦基频 + 两条很轻的石磬泛音，指数衰减，所有节点结束后断开。 */
export function strikeStone(index: number): StoneNote {
  const note = STONE_NOTES[((index % STONE_NOTES.length) + STONE_NOTES.length) % STONE_NOTES.length];
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.26, now + 0.008);
      master.gain.exponentialRampToValueAtTime(0.08, now + 0.28);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);
      master.connect(ctx.destination);

      const partials: Array<{ ratio: number; gain: number; decay: number; type: OscillatorType }> = [
        { ratio: 1, gain: 1, decay: 1.75, type: 'sine' },
        { ratio: 2.0, gain: 0.22, decay: 0.9, type: 'sine' },
        { ratio: 3.01, gain: 0.08, decay: 0.45, type: 'triangle' },
      ];
      for (const p of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(note.freq * p.ratio, now);
        g.gain.setValueAtTime(p.gain, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + Math.max(p.decay, 1.8));
        osc.onended = () => {
          try { osc.disconnect(); g.disconnect(); } catch {}
        };
      }
      window.setTimeout(() => { try { master.disconnect(); } catch {} }, 2100);
    } catch {
      // 浏览器策略阻止发声时，视觉上仍然点亮石头，不抛异常。
    }
  }
  return note;
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.getAttribute('role') === 'textbox';
}

function flashStoneButton(button: HTMLElement | null, note: StoneNote): void {
  document.querySelectorAll<HTMLElement>('[data-stone-status]').forEach((el) => {
    el.textContent = `湖心石琴 · ${note.name}（${note.western}）`;
  });
  if (!button) return;
  button.classList.add('is-struck');
  const prev = runtime.timers.get(button);
  if (prev) window.clearTimeout(prev);
  const timer = window.setTimeout(() => {
    button.classList.remove('is-struck');
    runtime.timers.delete(button);
  }, 650);
  runtime.timers.set(button, timer);
}

function requestEgg(): void {
  try {
    document.dispatchEvent(new CustomEvent('lake:request-egg', { detail: { id: 'stone-chime' } }));
  } catch {}
}

let globalBound = false;
/** 在当前页面启用石琴；重复调用安全（按钮事件走 document 委托，天然支持后插入的石头）。 */
export function initStoneChime(): void {
  if (typeof document === 'undefined' || globalBound) return;
  globalBound = true;

  document.addEventListener('click', (event) => {
    const target = event.target as Element | null;
    const btn = target?.closest?.<HTMLElement>('[data-stone-note]') ?? null;
    if (!btn) return;
    const raw = Number(btn.dataset.stoneNote);
    const index = Number.isFinite(raw) ? Math.max(0, Math.min(STONE_NOTES.length - 1, Math.round(raw))) : 0;
    const note = strikeStone(index);
    flashStoneButton(btn, note);
    requestEgg();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'm' || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    if (document.querySelector('.cmd-backdrop.open')) return;
    if (document.body.classList.contains('trial-lightbox-open')) return;
    const idx = runtime.step % STONE_NOTES.length;
    runtime.step = (runtime.step + 1) % STONE_NOTES.length;
    const note = strikeStone(idx);
    const btn = document.querySelector<HTMLElement>(`[data-stone-note="${idx}"]`);
    flashStoneButton(btn, note);
    requestEgg();
  });
}
