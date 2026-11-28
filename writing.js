// The writing tools work offline. Summary extracts representative source sentences.
const common = new Set(
  'the a an and or of to is are was were in on for from but as by with this that it at be we you i'.split(
    ' ',
  ),
);
const words = (text) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !common.has(w));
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
