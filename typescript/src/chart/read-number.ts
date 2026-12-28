export const CURRENCY_SIGNS = ['$', '€', '£', '¥', '₹']

const NUMBER = new RegExp(`^([+-]?)([${CURRENCY_SIGNS.join('')}]?)(\\d*\\.\\d+|\\d+)(%?)$`)

/** Reads a number such as "-$12.50" or "40%", with the sign that stands with it. */
export function readNumber(text: string) {
  const match = NUMBER.exec(text)
  if (!match) return undefined
  const [, sign, currency, digits, percent] = match
  const value = Number(digits)
  return { value: sign === '-' && value !== 0 ? -value : value, unit: currency || percent || '' }
}
