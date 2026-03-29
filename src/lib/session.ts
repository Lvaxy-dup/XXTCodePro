import { cookies } from "next/headers";
import { COOKIE_KEY } from "@/lib/auth-constants";

export async function getStoredCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const val = cookieStore.get(COOKIE_KEY);
  return val?.value || null;
}

export async function setStoredCookie(cookie: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_KEY, cookie, {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: "/",
  });
}

export async function clearStoredCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_KEY);
}
