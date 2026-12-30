// src/auth.ts
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { clearLoginAttempts, takeLoginAttempt } from "@/lib/login-limit";
import { prisma } from "@/lib/prisma";
import * as bcrypt from "bcryptjs";

class TooManyAttemptsError extends CredentialsSignin {
  code = "TOO_MANY";
}

class InactiveAccountError extends CredentialsSignin {
  code = "INACTIVE";
}

// Quyền theo trang đọc từ DB mỗi lần lấy phiên, KHÔNG cất trong cookie: tài khoản được cấp
// nhiều trang có cookie vượt 4 KB, nginx từ chối phản hồi. Admin đổi quyền cũng có hiệu lực ngay.
async function loadPagePermissions(userId: unknown) {
  const id = parseInt(String(userId));
  if (isNaN(id)) return [];
  try {
    const rows = await prisma.pagePermission.findMany({
      where: { userId: id },
      include: { page: { select: { pageKey: true } } },
    });
    return rows.map((pp) => ({
      pageKey: pp.page.pageKey,
      canView: pp.canView,
      canEdit: pp.canEdit,
    }));
  } catch (error) {
    console.error("Không đọc được quyền trang:", error);
    return [];
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      async authorize(credentials, request) {
        if (!credentials?.username || !credentials?.password) return null;

        const username = String(credentials.username);
        const password = String(credentials.password);
        if (!takeLoginAttempt(request, username)) throw new TooManyAttemptsError();

        // Tìm user trong DB
        const user = await prisma.user.findUnique({
          where: { username },
          include: {
            userProcesses: true,
            userFactories: true, // Load danh sách nhà máy (nhiều)
          },
        });

        if (!user) return null; // Không tìm thấy user

        // Kiểm tra mật khẩu
        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) return null; // Sai mật khẩu
        clearLoginAttempts(request, username);

        // Kiểm tra kích hoạt
        if (!user.isActive) throw new InactiveAccountError();

        // Trả về user đầy đủ thông tin
        return {
          id: user.id.toString(),
          name: user.fullName,
          username: user.username,
          userRole: user.userRole,
          factoryId: user.factoryId,
          factoryIds: user.userFactories.map((uf) => uf.factoryId), // Nhiều nhà máy
          processIds: user.userProcesses.map((up) => up.processId),
          fullName: user.fullName,
        } as any;
      },
    }),
  ],
  callbacks: {
    // 1. Chuyển dữ liệu từ authorize (user) sang token
    async jwt({ token, user }) {
      // Lần đầu đăng nhập — bake dữ liệu từ authorize() vào token
      if (user) {
        token.id = user.id;
        token.username = (user as any).username;
        token.userRole = (user as any).userRole;
        token.factoryId = (user as any).factoryId;
        token.factoryIds = (user as any).factoryIds; // Nhiều nhà máy
        token.processIds = (user as any).processIds;
        token.fullName = (user as any).fullName;
        return token;
      }

      // Phiên cũ còn mang danh sách quyền trong cookie: bỏ đi cho nhẹ.
      delete token.pagePermissions;

      return token;
    },
    // 2. Chuyển dữ liệu từ token sang session (để dùng ở phía Client và API)
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        (session.user as any).username = token.username;
        (session.user as any).userRole = token.userRole;
        (session.user as any).factoryId = token.factoryId;
        (session.user as any).factoryIds = token.factoryIds; // Nhiều nhà máy
        (session.user as any).processIds = token.processIds;
        (session.user as any).fullName = token.fullName;
        (session.user as any).pagePermissions = await loadPagePermissions(token.id);
        // Backward compatibility — AdminLayout dùng session.user.role
        (session.user as any).role = token.userRole;
        (session.user as any).accessLevel = "MANAGER";
        (session.user as any).department = "FACTORY";
        (session.user as any).extraModules = [];
      }
      return session;
    },
  },
});
