import { NextResponse } from "next/server";
import * as cheerio from "cheerio";

const LOGIN_URL = "https://passport2.chaoxing.com/login";

// GET /api/auth/qr-init — 获取 uuid 和 enc
export async function GET() {
  try {
    const res = await fetch(LOGIN_URL, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
      },
    });

    const html = await res.text();
    const $ = cheerio.load(html);

    const uuid = $("#uuid").val() as string | undefined;
    const enc = $("#enc").val() as string | undefined;

    if (!uuid || !enc) {
      return NextResponse.json(
        { error: "无法获取登录参数，学习通页面结构可能已变更" },
        { status: 502 }
      );
    }

    return NextResponse.json({ uuid, enc });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
