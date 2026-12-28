import levels from '@/content/sound-levels.json';
import names from '@/content/samples.json';
import soundsJson from '@/content/sounds.json';
import { numberSound } from './numbers';

/* Ported from the approved design (design/kit). Every sound is plain data: [sample, note, start, volume, options].
   Options: p pan, w room, d length, a fade in, r speed, bend semitones to slide, lp soften. */
type Opts = { t?: number; g?: number; p?: number; w?: number; d?: number; a?: number; r?: number; bend?: number; lp?: number };
export type SoundEvent = [name: string, note: number | null, start: number, volume: number, options: Opts];
type QuestionSounds = { ask: SoundEvent[]; tap: SoundEvent[]; show: { len: number; ev: SoundEvent[] }[]; end: SoundEvent[] };
const SOUNDS = soundsJson as unknown as Record<string, QuestionSounds>;
const LEVELS = levels as Record<string, number>;
const MIX = 0.78;

const pitches = new Map<string, number[]>();
for (const n of names) {
  const m = /^([a-z]{3})(\d+)$/.exec(n);
  if (m) pitches.set(m[1], [...(pitches.get(m[1]) ?? []), +m[2]]);
}
/** The recorded note closest to the one asked for. */
function nearest(voice: string, note: number) {
  const all = pitches.get(voice);
  return all?.reduce((a, b) => (Math.abs(b - note) < Math.abs(a - note) ? b : a));
}
const sampleOf = ([name, note]: SoundEvent) => (note == null ? name : `${name}${nearest(name, note)}`);

const INTERFACE = ['popM', 'popS', 'cloth'];
const chord = (voice: string, notes: number[]) => notes.map((n) => `${voice}${nearest(voice, n)}`);

export class Sound {
  private ctx?: AudioContext;
  private master?: GainNode;
  private dry?: AudioNode;
  private room?: AudioNode;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<void>>();
  private vol = 1;
  muted = false;

  /** Loads what is needed next, so a phone does not download every sound at the start. */
  private fetch(list: string[]) {
    const Offline = window.OfflineAudioContext;
    if (!Offline) return;
    for (const n of new Set(list)) {
      if (this.loading.has(n)) continue;
      this.loading.set(
        n,
        fetch(`/sounds/${n}.mp3`)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
          .then((b) => new Offline(2, 1, 44100).decodeAudioData(b))
          .then((b) => void this.buffers.set(n, b))
          .catch(() => void this.loading.delete(n)), // a missing sound is not worth stopping for; try again next time
      );
    }
  }
  prepareInterface() {
    this.fetch([...INTERFACE, ...chord('bas', [36]), ...chord('vib', [60, 67, 72, 79, 84, 86, 91]), ...chord('mar', [60, 67, 72])]);
  }
  prepare(question: string) {
    const s = SOUNDS[question];
    if (question === 'q044') this.fetch(['whoosh', 'popS', 'tockHi', ...(pitches.get('mar') ?? []).map((p) => `mar${p}`)]);
    this.fetch([...s.ask, ...s.tap, ...s.end, ...s.show.flatMap((x) => x.ev)].map(sampleOf));
  }
  prepareResults(questions: string[]) {
    this.fetch([
      ...questions.flatMap((q) => SOUNDS[q].end.map(sampleOf)),
      ...['mar', 'piz', 'hrp', 'glk'].flatMap((v) => (pitches.get(v) ?? []).map((p) => `${v}${p}`)),
    ]);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 1;
  }
  close() {
    void this.ctx?.close();
    this.ctx = undefined;
  }

