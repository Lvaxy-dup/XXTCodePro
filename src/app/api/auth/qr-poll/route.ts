import { NextRequest, NextResponse } from "next/server";
import { setStoredCookie } from "@/lib/session";

// POST /api/auth/qr-poll — 轮询扫码状态
export async function POST(req: NextRequest) {
  try {
    const { uuid, enc } = await req.json();
    if (!uuid || !enc) {
      return NextResponse.json({ error: "Missing uuid or enc" }, { status: 400 });
    }

    const pollUrl = "https://passport2.chaoxing.com/getauthstatus";
    const body = new URLSearchParams({
      uuid,
      enc,
      doubleFactorLogin: "0",
      forbidotherlogin: "0",
    });

    const res = await fetch(pollUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: body.toString(),
    });

    const data = await res.json();

    // status === true 表示登录成功
    if (data.status === true) {
      // 从响应头提取 Set-Cookie
      const setCookieHeaders = res.headers.getSetCookie();
      const cookieParts = setCookieHeaders.map((c) =>
        c.split(";")[0]
      );
      const cookieString = cookieParts.join("; ");

      if (cookieString) {
        await setStoredCookie(cookieString);
        return NextResponse.json({ status: "success" });
      } else {
        return NextResponse.json(
          { error: "登录成功但未获取到 Cookie" },
          { status: 502 }
        );
      }
    }

    // type === 4 表示已扫码等待确认
    if (data.type === 4) {
      return NextResponse.json({ status: "scanned" });
    }

    // 其他情况：未扫码 / 等待中
    return NextResponse.json({ status: "waiting" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
