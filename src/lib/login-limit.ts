// Chặn dò mật khẩu: sai quá số lần cho phép thì phải chờ rồi mới được thử tiếp.
// Đếm theo địa chỉ mạng cùng tên đăng nhập, để người lạ khó khóa tài khoản của người khác.
// Thêm một mức trần cho riêng tên đăng nhập, phòng khi kẻ dò đổi địa chỉ liên tục.
// Bộ đếm nằm trong bộ nhớ của một tiến trình, khởi động lại app thì đếm lại từ đầu.
const MAX_FAILURES = 10;
const MAX_FAILURES_PER_USERNAME = 100;
const WAIT_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 10_000;

type Entry = { failures: number; lastAt: number };

const store = globalThis as typeof globalThis & { loginFailures?: Map<string, Entry> };
const entries = (store.loginFailures ??= new Map<string, Entry>());

function clientAddress(request: Request | undefined) {
  const headers = request?.headers;
  const ip = (headers?.get("x-real-ip") ?? headers?.get("x-forwarded-for")?.split(",").pop())?.trim();
  if (!ip) return "direct";
  if (!ip.includes(":")) return ip;
  // Một đường mạng IPv6 có vô số địa chỉ chung 64 bit đầu, nên đếm theo phần đầu đó.
  const [head, tail] = ip.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  return [...start, ...Array<string>(zeros).fill("0"), ...end]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

function limits(request: Request | undefined, username: string): [string, number][] {
  const name = username.trim().toLowerCase().slice(0, 100);
  return [
    [`${clientAddress(request)} ${name}`, MAX_FAILURES],
    [`* ${name}`, MAX_FAILURES_PER_USERNAME],
  ];
}

/** Ghi nhận một lần thử TRƯỚC khi so mật khẩu. Trả về false nếu đang phải chờ. */
export function takeLoginAttempt(request: Request | undefined, username: string) {
  const now = Date.now();
  const active = (key: string) => {
    const entry = entries.get(key);
    return entry && now - entry.lastAt < WAIT_MS ? entry : undefined;
  };
  const keys = limits(request, username);
  if (keys.some(([key, max]) => (active(key)?.failures ?? 0) >= max)) return false;

  for (const [key] of keys) {
    const failures = (active(key)?.failures ?? 0) + 1;
    // Xóa rồi thêm lại để mục cũ nhất luôn nằm đầu, bỏ bớt từ đầu khi quá nhiều.
    entries.delete(key);
    entries.set(key, { failures, lastAt: now });
    if (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!);
  }
  return true;
}

/** Gọi khi mật khẩu đúng. */
export function clearLoginAttempts(request: Request | undefined, username: string) {
  for (const [key] of limits(request, username)) entries.delete(key);
}
