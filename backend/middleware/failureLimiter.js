/**
 * Bộ đếm số lần đăng nhập sai theo khóa (IP, tên đăng nhập...), lưu trong bộ nhớ.
 * Tự dọn các khóa đã hết hạn để không phình bộ nhớ.
 */
export function createFailureLimiter({ maxFailures, windowMs }) {
  const entries = new Map(); // key -> { count, resetAt }

  function pruneExpired(now) {
    for (const [key, entry] of entries) {
      if (entry.resetAt <= now) entries.delete(key);
    }
  }

  return {
    isLocked(key) {
      const entry = entries.get(key);
      if (!entry) return false;
      if (entry.resetAt <= Date.now()) {
        entries.delete(key);
        return false;
      }
      return entry.count >= maxFailures;
    },

    record(key) {
      const now = Date.now();
      pruneExpired(now);
      const entry = entries.get(key);
      entries.set(key, entry
        ? { count: entry.count + 1, resetAt: entry.resetAt }
        : { count: 1, resetAt: now + windowMs });
    },

    clear(key) {
      entries.delete(key);
    },
  };
}

const LOGIN_WINDOW_MS = 15 * 60_000;
const MAX_FAILURES_PER_PAIR = 5; // một máy thử một tài khoản
const MAX_FAILURES_PER_IP = 20; // một máy thử nhiều tài khoản
// Cao hơn nhiều so với mức của một máy: chỉ chặn dò từ nhiều máy, một người lạ không khóa được tài khoản người khác
const MAX_FAILURES_PER_ACCOUNT = 50;

/** Chống dò mật khẩu khi đăng nhập. */
export function createLoginGuard() {
  const limiter = (maxFailures) => createFailureLimiter({ maxFailures, windowMs: LOGIN_WINDOW_MS });
  const byPair = limiter(MAX_FAILURES_PER_PAIR);
  const byIp = limiter(MAX_FAILURES_PER_IP);
  const byAccount = limiter(MAX_FAILURES_PER_ACCOUNT);
  const pairOf = (ip, account) => `${ip}|${account}`;
  return {
    isLocked: (ip, account) => byPair.isLocked(pairOf(ip, account)) || byIp.isLocked(ip) || byAccount.isLocked(account),
    recordFailure(ip, account) {
      byPair.record(pairOf(ip, account));
      byIp.record(ip);
      byAccount.record(account);
    },
    // Không xóa bộ đếm theo máy: nếu xóa, kẻ dò chỉ cần đăng nhập tài khoản của mình để được thử tiếp
    clear(ip, account) {
      byPair.clear(pairOf(ip, account));
      byAccount.clear(account);
    },
  };
}
