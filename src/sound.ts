let muted = false;
let audio: AudioContext | undefined;

export function setMuted(value: boolean) {
  muted = value;
  if (muted) speechSynthesis.cancel();
}

/** Browsers only allow sound after a tap, so call this from one. */
export function wakeSound() {
  audio ??= new AudioContext();
  void audio.resume();
}

/** Speaks, and resolves when finished. Also resolves on a timer, because iPad speech sometimes never reports its end. */
export function say(text: string): Promise<void> {
  speechSynthesis.cancel();
  return new Promise((resolve) => {
    setTimeout(resolve, 700 + text.length * (muted ? 45 : 85));
    if (muted) return;
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = 'en-US';
    speech.rate = 0.9;
    speech.onend = () => resolve();
    speechSynthesis.speak(speech);
  });
}

export const stopTalking = () => speechSynthesis.cancel();

function notes(pitches: number[], volume: number) {
  if (muted || !audio) return;
  pitches.forEach((pitch, i) => {
    const start = audio!.currentTime + i * 0.1;
    const tone = audio!.createOscillator();
    const gain = audio!.createGain();
    tone.type = 'triangle';
    tone.frequency.value = pitch;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
    tone.connect(gain).connect(audio!.destination);
    tone.start(start);
    tone.stop(start + 0.35);
  });
}

export const strokeSound = () => notes([523, 784], 0.15);
export const starSound = () => notes([523, 659, 784, 1047], 0.2);
