import { NextRequest, NextResponse } from "next/server";
import { COOKIE_KEY } from "@/lib/auth-constants";

const LOGIN_PATH = "/";
const DASHBOARD_PATH = "/dashboard";

const PROTECTED_PREFIXES = ["/dashboard", "/course", "/work"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasAuthCookie = Boolean(request.cookies.get(COOKIE_KEY)?.value);

  if (pathname === LOGIN_PATH && hasAuthCookie) {
    return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
  }

  const isProtectedPath = PROTECTED_PREFIXES.some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isProtectedPath && !hasAuthCookie) {
    return NextResponse.redirect(new URL(LOGIN_PATH, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/dashboard/:path*", "/course/:path*", "/work/:path*"],
};
