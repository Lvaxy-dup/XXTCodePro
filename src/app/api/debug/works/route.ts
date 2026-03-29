import { NextRequest, NextResponse } from "next/server";
import { getStoredCookie } from "@/lib/session";
import * as cheerio from "cheerio";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36";

// GET /api/debug/works?courseId=260947020&clazzId=140392444&cpi=415332535
export async function GET(req: NextRequest) {
  const cookie = await getStoredCookie();
  if (!cookie) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId") || "260947020";
  const clazzId = searchParams.get("clazzId") || "140392444";
  const cpi = searchParams.get("cpi") || "415332535";

  const debug: Record<string, any> = {};
  debug.cookieFirst100 = cookie.substring(0, 100);
  debug.cookieLength = cookie.length;
  debug.cookieHasSemicolons = cookie.includes(";");

  const h = (extra: Record<string, string> = {}) => ({
    "User-Agent": UA,
    Cookie: cookie,
    ...extra,
  });

  try {
    // ─── Approach A: stucoursemiddle with redirect:manual ───
    const middleUrl = `https://mooc1-1.chaoxing.com/mooc-ans/visit/stucoursemiddle?courseid=${courseId}&clazzid=${clazzId}&vc=1&cpi=${cpi}&ismooc2=1&v=2`;
    const mRes = await fetch(middleUrl, {
      headers: h({ Accept: "text/html,*/*" }),
      redirect: "manual",
    });
    debug.A_middlepage_status = mRes.status;
    const redirectUrl = mRes.headers.get("location") || "";
    debug.A_middlepage_location = redirectUrl.substring(0, 300) || "NONE";
    debug.A_middlepage_setCookie = mRes.headers.get("set-cookie")?.substring(0, 200) || "NONE";
    if (mRes.status === 200) {
      const mHtml = await mRes.text();
      debug.A_middlepage_title = mHtml.match(/<title>(.*?)<\/title>/)?.[1] || "NO TITLE";
      debug.A_middlepage_snippet = mHtml.substring(0, 300);
    }

    // If redirect, follow it manually
    if (mRes.status >= 300 && mRes.status < 400 && redirectUrl) {
      const fullLoc = redirectUrl.startsWith("http") ? redirectUrl : `https://mooc1-1.chaoxing.com${redirectUrl}`;
      debug.A_redirect_url = fullLoc;
      const rRes = await fetch(fullLoc, { headers: h({ Accept: "text/html,*/*" }), redirect: "manual" });
      debug.A_redirect_status = rRes.status;
      debug.A_redirect_location = rRes.headers.get("location")?.substring(0, 300) || "NONE";
      if (rRes.status === 200) {
        const rHtml = await rRes.text();
        debug.A_redirect_title = rHtml.match(/<title>(.*?)<\/title>/)?.[1] || "NO TITLE";
        // Look for enc in the redirect page
        const encMatch = rHtml.match(/[&?]enc=([a-f0-9]+)/);
        debug.A_redirect_enc = encMatch?.[1] || "NOT FOUND";
        debug.A_redirect_snippet = rHtml.substring(0, 300);
      }
    }

    // Extract stuenc from the Location header
    let stuenc = "";
    const locEncMatch = redirectUrl.match(/[&?]enc=([a-f0-9]+)/);
    if (locEncMatch) stuenc = locEncMatch[1];
    debug.extracted_stuenc = stuenc;

    // ─── Approach A2: Try student page with pageHeader=8 (work tab) ───
    if (stuenc) {
      const stuUrl8 = `https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?courseid=${courseId}&clazzid=${clazzId}&cpi=${cpi}&enc=${stuenc}&t=${Date.now()}&pageHeader=8&v=2&hideHead=0`;
      const stu8Res = await fetch(stuUrl8, { headers: h(), redirect: "follow" });
      const stu8Html = await stu8Res.text();
      debug.A2_pageHeader8_status = stu8Res.status;
      debug.A2_pageHeader8_htmlLength = stu8Html.length;
      debug.A2_pageHeader8_title = stu8Html.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]?.trim() || "NO TITLE";
      
      // Search for ALL enc= occurrences in the full HTML
      const encMatches: string[] = [];
      const encRegex = /[&?"]enc[="][^&"]{5,70}/g;
      let m;
      while ((m = encRegex.exec(stu8Html)) !== null) {
        if (!encMatches.includes(m[0])) encMatches.push(m[0]);
      }
      debug.A2_pageHeader8_encMatches = encMatches.slice(0, 10);

      // Search for work/list URLs
      const workListMatches: string[] = [];
      const wlRegex = /work\/list[^"'\s]{0,300}/g;
      while ((m = wlRegex.exec(stu8Html)) !== null) {
        if (!workListMatches.includes(m[0])) workListMatches.push(m[0].substring(0, 200));
      }
      debug.A2_pageHeader8_workListUrls = workListMatches;

      // Search for iframes
      const iframeMatches: string[] = [];
      const ifRegex = /src=["']([^"']{10,300})["']/g;
      while ((m = ifRegex.exec(stu8Html)) !== null) {
        if (m[1].includes("mooc") || m[1].includes("work") || m[1].includes("list")) {
          iframeMatches.push(m[1].substring(0, 200));
        }
      }
      debug.A2_pageHeader8_iframes = iframeMatches;
      
      // Show more of the HTML body
      const bodyMatch = stu8Html.match(/<body[\s\S]{0,3000}/);
      debug.A2_pageHeader8_bodySnippet = bodyMatch?.[0]?.substring(0, 2000) || stu8Html.substring(0, 2000);

    }

    // ─── Approach B: Try /mycourse/studentcourse directly ───
    const scUrl = `https://mooc1-1.chaoxing.com/mooc-ans/mycourse/studentcourse?courseId=${courseId}&clazzid=${clazzId}&ut=s&cpi=${cpi}&v=2`;
    const scRes = await fetch(scUrl, { headers: h({ Accept: "text/html,*/*" }), redirect: "manual" });
    debug.B_studentcourse_status = scRes.status;
    debug.B_studentcourse_location = scRes.headers.get("location")?.substring(0, 300) || "NONE";
    if (scRes.status === 200) {
      const scHtml = await scRes.text();
      debug.B_studentcourse_title = scHtml.match(/<title>(.*?)<\/title>/)?.[1] || "NO TITLE";
      const encMatch = scHtml.match(/[&?]enc=([a-f0-9]+)/);
      debug.B_studentcourse_enc = encMatch?.[1] || "NOT FOUND";
      // Look for work list URLs
      const wlMatch = scHtml.match(/work\/list[^"'\s]{0,200}/);
      debug.B_studentcourse_workListRef = wlMatch?.[0] || "NOT FOUND";
      debug.B_studentcourse_snippet = scHtml.substring(0, 500);
    }

    // ─── Approach C: Try old /work/getAllWork without enc ───
    const gawUrl = `https://mooc1-2.chaoxing.com/mooc-ans/work/getAllWork?classId=${clazzId}&courseId=${courseId}&isdisplaytable=2&mooc=1&ut=s&cpi=${cpi}`;
    const gawRes = await fetch(gawUrl, { headers: h({ Accept: "text/html,*/*", Host: "mooc1-2.chaoxing.com" }), redirect: "follow" });
    const gawHtml = await gawRes.text();
    debug.C_getAllWork_noEnc_status = gawRes.status;
    debug.C_getAllWork_noEnc_title = gawHtml.match(/<title>(.*?)<\/title>/)?.[1] || "NO TITLE";
    const gaw$ = cheerio.load(gawHtml);
    const inspectTasks = gaw$("a.inspectTask");
    debug.C_getAllWork_noEnc_taskCount = inspectTasks.length;
    if (inspectTasks.length > 0) {
      debug.C_getAllWork_noEnc_firstTask = {
        title: inspectTasks.first().attr("title"),
        data: inspectTasks.first().attr("data"),
        data2: inspectTasks.first().attr("data2"),
      };
      // Also extract enc from the page JS for doHomeWorkNew
      const encJsMatch = gawHtml.match(/doHomeWorkNew[^"]*[&?]enc=([a-f0-9]+)/);
      debug.C_getAllWork_noEnc_encJs = encJsMatch?.[1] || "NOT FOUND";
    }
    debug.C_getAllWork_noEnc_snippet = gawHtml.substring(0, 500);

    // ─── Approach D: Try mooc2/work/list WITH stuenc as both params ───
    if (stuenc) {
      const t = Date.now().toString();
      const wlUrl = `https://mooc1.chaoxing.com/mooc2/work/list?courseId=${courseId}&classId=${clazzId}&cpi=${cpi}&ut=s&t=${t}&stuenc=${stuenc}&enc=${stuenc}`;
      debug.D_workListUrl = wlUrl;
      const wlRes = await fetch(wlUrl, {
        headers: h({ Host: "mooc1.chaoxing.com", Referer: `https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?courseid=${courseId}&clazzid=${clazzId}&cpi=${cpi}&enc=${stuenc}` }),
        redirect: "follow",
      });
      const wlHtml = await wlRes.text();
      debug.D_workList_status = wlRes.status;
      debug.D_workList_title = wlHtml.match(/<title>(.*?)<\/title>/)?.[1] || "NO TITLE";
      const wl$ = cheerio.load(wlHtml);
      debug.D_workList_liCount = wl$(".bottomList ul li[data]").length;
      debug.D_workList_allLiCount = wl$("li").length;
      debug.D_workList_snippet = wlHtml.substring(0, 800);

      // If works found, show first few
      const works: any[] = [];
      wl$(".bottomList ul li[data]").each((_: any, el: any) => {
        works.push({
          data: wl$(el).attr("data")?.substring(0, 150),
          title: wl$(el).find("p.overHidden2").text().trim(),
        });
      });
      debug.D_workList_works = works.slice(0, 3);
    }

    // ─── Approach E: Deep search of student page (pageHeader=-1) ───
    if (stuenc) {
      const stuUrlFull = redirectUrl.startsWith("http") ? redirectUrl : `https://mooc2-ans.chaoxing.com${redirectUrl}`;
      const fullRes = await fetch(stuUrlFull, { headers: h(), redirect: "follow" });
      const fullHtml = await fullRes.text();
      debug.E_studentPage_htmlLength = fullHtml.length;

      // Find context around "work/list" (2000 chars around it)
      const workIdx = fullHtml.indexOf("work/list");
      if (workIdx !== -1) {
        debug.E_workListContext = fullHtml.substring(Math.max(0, workIdx - 1000), workIdx + 1000);
      } else {
        debug.E_workListContext = "NOT FOUND IN HTML";
      }

      // Find ALL 32-char hex strings in the page (potential enc values)
      const hexStrings: string[] = [];
      const hexRegex = /['"=]([a-f0-9]{32})['"&]/g;
      let sm;
      while ((sm = hexRegex.exec(fullHtml)) !== null) {
        if (!hexStrings.includes(sm[1])) hexStrings.push(sm[1]);
      }
      debug.E_all32CharHex = hexStrings;

      // Search for "enc" anywhere near these hex strings
      const encContexts: string[] = [];
      const broadEncRegex = /enc[^a-z][^<]{0,100}[a-f0-9]{20,}/gi;
      while ((sm = broadEncRegex.exec(fullHtml)) !== null) {
        encContexts.push(sm[0].substring(0, 150));
      }
      debug.E_encContexts = encContexts.slice(0, 10);

      // Find getAllWork or openc references
      const hasGetAllWork = fullHtml.includes("getAllWork");
      const hasOpenc = fullHtml.includes("openc");
      debug.E_hasGetAllWork = hasGetAllWork;
      debug.E_hasOpenc = hasOpenc;
      if (hasGetAllWork) {
        const gawIdx = fullHtml.indexOf("getAllWork");
        debug.E_getAllWorkContext = fullHtml.substring(Math.max(0, gawIdx - 200), gawIdx + 300);
      }
    }

    return NextResponse.json(debug, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ ...debug, error: e.message }, { status: 500 });
  }
}
