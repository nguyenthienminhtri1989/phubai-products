import { requireLogin } from "@/lib/require-login";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const denied = await requireLogin();
  if (denied) return denied;

  try {
    const groups = await prisma.meterGroupCategory.findMany({
      orderBy: { groupName: "asc" },
    });
    return NextResponse.json(groups);
  } catch {
    return NextResponse.json([], { status: 500 });
  }
}
