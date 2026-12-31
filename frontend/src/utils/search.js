/** Chữ thường, bỏ dấu tiếng Việt: "Điện thoại" -> "dien thoai" */
export function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

const nameFieldsOf = (product) => [product.name, product.fullName, product.brand, product.brandLabel, product.categoryLabel];

const containsAllWords = (fields, query) => {
  const haystack = normalizeText(fields.join(' '));
  return normalizeText(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
};

/** Sản phẩm khớp khi chứa mọi từ khách gõ, không cần đúng dấu hay đúng thứ tự */
export function matchesSearch(product, query) {
  return containsAllWords([...nameFieldsOf(product), product.specsShort], query);
}

/** Lọc theo từ khóa; khớp ở tên đứng trước, chỉ khớp nhờ thông số (điện thoại có "jack tai nghe") đứng sau */
export function searchProducts(products, query) {
  const matched = products.filter((p) => matchesSearch(p, query));
  const isNameMatch = (p) => containsAllWords(nameFieldsOf(p), query);
  return [...matched.filter(isNameMatch), ...matched.filter((p) => !isNameMatch(p))];
}
