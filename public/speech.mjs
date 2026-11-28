export function createSpeech(host, { status, error, answer }) {
  const Recognition = host.SpeechRecognition || host.webkitSpeechRecognition;
  const synthesis = host.speechSynthesis;
  let recognition;
  let utterance;
  let timer;
  let generation = 0;
  let emptyReplies = 0;

  function stop() {
    generation++;
    clearTimeout(timer);
    const previous = recognition;
    recognition = null;
    try { previous?.abort(); } catch { /* Already closed by the browser. */ }
    if (utterance) {
      utterance = null;
      synthesis.cancel();
    }
  }

  function listen(lang, current) {
    if (current !== generation) return;
    if (!Recognition) return error('unsupported');
    let engine;
    try { engine = new Recognition(); } catch { return error('micError'); }
    recognition = engine;
    engine.lang = lang;
    engine.continuous = false;
    engine.interimResults = false;
    engine.maxAlternatives = 1;
    let transcript = '';
    const expires = () => {
      if (recognition !== engine) return;
      stop();
      error('noSpeech');
    };
    engine.onstart = () => {
      if (recognition !== engine) return;
      clearTimeout(timer);
      status('listening');
      timer = setTimeout(expires, 25000);
    };
    engine.onresult = event => {
      if (recognition !== engine) return;
      transcript = Array.from(event.results).filter(result => result.isFinal).map(result => result[0]?.transcript).filter(Boolean).join(' ').trim();
    };
    engine.onerror = event => {
      const failure = event.error;
      if (recognition !== engine || failure === 'no-speech') return;
      stop();
      error(['not-allowed', 'service-not-allowed'].includes(failure) ? 'denied' : 'micError');
    };
    engine.onend = () => {
      if (recognition !== engine) return;
      recognition = null;
      clearTimeout(timer);
      if (transcript) {
        emptyReplies = 0;
        answer(transcript);
      } else if (++emptyReplies < 2) {
        listen(lang, current);
      } else {
        error('noSpeech');
      }
    };
    status('micReady');
    timer = setTimeout(expires, 15000);
    try { engine.start(); } catch {
      stop();
      error('micError');
    }
  }

  function prompt(text, lang, next = () => {}, unavailable = () => {}) {
    stop();
    emptyReplies = 0;
    const current = generation;
    let finished = false;
    const complete = failed => {
      if (finished || current !== generation) return;
      finished = true;
      clearTimeout(timer);
      const previous = utterance;
      utterance = null;
      if (failed && previous) synthesis.cancel();
      if (failed) unavailable();
      next(current);
    };
    const matches = synthesis?.getVoices().filter(voice =>
      voice.lang.toLowerCase().split(/[-_]/u)[0] === lang.slice(0, 2));
    const voice = matches?.find(item => item.lang.toLowerCase().replace('_', '-') === lang.toLowerCase()) || matches?.[0];
    if (!voice || typeof host.SpeechSynthesisUtterance !== 'function') return complete(true);
    utterance = new host.SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9;
    utterance.onend = () => complete(false);
    utterance.onerror = () => complete(true);
    status('speaking');
    timer = setTimeout(() => complete(true), 45000);
    try { synthesis.speak(utterance); } catch { complete(true); }
  }

  return {
    supported: Boolean(Recognition), stop,
    ask(text, lang, microphone, unavailable) {
      prompt(text, lang, current => {
        if (microphone) listen(lang, current);
        else status('waiting');
      }, unavailable);
    },
  };
}
