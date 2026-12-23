// Voice control with the browser's own speech recognition (Chrome, Edge, Safari; not Firefox). Needs https or localhost.
// Chrome and Edge send the sound to their own speech service, so it listens only after a tap, shows it, and stops when the page is hidden.
// Computers: after the tap it keeps listening; the first request needs no name, later ones start with "bio teach" ("bio teach, show me the kidney").
// Phones: one tap = one request (their recognizer beeps at every restart).

// "bio teach" and what recognizers make of it
const NAME = /(?:\b(?:bio|via|by a|buy a)[\s-]*(?:teach(?:er|es|ers|ing)?|tech|titch)\b|बायो\s*(?:टीचर|टीच|टेक|टिच))[\s,.!?।]*/i;
/** Guesses of one phrase -> what follows the name, best guess first; null = the name was not said; [] = only the name */
export function called(heard) {
  const after = heard.filter(t => NAME.test(t)).map(t => t.slice(t.search(NAME) + t.match(NAME)[0].length).trim());
  return after.length ? after.filter(Boolean) : null;
}
for (const [t, want] of [['bio teach show me the kidney', 'show me the kidney'], ['hey Biotech, the heart', 'the heart'], ['Bio-Teacher', ''], ['बायो टीच दिल दिखाओ', 'दिल दिखाओ'], ['show me the biceps', null], ['teach me biology', null]])
  console.assert((called([t]) && called([t]).join()) === want, 'voice:', t);

export function createVoice({ run, lang, stay }) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = document.getElementById('voice'), say = document.getElementById('voice-say');
  if (!Rec) { btn.hidden = true; return; }
  let rec = null, on = false, open = 0, timer = 0; // open: until then a request needs no name
  const tell = (text, ms) => { say.textContent = text; say.hidden = false; clearTimeout(timer); if (ms) timer = setTimeout(() => (say.hidden = true), ms); };
  const WHY = {
    'not-allowed': 'The microphone is blocked. Allow it for this page in the browser, then tap the microphone again.',
    'service-not-allowed': 'This browser does not allow voice input here.',
    'audio-capture': 'No microphone was found.',
    'no-speech': 'I did not hear anything. Tap the microphone and speak.',
    network: 'Voice needs an internet connection.',
  };
  const stop = () => { on = false; btn.setAttribute('aria-pressed', 'false'); const r = rec; rec = null; r?.abort(); };
  const hear = async heard => {
    const asked = called(heard);
    if (!asked && Date.now() > open) return; // not for us: say nothing, show nothing
    if (asked && !asked.length) { open = Date.now() + 8000; return tell('Yes? Say a part, like “the kidney”.', 8000); }
    open = 0;
    const did = await run(asked ?? heard);
    tell(did ? `“${did.text}” → ${did.title}` : `“${(asked ?? heard)[0]}”: nothing found. Try “show me the heart”.`, 5000);
  };
  const listen = () => {
    const r = rec = new Rec(), began = Date.now();
    let heard = false;
    r.lang = lang();
    r.maxAlternatives = 5;
    r.continuous = stay;
    r.onresult = e => {
      heard = true;
      for (let i = e.resultIndex ?? 0; i < e.results.length; i++) if (e.results[i].isFinal !== false) hear([...e.results[i]].map(a => a.transcript));
    };
    r.onerror = e => {
      if (r !== rec || (stay && e.error === 'no-speech')) return; // silence is fine while it stays on
      heard = true;
      stop();
      tell(WHY[e.error] ?? `Voice stopped: ${e.error}`, 7000);
    };
    r.onend = () => { // recognizers end by themselves after a while
      if (r !== rec) return;
      if (on && stay) return setTimeout(() => on && r === rec && listen(), Date.now() - began < 1000 ? 1000 : 50);
      stop();
      if (!heard) tell(WHY['no-speech'], 5000);
    };
    try { r.start(); } catch (e) { stop(); tell(`Voice stopped: ${e.message}`, 7000); }
  };
  btn.onclick = () => {
    if (on) { stop(); return tell('Stopped listening.', 2000); }
    on = true;
    open = Date.now() + 10000;
    btn.setAttribute('aria-pressed', 'true');
    tell(lang().startsWith('hi') ? 'सुन रहा है… जैसे “दिल दिखाओ”' : stay ? 'Listening… say “show me the heart”. After that, start with “bio teach”. Tap again to stop.' : 'Listening… try “show me the heart”', stay ? 10000 : 0);
    listen();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) { stop(); say.hidden = true; } });
}
