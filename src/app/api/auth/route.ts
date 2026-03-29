import { NextRequest, NextResponse } from "next/server";
import { setStoredCookie, clearStoredCookie, getStoredCookie } from "@/lib/session";

// POST /api/auth - Save cookie
export async function POST(req: NextRequest) {
  try {
    const { cookie } = await req.json();
    if (!cookie || typeof cookie !== "string") {
      return NextResponse.json({ error: "Missing cookie" }, { status: 400 });
    }
    await setStoredCookie(cookie);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/auth - Check if cookie exists
export async function GET() {
  const cookie = await getStoredCookie();
  return NextResponse.json({ authenticated: !!cookie });
}

// DELETE /api/auth - Clear cookie
export async function DELETE() {
  await clearStoredCookie();
  return NextResponse.json({ success: true });
}
