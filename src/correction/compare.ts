import type {DiffToken, LanguageCode, PronunciationComparison} from '../types/language';

const PUNCTUATION_REGEX = /[.,!?;:'"«»“”‘’()[\]{}—–\-。、！？「」『』・，。？！：；…~～]/g;

function stripDiacritics(input: string): string {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeText(input: string, stripAccents = false): string {
  const cleaned = input
    .toLowerCase()
    .replace(PUNCTUATION_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripAccents ? stripDiacritics(cleaned) : cleaned;
}

function isSpaceSeparatedScript(text: string, language: LanguageCode): boolean {
  if (language === 'fr' || language === 'ko') return true;
  // If the user typed romaji/pinyin (Latin letters) for ja/zh, split by words
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  return latinChars > text.length * 0.45;
}

function tokenize(text: string, language: LanguageCode): string[] {
  const cleaned = normalizeText(text, false);
  if (!cleaned) return [];
  if (isSpaceSeparatedScript(cleaned, language)) {
    return cleaned.split(' ').filter(Boolean);
  }
  return Array.from(cleaned.replace(/\s+/g, ''));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = Array.from({length: n + 1}, (_, i) => i);
  const curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function compareSingleCandidate(
  spokenRaw: string,
  expectedRaw: string,
  language: LanguageCode
): PronunciationComparison {
  const spokenTokens = tokenize(spokenRaw, language);
  const expectedTokens = tokenize(expectedRaw, language);

  if (expectedTokens.length === 0) {
    return {
      accuracy: 0,
      passed: false,
      tokens: [],
      spokenClean: spokenRaw.trim(),
      expectedClean: expectedRaw.trim(),
      feedbackPt: 'Nenhuma frase de referência encontrada.',
    };
  }

  if (spokenTokens.length === 0) {
    return {
      accuracy: 0,
      passed: false,
      tokens: expectedTokens.map((t) => ({expected: t, status: 'missing'})),
      spokenClean: '',
      expectedClean: expectedRaw.trim(),
      feedbackPt: 'Não ouvimos nenhuma palavra. Toque em Ouvir para escutar o modelo e tente falar novamente.',
    };
  }

  // Dynamic programming alignment between expectedTokens and spokenTokens
  const m = expectedTokens.length;
  const n = spokenTokens.length;
  const dp: number[][] = Array.from({length: m + 1}, () => new Array<number>(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  const tokenCost = (exp: string, spk: string): number => {
    if (exp === spk) return 0;
    if (stripDiacritics(exp) === stripDiacritics(spk)) return 0.15;
    const dist = levenshtein(stripDiacritics(exp), stripDiacritics(spk));
    const maxLen = Math.max(exp.length, spk.length);
    if (maxLen >= 4 && dist === 1) return 0.35;
    return 1;
  };

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const subCost = tokenCost(expectedTokens[i - 1], spokenTokens[j - 1]);
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + subCost
      );
    }
  }

  const aligned: DiffToken[] = [];
  let i = m;
  let j = n;
  let earnedPoints = 0;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const subCost = tokenCost(expectedTokens[i - 1], spokenTokens[j - 1]);
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
        if (subCost === 0) {
          aligned.push({expected: expectedTokens[i - 1], spoken: spokenTokens[j - 1], status: 'correct'});
          earnedPoints += 1;
        } else if (subCost <= 0.4) {
          aligned.push({expected: expectedTokens[i - 1], spoken: spokenTokens[j - 1], status: 'close'});
          earnedPoints += 0.85;
        } else {
          aligned.push({expected: expectedTokens[i - 1], spoken: spokenTokens[j - 1], status: 'wrong'});
        }
        i--;
        j--;
        continue;
      }
    }

    if (i > 0 && Math.abs(dp[i][j] - (dp[i - 1][j] + 1)) < 1e-6) {
      aligned.push({expected: expectedTokens[i - 1], status: 'missing'});
      i--;
    } else {
      aligned.push({spoken: spokenTokens[j - 1], status: 'extra'});
      j--;
    }
  }

  aligned.reverse();

  const extraCount = aligned.filter((t) => t.status === 'extra').length;
  const rawRatio = Math.max(0, (earnedPoints - extraCount * 0.2) / m);
  const accuracy = Math.min(100, Math.round(rawRatio * 100));
  const passed = accuracy >= 75;

  const wrongOrMissing = aligned.filter((t) => t.status === 'wrong' || t.status === 'missing');
  const closeTokens = aligned.filter((t) => t.status === 'close');

  let feedbackPt = '';
  if (accuracy >= 95) {
    feedbackPt = 'Pronúncia excelente! Ritmo e clareza muito próximos do modelo nativo.';
  } else if (accuracy >= 75) {
    if (closeTokens.length > 0) {
      feedbackPt = `Muito bom (${accuracy}%). Atenção sutil à entonação ou acento em "${closeTokens[0].expected}".`;
    } else if (wrongOrMissing.length > 0) {
      feedbackPt = `Aprovado (${accuracy}%). Para atingir 100%, reforce o trecho "${wrongOrMissing[0].expected}".`;
    } else {
      feedbackPt = `Ótima tentativa (${accuracy}%). Sua frase ficou bem compreensível.`;
    }
  } else {
    const focus = wrongOrMissing[0]?.expected || expectedTokens[0];
    feedbackPt = `Precisão de ${accuracy}%. Escute no modo lento (0,7x) e dê destaque especial para "${focus}".`;
  }

  return {
    accuracy,
    passed,
    tokens: aligned,
    spokenClean: spokenRaw.trim(),
    expectedClean: expectedRaw.trim(),
    feedbackPt,
  };
}

export function comparePronunciation(
  spokenRaw: string,
  expectedPrimary: string,
  language: LanguageCode,
  acceptedVariants: string[] = []
): PronunciationComparison {
  const candidates = [expectedPrimary, ...acceptedVariants].filter(Boolean);
  let best = compareSingleCandidate(spokenRaw, candidates[0], language);

  for (let idx = 1; idx < candidates.length; idx++) {
    const attempt = compareSingleCandidate(spokenRaw, candidates[idx], language);
    if (attempt.accuracy > best.accuracy) {
      best = attempt;
    }
  }

  return best;
}
