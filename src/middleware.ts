// src/middleware.ts
import NextAuth from "next-auth";
import { getToken } from "next-auth/jwt";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

// Những API được gọi khi CHƯA đăng nhập. Thêm vào đây phải cân nhắc kỹ.
function isPublicApi(pathname: string, method: string) {
  if (pathname.startsWith("/api/auth/")) return true; // đăng nhập, đăng ký
  if (method !== "GET") return false;
  return pathname === "/api/maintenance" || pathname === "/api/processes";
}

const pageMiddleware = auth(async function (req) {
  const { pathname } = req.nextUrl;

  // Bỏ qua chính trang maintenance và API check để tránh redirect loop
  if (!pathname.startsWith("/maintenance") && !pathname.startsWith("/api/maintenance")) {
    try {
      const checkUrl = new URL("/api/maintenance", req.nextUrl.origin);
      const res = await fetch(checkUrl, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { active?: boolean };
        if (data.active === true) {
          return NextResponse.redirect(new URL("/maintenance", req.nextUrl.origin));
        }
      }
    } catch {
      // Nếu fetch lỗi thì cho đi tiếp, tránh chặn oan user
    }
  }

  // Khi truyền hàm riêng vào auth(), NextAuth KHÔNG tự chuyển về /login nên phải làm ở đây.
  if (!req.auth?.user && pathname !== "/login" && !pathname.startsWith("/maintenance")) {
    return NextResponse.redirect(new URL("/login", req.nextUrl.origin));
  }
});

// API: mặc định phải đăng nhập. Từng handler vẫn tự kiểm tra lại bằng requireLogin()/auth().
// Chỉ đọc phiên, KHÔNG đi qua auth() ở đây: auth() ghi lại cookie phiên vào mọi phản hồi,
// tài khoản có nhiều quyền thì cookie lớn, header vượt giới hạn của nginx và bị lỗi 502.
async function apiMiddleware(req: NextRequest) {
  if (isPublicApi(req.nextUrl.pathname, req.method)) return NextResponse.next();
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  for (const secureCookie of [true, false]) {
    if (await getToken({ req, secret, secureCookie })) return NextResponse.next();
  }
  return NextResponse.json(
    { error: "Bạn chưa đăng nhập hoặc phiên đã hết hạn" },
    { status: 401 },
  );
}

export default function middleware(req: NextRequest, event: NextFetchEvent) {
  if (req.nextUrl.pathname.startsWith("/api/")) return apiMiddleware(req);
  return (pageMiddleware as unknown as (r: NextRequest, e: NextFetchEvent) => Response | Promise<Response>)(req, event);
}

export const config = {
  // Chặn tất cả, trừ các file tĩnh. API khớp riêng để đường có đuôi .png... cũng không lọt.
  matcher: ["/api/:path*", "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.png|.*\\.svg|.*\\.jpg|.*\\.jpeg|.*\\.webp|.*\\.ico).*)"],
};
