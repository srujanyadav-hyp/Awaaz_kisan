const voiceLocale = voice => voice.lang.toLowerCase().replaceAll('_', '-');

export function chooseNarrationVoice(voices, language) {
  const preferredLocale = language + '-in';
  const score = voice => 4 * Number(voiceLocale(voice) === preferredLocale) +
    2 * Number(/\b(?:enhanced|premium|natural|neural)\b/iu.test(voice.name ?? '')) +
    Number(Boolean(voice.default));
  return voices.filter(voice => voiceLocale(voice).split('-')[0] === language)
    .sort((a, b) => score(b) - score(a))[0];
}

export function joinNarration(lines) {
  return lines.filter(Boolean).map(line => /[.!?…।]$/u.test(line) ? line : line + '.').join(' ');
}

const amounts = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export function comparisonNarration(market, local, total, wording, labels) {
  const money = value => amounts.format(value / 100) + ' ' + labels.ttsRupees;
  const lines = [];
  if (total.difference !== null) {
    const difference = total.difference;
    lines.push(difference === 0 ? labels.same :
      money(Math.abs(difference)) + ' ' + (difference > 0 ? labels.more : labels.less));
  }
  if (total.net === null) lines.push(wording.mandiBeforeCosts(market, money(total.gross)), labels.ttsMissing);
  else lines.push(wording.mandiAmount(market, money(total.net)));
  if (local.net !== null) lines.push(wording.localAmount(money(local.net)));
  else lines.push(local.gross === null ? labels.noOffer : labels.addLocalCosts);
  if (local.net < 0 || total.net < 0) lines.push(labels.belowZero);
  return lines;
}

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
    const voice = chooseNarrationVoice(synthesis?.getVoices() ?? [], language);
    if (!voice || typeof host.SpeechSynthesisUtterance !== 'function') {
      unavailable();
      return;
    }
    const utterance = new host.SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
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
