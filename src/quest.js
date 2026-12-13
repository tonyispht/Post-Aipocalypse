// Who turned the lights on? The story state (saved per city) and what to do next. Pure apart from localStorage.
import { PARTS } from './watch.js';

export const QUEST_KEY = 'postai-quest';

export const fresh = (seed) => ({ seed, parts: PARTS.map(() => false), called: false, traced: false, done: false });

export function loadQuest(seed) {
  try {
    const s = JSON.parse(localStorage.getItem(QUEST_KEY));
    if (s && s.seed === seed && Array.isArray(s.parts)) return { ...fresh(seed), ...s };
  } catch { /* nothing saved, or storage is blocked */ }
  return fresh(seed);
}
export function saveQuest(q) { try { localStorage.setItem(QUEST_KEY, JSON.stringify(q)); } catch { /* storage is blocked */ } }
export function clearQuest() { try { localStorage.removeItem(QUEST_KEY); } catch { /* storage is blocked */ } }

export const partCount = (q) => q.parts.filter(Boolean).length;
export const hasRadio = (q) => partCount(q) === PARTS.length;

/** { text, stage } for the line under the place name. */
export function objective(q, hqOpen) {
  if (q.done) return { stage: 'done', text: 'The dream is yours. 🕊 or G to fly.' };
  if (q.traced) return { stage: 'mountain', text: 'Follow the signal north to the mountain top' };
  if (!hasRadio(q)) return { stage: 'parts', text: `Who turned the lights on? Radio parts ${partCount(q)}/${PARTS.length}: climb the watchtowers` };
  if (!q.called) return { stage: 'call', text: 'Call for help on the radio (📻 or R)' };
  if (!hqOpen) return { stage: 'hq', text: 'Get into the security room. Someone wrote the code down.' };
  return { stage: 'console', text: 'Security room: shut down the cameras at the console' };
}
