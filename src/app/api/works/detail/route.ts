import { NextRequest, NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import { ChaoxingClient } from "@/lib/chaoxing";

// GET /api/works/detail?courseId=&classId=&workId=&workAnswerId=&cpi=&enc=&openc=
export async function GET(req: NextRequest) {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId") || "";
  const classId = searchParams.get("classId") || "";
  const workId = searchParams.get("workId") || "";
  const workAnswerId = searchParams.get("workAnswerId") || "";
  const cpi = searchParams.get("cpi") || "";
  const enc = searchParams.get("enc") || "";
  const openc = searchParams.get("openc") || "";

  if (!courseId || !classId || !workId || !workAnswerId) {
    return NextResponse.json({ error: "Missing required params" }, { status: 400 });
  }

  try {
    const client = new ChaoxingClient(cookie);
    const detail = await client.getWorkDetail(
      courseId, classId, workId, workAnswerId, cpi, enc, openc
    );
    return NextResponse.json(detail);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
