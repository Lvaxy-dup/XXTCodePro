import { NextRequest, NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import { ChaoxingClient } from "@/lib/chaoxing";

// POST /api/works/submit
export async function POST(req: NextRequest) {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      courseId, classId, cpi, workId, workAnswerId,
      enc_work, totalQuestionNum, standardEnc, randomOptions,
      answers, isDraft,
    } = body;

    if (!courseId || !classId || !workId || !workAnswerId || !enc_work || !answers) {
      return NextResponse.json({ error: "Missing required params" }, { status: 400 });
    }

    const client = new ChaoxingClient(cookie);
    const result = await client.submitWork({
      courseId, classId, cpi, workId, workAnswerId,
      enc_work, totalQuestionNum, standardEnc,
      randomOptions: randomOptions || "false",
      answers,
      isDraft: isDraft ?? false,
    });

    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
