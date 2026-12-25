import { newProgress, type Progress } from './mission';

const KEY = 'letter-launch';

export function load(): Progress {
  const saved = localStorage.getItem(KEY);
  return saved ? { ...newProgress(), ...JSON.parse(saved) } : newProgress();
}

export const save = (progress: Progress) => localStorage.setItem(KEY, JSON.stringify(progress));
