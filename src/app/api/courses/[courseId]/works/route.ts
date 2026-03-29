import { NextRequest, NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import { ChaoxingClient } from "@/lib/chaoxing";

// GET /api/courses/[courseId]/works?clazzId=xxx&cpi=xxx
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ courseId: string }> }
) {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { courseId } = await params;
  const { searchParams } = new URL(req.url);
  const clazzId = searchParams.get("clazzId") || "";
  const cpi = searchParams.get("cpi") || "";

  if (!clazzId || !cpi) {
    return NextResponse.json(
      { error: "Missing clazzId or cpi" },
      { status: 400 }
    );
  }

  try {
    const client = new ChaoxingClient(cookie);

    // First get enc/openc from middle page
    const { enc, openc } = await client.getEncParams(courseId, clazzId, cpi);

    // Then get work list
    const works = await client.getWorkList(courseId, clazzId, cpi, enc, openc);

    return NextResponse.json({ works, enc, openc });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
