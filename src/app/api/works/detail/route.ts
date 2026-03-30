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

    for (const q of detail.questions) {
      const optCount = q.options?.length ?? 0;
      console.log(
        `[WorkDetail] Q${q.quesId} type=${q.type} "${q.typeName}" options=${optCount} hasRawHtml=${!!q.rawHtml}`
      );
      if (optCount === 0 && (q.type === 0 || q.type === 1 || q.type === 2)) {
        console.warn(
          `[WorkDetail] WARNING: choice question ${q.quesId} has 0 options! rawHtml length=${q.rawHtml?.length ?? 0}`
        );
      }
    }

    return NextResponse.json(detail);
  } catch (e: any) {
    console.error("[WorkDetail] Error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
