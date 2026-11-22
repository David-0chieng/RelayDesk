/**
 * Splits text into pieces that each fit a channel's limit, breaking after a paragraph, a line or a
 * word where that doesn't leave a piece less than half full, and never inside a character.
 * `measure` gives a piece's size in the channel's units (UTF-16 code units unless told otherwise).
 */
export function splitText(text: string, limit: number, measure: (part: string) => number = (part) => part.length) {
  const pieces: string[] = []
  let rest = text.trim()
  while (rest) {
    if (measure(rest) <= limit) {
      pieces.push(rest)
      break
    }
    let size = 0
    let end = 0
    for (const char of rest) {
      const next = measure(char)
      if (size + next > limit) break
      size += next
      end += char.length
    }
    // A limit smaller than one character still has to make progress.
    if (!end) end = String.fromCodePoint(rest.codePointAt(0)!).length
    let head = rest.slice(0, end)
    const breakAt = ["\n\n", "\n", " "].map((separator) => head.lastIndexOf(separator)).find((index) => index > head.length / 2)
    if (breakAt !== undefined) head = head.slice(0, breakAt)
    pieces.push(head.trimEnd())
    rest = rest.slice(head.length).trimStart()
  }
  return pieces
}

export const utf8Bytes = (text: string) => Buffer.byteLength(text, "utf8")
