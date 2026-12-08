/**
 * Phân tích hash route URL của trình duyệt thành route object
 * Hỗ trợ các trang: home, pdp, category, checkout, order-success, orders, account, wishlist, policy
 */
export function parseRoute(hashString) {
  const hash = hashString ? hashString.replace(/^#\/?/, "") : "";
  if (!hash) return { page: "home" };

  // "category/all?q=iphone" -> đường dẫn và tham số
  const [pathname, search = ""] = hash.split("?");
  const params = new URLSearchParams(search);
  const parts = pathname.split("/");
  if (parts[0] === "product" && parts[1]) {
    return { page: "pdp", productId: parts[1] };
  }
  if (parts[0] === "category" && parts[1]) {
    return { page: "category", categorySlug: parts[1], searchQuery: params.get("q") || "", filter: params.get("filter") || "" };
  }
  if (parts[0] === "order-success" && parts[1]) {
    return { page: "order-success", orderId: parts[1] };
  }
  if (parts[0] === "policy" && parts[1]) {
    return { page: "policy", policySlug: parts[1] };
  }
  if (["checkout", "orders", "account", "wishlist"].includes(parts[0])) {
    return { page: parts[0] };
  }
  return { page: "home" };
}
