import { NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import { ChaoxingClient } from "@/lib/chaoxing";

// GET /api/courses - Fetch course list
export async function GET() {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const client = new ChaoxingClient(cookie);
    const courses = await client.getCourses();
    return NextResponse.json({ courses });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
