// Garment type of a piece, from its free-text name ("Camisa", "Jeans"...).
const KINDS = [
  ['empty', /percha/],
  ['jacket', /chaquet|saco|blazer|abrigo|chamarra|gaban|parka|chaleco/],
  ['hoodie', /sudadera|sueter|hoodie|buzo|jersey|cardigan/],
  ['tee', /camiseta|polo|playera|t-?shirt|tank/],
  ['shirt', /camisa|guayabera|blusa/],
  ['pants', /pantal|jean|short|bermuda|jogger|chino/],
  ['dress', /vestido|falda|enterizo/],
  ['shoes', /zapat|tenis|bota|calzado|mocas|sandal|sneaker/],
  ['belt', /cintur|faja|correa/],
]

export function garmentKind(garment = '') {
  const g = garment
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  return KINDS.find(([, re]) => re.test(g))?.[0] || 'generic'
}

// Demo pieces carry no real photo (photo.placeholder from the API).
export const isSample = (item) => Boolean(item.photo?.placeholder)
