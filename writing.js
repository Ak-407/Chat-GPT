// The writing tools work offline. Summary extracts representative source sentences.
const common = new Set(
  'the a an and or of to is are was were in on for from but as by with this that it at be we you i'.split(
    ' ',
  ),
);
const words = (text) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !common.has(w));

const numberWords =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' ',
  );
const operations = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
};

// Recognize a complete, two-number calculation. Leave open-ended questions to the chat model.
export function calculate(input) {
  if (input.length > 160) return null;
  const expression = input
    .trim()
    .toLowerCase()
    .replace(/^(?:what(?: is|'s)|calculate|evaluate)\s+/, '')
    .replace(
      /[?!.]?\s*(?:answer|respond|reply) (?:in|with) (?:one word|the number|just the result)\.?$/,
      '',
    )
    .replace(/[?.]$/, '')
    .trim()
    .replace(/\b[a-z]+\b/g, (word) =>
      numberWords.includes(word) ? String(numberWords.indexOf(word)) : word,
    )
    .replace(/\b(?:multiplied by|times)\b|[×]/g, '*')
    .replace(/\bdivided by\b|[÷]/g, '/')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b|[−]/g, '-');
  const parts = expression.match(
    /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*([+*/-])\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/,
  );
  if (!parts) return null;
  const a = Number(parts[1]),
    b = Number(parts[3]);
  if (parts[2] === '/' && b === 0) return 'Division by zero is undefined.';
  if (Math.abs(a) > Number.MAX_SAFE_INTEGER || Math.abs(b) > Number.MAX_SAFE_INTEGER)
    return 'These numbers exceed the precision of the quick calculator.';
  const result = operations[parts[2]](a, b);
  if (Number.isSafeInteger(result)) return String(result);
  if (Math.abs(result) > Number.MAX_SAFE_INTEGER)
    return 'The result exceeds the precision of the quick calculator.';
  return String(Number(result.toPrecision(14)));
}

export function summarize(input) {
  const sentences = (input.match(/[^.!?。！？\n]+(?:[.!?。！？]+|$|\n)/gu) || [input])
    .map((x) => x.trim())
    .filter(Boolean);
  if (sentences.length <= 2) return sentences.join(' ');
  const frequencies = new Map();
  const tokenized = sentences.map(words);
  for (const tokens of tokenized)
    for (const word of tokens) frequencies.set(word, (frequencies.get(word) || 0) + 1);
  const ranked = tokenized
    .map((tokens, i) => ({
      i,
      score:
        tokens.reduce((sum, word) => sum + frequencies.get(word), 0) /
        Math.sqrt(tokens.length || 1),
    }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  return ranked
    .slice(0, Math.min(3, Math.ceil(sentences.length / 2)))
    .sort((a, b) => a.i - b.i)
    .map((x) => sentences[x.i])
    .join(' ');
}
export function checklist(input) {
  let lines = input.split(/\n|;\s*/u);
  if (lines.length === 1) lines = input.split(/(?<=[.!?。！？])\s+/u);
  return [
    ...new Set(
      lines
        .map((s) => s.trim().replace(/^(?:(?:[-*•]|\d+[.)])\s+|\[[ xX]\]\s*)+/u, ''))
        .filter(Boolean),
    ),
  ]
    .map((s) => '☐ ' + s)
    .join('\n');
}
