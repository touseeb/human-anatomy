// Finds an organ or structure from what somebody types or says ("show me the left kidney", "gurda"). Used by the search box.
import { NAMES } from './menu.js';
import { HINDI } from './hindi.js';

// everyday words and Hindi in Latin letters -> organ or structure id
const ALSO = {
  heart: 'dil hriday hridaya दिल हार्ट', lungs: 'lung phephde fefde phephda फेफड़ा लंग्स', brain: 'dimag dimaag mastishk दिमाग ब्रेन', kidney: 'kidneys gurda gurde vrikk गुर्दा गुर्दे किडनी', bone: 'bones skeleton haddi haddiyan kankal हड्डी हड्डियां कंकाल', eyes: 'eye aankh ankh aankhen आंख आंखें',
  ear: 'ears kaan kan कान', muscle: 'muscles peshi peshiyan मांसपेशी मांसपेशियां', digestive: 'digestion gut pachan', endo: 'glands hormones endocrine', vessel: 'vessels blood vessel veins arteries', nerves: 'nerve nervous system nas',
  lymph: 'lymphatic immune system', reproductive: 'reproduction', tissues: 'tissue tissues',
  liver: 'jigar yakrit जिगर लिवर', stomach: 'pet tummy belly amashay पेट', 'large-intestine': 'colon badi aant', 'small-intestine': 'choti aant', oesophagus: 'food pipe esophagus gullet', trachea: 'windpipe wind pipe', larynx: 'voice box',
  tongue: 'jeebh जीभ', femur: 'thigh bone', patella: 'knee cap kneecap', clavicle: 'collar bone collarbone', scapula: 'shoulder blade', sternum: 'breast bone breastbone', cranium: 'skull', tibia: 'shin bone', humerus: 'upper arm bone',
  'true-ribs': 'rib ribs', 'gluteus-maximus': 'buttock', 'biceps-brachii': 'bicep biceps', 'triceps-brachii': 'tricep triceps', gastrocnemius: 'calf muscle', 'ear-tympanum': 'ear drum', 'rep-uterus': 'womb', 'rep-uterine-tube': 'fallopian tube',
  'bicuspid-valve': 'mitral valve', 'bl-rbc': 'red blood cell rbc', 'bl-platelets': 'platelet', bladder: 'urinary bladder', 'thyroid': 'thyroid gland', 'gall-bladder': 'gallbladder', 'hip-bone': 'pelvis hip', 'vertebral-column': 'spine backbone', 'molars': 'teeth tooth daant दांत',
};
const FILLER = new Set('show me the a an where is are my open go to please find take look at see of in and view dikhao dikha do mujhe kahan hai ka ki ke what whats i want can you tell about दिखाओ दिखा दिखाइए दो मुझे कहां है का की के को में खोलो'.split(' '));
const plain = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ँ/g, 'ं').replace(/['’]s?\b/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const stem = w => w.replace(/(?<=[a-z]{3})(es|s)$/, '').replace(/^oe/, 'e');
/** The words that matter in a name or a request. */
export const words = t => plain(t).split(' ').filter(w => w && !FILLER.has(w)).map(stem);

export function createFinder(ALL) {
  const list = [];
  const add = (hit, title, sub, names, bonus) => list.push({ ...hit, title, sub, bonus, names: names.filter(Boolean).map(words).filter(n => n.length) });
  // each everyday phrase is a name of its own: single words, and the whole string for two-word ones
  const also = id => (ALSO[id] ? [ALSO[id], ...ALSO[id].split(' ').filter(w => w.length > 2)] : []);
  for (const [o, [title, topic]] of Object.entries(NAMES)) add({ organ: o }, title, topic, [title, ...title.split(/&|\(|\)/), HINDI[ALL.find(s => (s.short ?? s.name) === title)?.id], ...also(o)], 6);
  const organs = new Set(list.map(e => e.title)); // the organ itself is in the list already
  for (const s of ALL) if (!organs.has(s.short ?? s.name)) add({ id: s.id }, s.short ?? s.name, `${NAMES[s.organ][0]} › ${s.kind}`, [s.name, s.short, s.name.replace(/\(.*?\)/g, ''), ...(s.name.match(/\((.*?)\)/)?.slice(1) ?? []), HINDI[s.id], ...(NAMES[s.id] ? [] : also(s.id))], s.levels.length ? 2 : 0);

  /** Best matches first; [] when nothing fits. */
  function find(text, max = 8) {
    const q = words(text);
    if (!q.length) return [];
    const score = names => Math.max(0, ...names.map(n => {
      if (n.join(' ') === q.join(' ')) return 100;
      const hit = q.filter(w => n.some(m => m === w)).length, part = q.filter((w, i) => w.length > 1 && !n.includes(w) && n.some(m => m.startsWith(w))).length;
      if (hit + part === q.length) return 60 + 30 * (hit + 0.6 * part) / Math.max(n.length, q.length); // everything asked for is in the name
      return n.every(m => q.includes(m)) ? 40 + 30 * n.length / q.length : 0; // the whole name is inside a longer sentence
    }));
    return list.map(e => { const s = score(e.names); return { ...e, score: s && s + e.bonus / 2 }; }).filter(e => e.score).sort((a, b) => b.score - a.score || a.title.length - b.title.length).slice(0, max);
  }

  // self-check, runs with the page: the phrases people really use
  for (const [t, want] of [['show me the heart', 'heart'], ['left kidney', 'left-kidney'], ['where is the stomach', 'stomach'], ['dil dikhao', 'heart'], ['wind pipe', 'trachea'], ['lungs', 'lungs'], ['mitral valve', 'bicuspid-valve'], ['medulla', 'medulla'], ['renal medulla', 'renal-medulla'], ['हृदय', 'heart'], ['दिल दिखाओ', 'heart'], ['मुझे गुर्दा दिखाओ', 'kidney'], ['qwerty', undefined]]) {
    const r = find(t)[0];
    console.assert((r?.organ ?? r?.id) === want, 'find:', t, '->', r?.organ ?? r?.id);
  }
  return find;
}

/** Magnifier button in the header: type a name, pick from the list. */
export function createSearch({ find, onPick }) {
  const btn = document.getElementById('find'), box = document.getElementById('find-pop'), input = document.getElementById('find-in'), out = document.getElementById('find-out');
  const close = () => { box.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const pick = r => { close(); onPick(r); };
  const draw = () => {
    const r = find(input.value);
    out.replaceChildren(...r.map(e => {
      const b = document.createElement('button');
      b.append(Object.assign(document.createElement('b'), { textContent: e.title }), Object.assign(document.createElement('small'), { textContent: e.sub }));
      b.onclick = () => pick(e);
      return b;
    }));
    if (!r.length && input.value.trim()) out.textContent = 'Nothing found. Try another word.';
  };
  btn.onclick = () => {
    if (!box.hidden) return close();
    box.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    input.value = '';
    draw();
    input.focus();
  };
  input.oninput = draw;
  input.onkeydown = e => { const r = e.key === 'Enter' && find(input.value)[0]; if (r) pick(r); };
  addEventListener('pointerdown', e => !box.hidden && !box.contains(e.target) && !btn.contains(e.target) && close());
  addEventListener('keydown', e => e.key === 'Escape' && close());
}
