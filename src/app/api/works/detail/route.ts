import { NextRequest, NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import { ChaoxingClient } from "@/lib/chaoxing";

// GET /api/works/detail?taskUrl=...
export async function GET(req: NextRequest) {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const taskUrl = searchParams.get("taskUrl") || "";

  if (!taskUrl) {
    return NextResponse.json({ error: "Missing taskUrl" }, { status: 400 });
  }

  try {
    const client = new ChaoxingClient(cookie);
    const detail = await client.getWorkDetail(taskUrl);
    return NextResponse.json(detail);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
