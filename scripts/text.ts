// One normalization used everywhere: for stored source text, its hash, and quote matching.
// Collapses all whitespace runs to one space and applies Unicode NFC. Nothing else is changed,
// so punctuation, curly quotes and section symbols stay exactly as the publisher wrote them.
export function normalize(s: string): string {
  return s.normalize("NFC").replace(/\s+/g, " ").trim();
}
