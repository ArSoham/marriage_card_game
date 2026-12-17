"use client";

import { useSyncExternalStore } from "react";

export type SoundName = "select" | "draw" | "discard" | "deal" | "maal" | "turn" | "win" | "lose" | "error" | "chat" | "group";

const KEY = "vandol.sound";
let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

const enabled = () => typeof window !== "undefined" && localStorage.getItem(KEY) !== "off";

export function setSound(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
  listeners.forEach((l) => l());
  if (on) play("select");
}

export function useSoundOn() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    enabled,
    () => true,
  );
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function tone(a: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.15, slideTo?: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(a.destination);
  o.start(start);
  o.stop(start + dur + 0.02);
}

// A short burst of filtered noise: the "swish" of a card.
function swish(a: AudioContext, start: number, dur = 0.12, vol = 0.25, freq = 2400) {
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(start);
}

export function play(name: SoundName) {
  if (!enabled()) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  switch (name) {
    case "select":
      return tone(a, 880, t, 0.06, "triangle", 0.08);
    case "group":
      return (tone(a, 660, t, 0.07, "triangle", 0.08), tone(a, 990, t + 0.06, 0.08, "triangle", 0.08));
    case "draw":
      return swish(a, t, 0.14, 0.3, 1800);
    case "discard":
      return (swish(a, t, 0.1, 0.3, 3000), tone(a, 140, t + 0.05, 0.12, "sine", 0.2));
    case "deal":
      for (let i = 0; i < 8; i++) swish(a, t + i * 0.07, 0.06, 0.18, 2600 + i * 60);
      return;
    case "maal":
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(a, f, t + i * 0.09, 0.5, "triangle", 0.1));
      return;
    case "turn":
      return (tone(a, 587, t, 0.12, "sine", 0.12), tone(a, 880, t + 0.12, 0.2, "sine", 0.12));
    case "win":
      [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.12, 0.3, "square", 0.05));
      return;
    case "lose":
      [392, 349, 311, 262].forEach((f, i) => tone(a, f, t + i * 0.16, 0.3, "triangle", 0.08));
      return;
    case "error":
      return tone(a, 180, t, 0.18, "sawtooth", 0.06, 120);
    case "chat":
      return tone(a, 1200, t, 0.08, "sine", 0.07, 1500);
  }
}
