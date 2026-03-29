import { NextRequest, NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import { ChaoxingClient } from "@/lib/chaoxing";

// POST /api/code/run
export async function POST(req: NextRequest) {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const { code, language, quesId, workLibraryId, classId } = await req.json();

    if (!code || !language || !quesId || !workLibraryId || !classId) {
      return NextResponse.json({ error: "Missing required params" }, { status: 400 });
    }

    const client = new ChaoxingClient(cookie);
    const result = await client.runCode(code, language, quesId, workLibraryId, classId);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
