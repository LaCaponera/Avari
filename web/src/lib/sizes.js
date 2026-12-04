// Order for sizes: letters first (XS..XXL), then numbers (waist, shoe, belt).
const LETTERS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL']
export function sortSizes(a, b) {
  const ia = LETTERS.indexOf(a.toUpperCase())
  const ib = LETTERS.indexOf(b.toUpperCase())
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
  const na = parseFloat(a)
  const nb = parseFloat(b)
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb
  return a.localeCompare(b)
}
