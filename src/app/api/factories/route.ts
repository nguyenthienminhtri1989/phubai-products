// src/app/api/factories/route.ts

import { requireLogin } from "@/lib/require-login";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";

// 1. HÀM GET: TRẢ VỀ DANH SÁCH NHÀ MÁY
export async function GET() {
  const denied = await requireLogin();
  if (denied) return denied;

  try {
    const factories = await prisma.factory.findMany({
      orderBy: { id: "asc" },
    });
    return NextResponse.json(factories);
  } catch (error) {
    return NextResponse.json(
      { error: "Lỗi khi tải danh sách nhà máy: " + error },
      { status: 500 }
    );
  }
}

// 2. HÀM POST: TẠO MỚI NHÀ MÁY (chỉ ADMIN)
export async function POST(request: Request) {
  try {
    const session = await auth();
    if ((session?.user as any)?.userRole !== "ADMIN") {
      return NextResponse.json({ error: "Chỉ Admin mới được thêm nhà máy" }, { status: 403 });
    }

    const body = await request.json(); // Lấy dữ liệu từ phía Client gửi lên
    const { name, note } = body; // Lấy dữ liệu từ body

    // Valdate cơ bản
    if (!name) {
      return NextResponse.json(
        { error: "Bắt buộc nhập tên nhà máy!" },
        { status: 400 }
      );
    }

    // Đẩy dữ liệu vào CSDL
    const newFactory = await prisma.factory.create({
      data: {
        name: name,
        note: note,
      },
    });

    // Trả về thông tin nhà máy vừa thêm thành công
    return NextResponse.json(newFactory, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: "Lỗi khi thêm nhà máy: " + error },
      { status: 500 }
    );
  }
}
