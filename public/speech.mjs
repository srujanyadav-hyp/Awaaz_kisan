const speechLocale = language => language === 'te' ? 'te-IN' : 'en-IN';

export function createNarration(host, status) {
  const synthesis = host.speechSynthesis;
  let speaking;
  let timer;

  function stop() {
    clearTimeout(timer);
    if (speaking) {
      speaking = null;
      synthesis.cancel();
    }
    status('waiting');
  }

  function read(text, language, unavailable) {
    stop();
    if (!text) return;
    const locale = speechLocale(language);
    const voices = synthesis?.getVoices().filter(voice => voice.lang.toLowerCase().split(/[-_]/u)[0] === language);
    const voice = voices?.find(item => item.lang.toLowerCase().replace('_', '-') === locale.toLowerCase()) || voices?.[0];
    if (!voice || typeof host.SpeechSynthesisUtterance !== 'function') {
      unavailable();
      return;
    }
    const utterance = new host.SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.9;
    const finish = failed => {
      if (speaking !== utterance) return;
      if (failed) {
        stop();
        unavailable();
      } else {
        speaking = null;
        stop();
      }
    };
    speaking = utterance;
    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(true);
    status('speaking');
    timer = setTimeout(() => finish(true), 45000);
    try { synthesis.speak(utterance); } catch { finish(true); }
  }

  return { read, stop };
}
