/** Undefined when no word is close enough. */
export function findClosestWord(word: string, knownWords: readonly string[]) {
  const letters = [...word].length
  const distances = knownWords.map((known) => getEditDistance(word, known))
  const smallest = Math.min(...distances)
  if (smallest > Math.max(2, Math.floor(letters / 2))) return undefined
  return knownWords[distances.indexOf(smallest)]
}

/** The Levenshtein distance. */
function getEditDistance(from: string, to: string) {
  const lettersTo = [...to]
  // The distances from the letters of `from` so far to each beginning of `to`.
  const distances = [0, ...lettersTo.map((_, index) => index + 1)]
  for (const [i, letterFrom] of [...from].entries()) {
    let diagonal = distances[0]!
    distances[0] = i + 1
    for (const [j, letterTo] of lettersTo.entries()) {
      const replaced = diagonal + (letterFrom === letterTo ? 0 : 1)
      diagonal = distances[j + 1]!
      distances[j + 1] = Math.min(diagonal + 1, distances[j]! + 1, replaced)
    }
  }
  return distances.at(-1)!
}
