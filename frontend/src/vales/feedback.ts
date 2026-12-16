// Señales para el mesón: sonido y vibración distintos para "entregar" y "no entregar".
let audio: AudioContext | null = null;

function tone(freqs: number[], duration = 0.12) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio = audio ?? new Ctx();
    let t = audio.currentTime;
    for (const f of freqs) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = f;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + duration);
      t += duration * 0.9;
    }
  } catch {
    /* sin audio */
  }
}

export function feedbackOk() {
  tone([880, 1320]);
  navigator.vibrate?.(60);
}

export function feedbackNo() {
  tone([330, 220], 0.18);
  navigator.vibrate?.([120, 80, 120]);
}

/** Desbloquea el audio en iOS: debe llamarse dentro de un toque del usuario. */
export function primeAudio() {
  tone([1], 0.01);
}
