// Voice control with the browser's own speech recognition (Chrome, Edge, Safari; not Firefox). Needs https or localhost.
// Chrome and Edge send the sound to their own speech service, so it starts only after a tap, shows that it is on, and pauses while the page is hidden.
// Computers: after the tap it keeps listening, and does so again on the next visit until it is tapped off. The first request after a tap needs
// no name, later ones start with "bio teach" ("bio teach, show me the kidney").
// Phones: one tap = one request (their recognizer beeps at every restart).

// "bio teach" and what recognizers make of it (Chrome wrote "beauty", "by your teach", "Biotech"; with noise "party", "why you teach", "biotic")
const NAME = /(?:\b(?:bio?|bayo|vio|via|video|bye?|buy(?:er)?|why|be|b)[\s.-]*(?:(?:a|o|you|your|are|our|the)\s+)?(?:teach\w*|tech|teeth|teat|tea|titch|touch|peach|each)\b|\b(?:beauty|party|biotic|biote)\b|(?:बायो|बाय|वायो|भाई)\s*(?:टीचर|टीच|टेक|टिच|टच)|ब्यूटी)[\s,.!?।]*/i;
const ASK = /\b(?:show me|show|open|go to|take me to|zoom)\b.+/i; // a clear request, even when the name before it came out as something else
/** Guesses of one phrase -> what follows the name, best guess first; null = the name was not said; [] = only the name */
export function called(heard) {
  const after = heard.filter(t => NAME.test(t)).map(t => t.slice(t.search(NAME) + t.match(NAME)[0].length).trim());
  return after.length ? after.filter(Boolean) : null;
}
for (const [t, want] of [['bio teach show me the kidney', 'show me the kidney'], ['hey Biotech, the heart', 'the heart'], ['beauty show me the kidney', 'show me the kidney'], ['by your teach zoom in', 'zoom in'], ['B.Tech show me the brain', 'show me the brain'],
  ['why you teach show me the brain', 'show me the brain'], ['party, the lungs', 'the lungs'], ['Bio-Teacher', ''], ['बायो टीच दिल दिखाओ', 'दिल दिखाओ'], ['show me the biceps', null], ['teach me biology', null], ['the baby reaches', null]])
  console.assert((called([t]) && called([t]).join()) === want, 'voice:', t);

const KEY = 'voice-on';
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
    if (!asked && Date.now() > open) { // no name: act only on a clear request for something we have
      const plain = heard.map(t => t.match(ASK)?.[0]).filter(Boolean), did = plain.length && await run(plain);
      if (did) tell(`“${did.text}” → ${did.title}`, 5000);
      else if (heard[0].trim().split(/\s+/).length < 8) tell(`I heard “${heard[0].trim()}”. Start with “bio teach”.`, 3000);
      return;
    }
    if (asked && !asked.length) { open = Date.now() + 8000; return tell('Yes? Say a part, like “the kidney”.', 8000); }
    open = 0;
    const did = await run(asked ?? heard);
    tell(did ? `“${did.text}” → ${did.title}` : `“${(asked ?? heard)[0]}”: nothing found. Try “show me the heart”.`, 5000);
  };
  const listen = () => {
    const r = rec = new Rec(), began = Date.now();
    let heard = false, done = 0, pause = 0; // done: results already answered
    r.lang = lang();
    r.maxAlternatives = 5;
    r.continuous = r.interimResults = stay;
    r.onresult = e => {
      heard = true;
      clearTimeout(pause);
      const all = [...e.results];
      for (; done < all.length && all[done].isFinal !== false; done++) hear([...all[done]].map(a => a.transcript.trim()));
      const live = all.slice(done).map(x => x[0].transcript).join('').trim();
      if (!live) return;
      tell(`… ${live.split(/\s+/).slice(-9).join(' ')}`, 3000);
      // with noise in the room the recognizer never calls a phrase finished: a pause of 1.2 s ends it here
      pause = setTimeout(() => {
        const asked = called([live]);
        if (r !== rec || !(asked || ASK.test(live) || Date.now() < open)) return;
        hear([live]);
        if (asked && !asked.length) return; // only the name so far: the request may still follow
        done = Infinity;
        r.abort(); // onend starts a fresh one
      }, 1200);
    };
    r.onerror = e => {
      if (r !== rec || (stay && ['no-speech', 'aborted'].includes(e.error))) return; // silence is fine while it stays on
      heard = true;
      stop();
      tell(WHY[e.error] ?? `Voice stopped: ${e.error}`, 7000);
    };
    r.onend = () => { // recognizers end by themselves after a while
      clearTimeout(pause);
      if (r !== rec) return;
      if (on && stay) return setTimeout(() => on && r === rec && listen(), Date.now() - began < 1000 ? 1000 : 50);
      stop();
      if (!heard) tell(WHY['no-speech'], 5000);
    };
    try { r.start(); } catch (e) { stop(); tell(`Voice stopped: ${e.message}`, 7000); }
  };
  const keep = v => { try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { /* storage is off */ } };
  const kept = () => { try { return stay && localStorage.getItem(KEY) === '1'; } catch { return false; } };
  btn.onclick = () => {
    if (on) { keep(false); stop(); return tell('Stopped listening.', 2000); }
    on = true;
    keep(stay);
    open = stay ? Date.now() + 10000 : Infinity;
    btn.setAttribute('aria-pressed', 'true');
    tell(lang().startsWith('hi') ? 'सुन रहा है… जैसे “दिल दिखाओ”' : stay ? 'Listening… say “show me the heart”. After that, start with “bio teach”. Tap again to stop.' : 'Listening… try “show me the heart”', stay ? 10000 : 0);
    listen();
  };
  // left on last time and the microphone is still allowed: listen again without a tap
  const resume = async () => {
    if (!kept() || on || document.hidden) return;
    const mic = await navigator.permissions?.query({ name: 'microphone' }).catch(() => null);
    if (mic?.state !== 'granted' || on || document.hidden) return;
    on = true;
    open = 0;
    btn.setAttribute('aria-pressed', 'true');
    tell('Listening. Say “bio teach, show me the heart”. Tap the microphone to stop.', 5000);
    listen();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); else if (on) { stop(); say.hidden = true; } });
  resume();
}
