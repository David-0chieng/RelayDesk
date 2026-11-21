/** Guesses the separator from the header line: commas, or semicolons/tabs from spreadsheets set up for other locales. */
export function detectDelimiter(text: string): "," | ";" | "\t" {
  const counts = { ",": 0, ";": 0, "\t": 0 }
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    else if (!quoted && (char === "\n" || char === "\r")) break
    else if (!quoted && char in counts) counts[char as keyof typeof counts] += 1
  }
  const best = (Object.keys(counts) as Array<keyof typeof counts>).reduce((winner, key) => (counts[key] > counts[winner] ? key : winner), ",")
  return best
}

/**
 * Splits CSV text into rows of cells: quoted fields, doubled quotes, line breaks inside quotes,
 * CRLF or LF endings. Lenient like spreadsheets are; blank lines are dropped.
 */
export function parseCsv(input: string, delimiter: string = detectDelimiter(input)): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  let started = false
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (quoted) {
      // Line breaks inside a cell are kept as plain \n, whichever system wrote the file.
      if (char === "\r") {
        cell += "\n"
        if (text[index + 1] === "\n") index++
      } else if (char !== '"') cell += char
      else if (text[index + 1] === '"') {
        cell += '"'
        index++
      } else quoted = false
      continue
    }
    if (char === '"' && !started) {
      quoted = true
      started = true
    } else if (char === delimiter) {
      row.push(cell)
      cell = ""
      started = false
    } else if (char === "\n" || char === "\r") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      started = false
      if (char === "\r" && text[index + 1] === "\n") index++
    } else {
      cell += char
      started = true
    }
  }
  if (started || cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((cells) => cells.some((value) => value.trim()))
}
