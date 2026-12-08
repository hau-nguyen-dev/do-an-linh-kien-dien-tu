/** Chữ thường, bỏ dấu tiếng Việt: "Điện thoại" -> "dien thoai" */
export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

/** Sản phẩm khớp khi chứa mọi từ khách gõ, không cần đúng dấu hay đúng thứ tự */
export function matchesSearch(product, query) {
  const haystack = normalizeText([product.name, product.brand, product.brandLabel, product.categoryLabel, product.specsShort].join(' '));
  return normalizeText(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}
