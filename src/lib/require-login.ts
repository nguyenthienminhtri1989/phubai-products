import { NextResponse } from "next/server";
import { auth } from "@/auth";

/**
 * Chặn người chưa đăng nhập. Đặt ở dòng đầu mọi handler API, kể cả GET:
 *   const denied = await requireLogin();
 *   if (denied) return denied;
 * Middleware cũng chặn /api, nhưng không được chỉ dựa vào middleware.
 */
export async function requireLogin(): Promise<NextResponse | null> {
  const session = await auth();
  if (session?.user) return null;
  return NextResponse.json(
    { error: "Bạn chưa đăng nhập hoặc phiên đã hết hạn" },
    { status: 401 },
  );
}
