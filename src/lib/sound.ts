let muted = false;
let audioCtx: AudioContext | null = null;

export function isSoundMuted(): boolean {
  return muted;
}

export function setSoundMuted(value: boolean) {
  muted = value;
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem('bc_muted', value ? '1' : '0'); } catch { /* ignore */ }
  }
}

export function initSoundPreference(): boolean {
  if (typeof localStorage !== 'undefined') {
    try { muted = localStorage.getItem('bc_muted') === '1'; } catch { /* ignore */ }
  }
  return muted;
}

export function playCue(kind: 'tap' | 'join' | 'vote' | 'start' | 'reveal' | 'win') {
  if (muted || typeof window === 'undefined') return;
  const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  try {
    audioCtx ??= new AudioCtor();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    const now = audioCtx.currentTime;
    const notes: Record<typeof kind, [number, number, number][]> = {
      tap: [[520, 0, 0.05]],
      join: [[440, 0, 0.07], [660, 0.07, 0.09]],
      vote: [[587, 0, 0.06], [880, 0.06, 0.08]],
      start: [[392, 0, 0.08], [523, 0.09, 0.08], [784, 0.18, 0.14]],
      reveal: [[440, 0, 0.07], [554, 0.08, 0.07], [659, 0.16, 0.09], [880, 0.25, 0.18]],
      win: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.09], [1046, 0.28, 0.22]]
    };
    for (const [freq, offset, dur] of notes[kind]) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.08, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur);
    }
  } catch {
    // Ignore audio context restrictions.
  }
}