  private open(): AudioContext | null {
    if (this.muted || !window.AudioContext) return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.desk(this.ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Mixing desk: gentle tone, light compression and a small synthetic room. */
  private desk(c: AudioContext) {
    const low = c.createBiquadFilter(), high = c.createBiquadFilter(), squeeze = c.createDynamicsCompressor();
    const room = c.createConvolver(), wet = c.createGain(), master = c.createGain();
    low.type = 'lowshelf'; low.frequency.value = 140; low.gain.value = 0.5;
    high.type = 'highshelf'; high.frequency.value = 5200; high.gain.value = -5;
    squeeze.threshold.value = -16; squeeze.ratio.value = 2.6; squeeze.attack.value = 0.012; squeeze.release.value = 0.24;
    const rate = c.sampleRate, n = Math.floor(rate * 2.2), ir = c.createBuffer(2, n, rate), pre = Math.floor(rate * 0.016);
    for (let h = 0; h < 2; h++) {
      const d = ir.getChannelData(h);
      let y = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / rate, a = 0.55 * Math.exp(-t * 2.4) + 0.05;
        y += a * (Math.random() * 2 - 1 - y);
        d[i] = y * Math.exp(-t * 3.1);
      }
      [0.011, 0.019, 0.027, 0.041].forEach((t, q) => {
        d[pre + Math.floor(rate * (t + h * 0.0035))] += (q % 2 ? -1 : 1) * (0.5 - q * 0.09);
      });
    }
    room.buffer = ir;
    wet.gain.value = 0.85;
    room.connect(wet).connect(low).connect(high).connect(squeeze).connect(master).connect(c.destination);
    this.master = master;
    this.dry = low;
    this.room = room;
  }

  private hit(name: string, o: Opts = {}) {
    const c = this.open(), buffer = this.buffers.get(name);
    if (!c || !buffer) return;
    const t = c.currentTime + 0.012 + (o.t ?? 0) + Math.random() * 0.005;
    const src = c.createBufferSource(), gain = c.createGain(), soft = c.createBiquadFilter(), pan = c.createStereoPanner(), send = c.createGain();
    const v = (o.g ?? 0.4) * this.vol * MIX * (0.93 + Math.random() * 0.14);
    src.buffer = buffer;
    src.playbackRate.value = o.r ?? 1;
    if (o.bend) {
      src.playbackRate.setValueAtTime(o.r ?? 1, t);
      src.playbackRate.exponentialRampToValueAtTime((o.r ?? 1) * 2 ** (o.bend / 12), t + (o.d ?? 1));
    }
    soft.type = 'lowpass';
    soft.frequency.setValueAtTime(o.lp ?? 16000, t);
    gain.gain.setValueAtTime(v, t);
    if (o.a) {
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(v, t + o.a);
    }
    if (o.d) {
      gain.gain.setValueAtTime(v, t + Math.max(o.a ?? 0, o.d * 0.7));
      gain.gain.linearRampToValueAtTime(0.0001, t + o.d);
    }
    pan.pan.value = o.p ?? 0;
    send.gain.value = o.w ?? 0.2;
    src.connect(soft).connect(gain).connect(pan);
    pan.connect(this.dry!);
    pan.connect(send).connect(this.room!);
    src.start(t);
    if (o.d) src.stop(t + o.d + 0.05);
  }
  private note(voice: string, midi: number, o: Opts) {
    const near = nearest(voice, midi);
    if (near != null) this.hit(`${voice}${near}`, { ...o, r: 2 ** ((midi - near) / 12) });
  }
  private play(events: SoundEvent[], volume = 1, at = 0, pan?: number) {
    this.vol = volume;
    for (const [n, m, t, v, o] of events) {
      const x: Opts = { ...o, t: t + at, g: v, ...(pan == null ? {} : { p: pan }) };
      if (m == null) this.hit(n, x);
      else this.note(n, m, x);
    }
    this.vol = 1;
  }

  /** The shared result signature: two notes when common, five when rare. */
  private signature(pct: number, t: number) {
    const notes = pct >= 50 ? [60, 67] : pct >= 20 ? [67, 72, 79] : [72, 79, 84, 86, 91];
    const rare = pct < 20;
    notes.forEach((m, i) =>
      this.note('vib', m, { t: t + i * 0.085, g: rare ? 0.24 : 0.2, p: (i / (notes.length - 1) - 0.5) * 0.7, w: rare ? 0.6 : 0.35 }),
    );
    this.note('bas', 36, { t, g: 0.4, w: 0.1 });
  }

  ask(q: string) {
    this.play(SOUNDS[q].ask, LEVELS[`${q}.ask`]);
  }
  tap(q: string, k: number) {
    this.play(SOUNDS[q].tap, LEVELS[`${q}.tap`], 0, q === 'q001' ? [-0.5, 0.5, 0][k] : undefined);
  }
  /** `typed`: a number the player typed that is not one of the listed answers. It has its own sound. */
  show(q: string, k: number, pct: number, typed?: string) {
    const own = typed == null ? null : numberSound(typed), s = own ?? SOUNDS[q].show[k];
    this.play(s.ev, own ? own.level : LEVELS[`${q}.show${k}`]);
    this.signature(pct, s.len);
  }
  start() {
    [60, 67, 72].forEach((m, i) => this.note('mar', m, { t: i * 0.09, g: 0.24, w: 0.35, lp: 3200 }));
  }
  /** Your five rarest answers play their phrases, rarest last. */
  rank(rarest: string[], rarity: number) {
    let t = 0.02;
    for (const q of rarest.slice(0, 5).reverse()) {
      this.play(SOUNDS[q].end, 1.15, t);
      t += 0.32;
    }
    this.signature(rarity, t + 0.08);
  }
  row(q: string) {
    this.play(SOUNDS[q].end, 2);
  }
  turn() {
    this.vol = 5;
    this.hit('popS', { g: 0.4 });
    this.vol = 1;
  }
  wait(players: number) {
    const n = Math.min(players, 14);
    for (let i = 0; i < n; i++)
      this.note('piz', [60, 64, 67, 72, 76][i % 5] + (i > 9 ? 12 : 0), { t: 0.05 + i * 0.09, g: 0.3, p: Math.sin(i * 2.1) * 0.7, w: 0.3 });
    this.note('mar', 72, { t: 0.15 + n * 0.09, g: 0.3, w: 0.4 });
  }
  /** The steps climb while the room empties, and the last one is left ringing alone. */
  step(j: number, last: number) {
    if (j === 0) {
      [48, 55, 62, 69, 76].forEach((m, i) => this.note('hrp', m, { t: i * 0.05, g: 0.3, w: 0.45, p: (i / 4 - 0.5) * 0.8 }));
      return;
    }
    this.vol = 1.2;
    if (j < last) {
      this.hit('cloth', { g: 0.34, p: j % 2 ? -0.5 : 0.5 });
      this.note('piz', 57 + Math.min(j, 12) * 3, { t: 0.04, g: 0.42, w: 0.35 });
      this.note('hrp', 45 + Math.min(j, 12) * 3, { t: 0.04, g: 0.26, w: 0.5 });
    } else {
      this.hit('cloth', { g: 0.3 });
      this.note('bas', 36, { t: 0.05, g: 0.42, w: 0.15 });
      [72, 79, 84].forEach((m, i) => this.note('vib', m, { t: 0.08 + i * 0.09, g: 0.2, w: 0.7 }));
      this.note('glk', 91, { t: 0.42, g: 0.22, w: 0.8 });
      this.hit('popM', { t: 0.05, g: 0.4 });
    }
    this.vol = 1;
  }
  self() {
    this.vol = 1.3;
    this.hit('popM', { g: 0.35, w: 0.2 });
    [67, 72, 76, 79, 84].forEach((m, i) => this.note('mar', m, { t: 0.05 + i * 0.08, g: 0.24, p: (i / 4 - 0.5) * 0.8, w: 0.35, lp: 5000 }));
    this.note('bas', 36, { t: 0.45, g: 0.44, w: 0.12 });
    [60, 67, 72, 79].forEach((m, i) => this.note('vib', m, { t: 0.47 + i * 0.05, g: 0.18, w: 0.6, p: (i / 3 - 0.5) * 0.7 }));
    this.vol = 1;
  }
}
