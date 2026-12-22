// Voice control with the browser's own speech recognition (Chrome, Edge, Safari; not Firefox). Needs https or localhost.
// Chrome and Edge send the sound to their own speech service. One tap = one request: "show me the left kidney", "inside the heart", "zoom in", "whole body", "close".
export function createVoice({ run, lang }) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = document.getElementById('voice'), say = document.getElementById('voice-say');
  if (!Rec) { btn.hidden = true; return; }
  let rec = null, timer = 0;
  const tell = (text, ms) => { say.textContent = text; say.hidden = false; clearTimeout(timer); if (ms) timer = setTimeout(() => (say.hidden = true), ms); };
  const WHY = {
    'not-allowed': 'The microphone is blocked. Allow it for this page in the browser, then tap the microphone again.',
    'service-not-allowed': 'This browser does not allow voice input here.',
    'audio-capture': 'No microphone was found.',
    'no-speech': 'I did not hear anything. Tap the microphone and speak.',
    network: 'Voice needs an internet connection.',
  };
  btn.onclick = () => {
    if (rec) return rec.abort();
    let answered = false;
    rec = new Rec();
    rec.lang = lang();
    rec.maxAlternatives = 5;
    rec.onresult = async e => {
      answered = true;
      const heard = [...e.results[0]].map(a => a.transcript);
      const did = await run(heard);
      tell(did ? `“${did.text}” → ${did.title}` : `“${heard[0]}”: nothing found. Try “show me the heart”.`, 5000);
    };
    rec.onerror = e => { answered = true; if (e.error === 'aborted') say.hidden = true; else tell(WHY[e.error] ?? `Voice stopped: ${e.error}`, 7000); };
    rec.onend = () => { rec = null; btn.setAttribute('aria-pressed', 'false'); if (!answered) tell(WHY['no-speech'], 5000); };
    try { rec.start(); } catch (e) { rec = null; return tell(`Voice stopped: ${e.message}`, 7000); }
    btn.setAttribute('aria-pressed', 'true');
    tell(lang().startsWith('hi') ? 'सुन रहा है… जैसे “दिल दिखाओ”' : 'Listening… try “show me the heart”');
  };
}
