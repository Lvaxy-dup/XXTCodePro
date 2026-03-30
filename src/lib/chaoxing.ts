import * as cheerio from "cheerio";

const COMMON_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
  Accept: "application/json, text/javascript, */*; q=0.01",
  "X-Requested-With": "XMLHttpRequest",
};

// ─── Types ───────────────────────────────────────────────────────────

export interface Course {
  courseId: string;
  clazzId: string;
  cpi: string;
  courseName: string;
  teacherName: string;
}

export interface WorkItem {
  workId: string;
  workAnswerId: string;
  title: string;
  status: string; // 待做 / 已完成 / 已过期 / 未交
  deadline: string;
  taskUrl: string; // full URL to the task page (mooc2 flow)
}

export interface Question {
  quesId: string;
  type: number; // 0=单选, 1=多选, 2=判断, 3=填空, 4=简答, 17=程序题
  typeName: string;
  title: string; // HTML content of the question
  rawHtml?: string;
  options?: {
    displayKey: string;
    submitValue: string;
    valueHtml: string;
  }[];
  savedAnswer?: string;
  savedCode?: string;
  savedLanguage?: string;
  languageOptions?: { code: string; name: string }[];
}

export interface WorkDetail {
  questions: Question[];
  hiddenFields: {
    enc_work: string;
    totalQuestionNum: string;
    standardEnc: string;
    workRelationId: string;
    workLibraryId: string;
    knowledgeid: string;
    randomOptions: string;
  };
}

export interface RunResult {
  result: boolean;
  status: number;
  right: number;
  wrong: number;
  results: {
    result: string;
    access: string;
    utime: number;
    exit_code: number;
    umemory: number;
  }[];
  errorDetails: {
    total: number;
    isPassed: boolean;
    access: string;
    index: number;
    message: string;
  }[];
  errors: string;
}

export interface EncParams {
  enc: string;
  openc: string;
  stuenc: string; // enc for mooc2 student page
}

// ─── Client ──────────────────────────────────────────────────────────

export class ChaoxingClient {
  private cookie: string;

  constructor(cookie: string) {
    this.cookie = cookie;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      ...COMMON_HEADERS,
      Cookie: this.cookie,
      ...extra,
    };
  }

  /** 1. 获取课程列表 */
  async getCourses(): Promise<Course[]> {
    const url =
      "https://mooc1-1.chaoxing.com/mooc-ans/visit/courselistdata";
    const body = "courseType=1&courseFolderId=0&baseEducation=0&superstarClass=&courseFolderSize=0";

    const res = await fetch(url, {
      method: "POST",
      headers: this.headers({
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://mooc1-1.chaoxing.com/mooc-ans/visit/interaction",
      }),
      body,
    });

    const html = await res.text();
    const $ = cheerio.load(html);
    const courses: Course[] = [];

    $("li.course.clearfix").each((_, el) => {
      const $el = $(el);
      const courseId = $el.attr("courseid") || "";
      const clazzId = $el.attr("clazzid") || "";
      const cpi = $el.attr("personid") || "";
      const courseName = $el.find("span.course-name").attr("title") || "";
      // The last p.line2 (without .margint10) is the teacher; the one with .margint10 is the school
      const $teacherP = $el.find("p.line2:not(.margint10)");
      const teacherName = $teacherP.last().attr("title") || $teacherP.last().text().trim() || "";

      if (courseId) {
        courses.push({ courseId, clazzId, cpi, courseName, teacherName });
      }
    });

    return courses;
  }

  /** 获取课程中间页的 enc 和 openc 参数 */
  async getEncParams(
    courseId: string,
    clazzId: string,
    cpi: string
  ): Promise<EncParams> {
    const url = `https://mooc1-1.chaoxing.com/mooc-ans/visit/stucoursemiddle?courseid=${courseId}&clazzid=${clazzId}&vc=1&cpi=${cpi}&ismooc2=1&v=2`;

    const res = await fetch(url, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: "https://mooc1-1.chaoxing.com/mooc-ans/visit/interaction",
      }),
      redirect: "follow",
    });

    const html = await res.text();

    let enc = "";
    let openc = "";
    let stuenc = "";

    // Extract enc and openc from getAllWork links
    const encMatch = html.match(/[&?]enc=([a-f0-9]+)/);
    if (encMatch) enc = encMatch[1];

    const opencMatch = html.match(/[&?]openc=([a-f0-9]+)/);
    if (opencMatch) openc = opencMatch[1];

    // Extract stuenc from mooc2 student page URL
    // Pattern: mooc2-ans/mycourse/stu?...&enc=XXXX or similar mooc2 links
    const stuencMatch = html.match(/mooc2[^"']*[&?]enc=([a-f0-9]+)/);
    if (stuencMatch) stuenc = stuencMatch[1];

    // Fallback: try from script variables
    if (!enc) {
      const encVarMatch = html.match(/enc\s*[=:]\s*["']([a-f0-9]+)["']/);
      if (encVarMatch) enc = encVarMatch[1];
    }

    // If stuenc not found, use enc as fallback
    if (!stuenc) stuenc = enc;

    return { enc, openc, stuenc };
  }

  /** 2. 获取作业列表 (mooc2 flow: middle page 302 → mooc2 student page → work list) */
  async getWorkList(
    courseId: string,
    clazzId: string,
    cpi: string
  ): Promise<WorkItem[]> {
    // Step 1: Fetch stucoursemiddle with redirect:manual to get the 302 Location
    // The Location header contains the mooc2 student page URL with enc (= stuenc)
    const middleUrl = `https://mooc1-1.chaoxing.com/mooc-ans/visit/stucoursemiddle?courseid=${courseId}&clazzid=${clazzId}&vc=1&cpi=${cpi}&ismooc2=1&v=2`;
    const middleRes = await fetch(middleUrl, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: "https://mooc1-1.chaoxing.com/mooc-ans/visit/interaction",
      }),
      redirect: "manual",
    });

    // Extract stuenc from the 302 Location header
    let stuenc = "";
    let stuPageUrl = "";
    const location = middleRes.headers.get("location") || "";

    if (middleRes.status >= 300 && middleRes.status < 400 && location) {
      stuPageUrl = location.startsWith("http") ? location : `https://mooc1-1.chaoxing.com${location}`;
      const encMatch = stuPageUrl.match(/[&?]enc=([a-f0-9]+)/);
      if (encMatch) stuenc = encMatch[1];
    }

    // Fallback: if not a redirect, try parsing the HTML for enc
    if (!stuenc) {
      const middleHtml = await middleRes.text();
      const encMatch = middleHtml.match(/[&?]enc=([a-f0-9]+)/);
      if (encMatch) stuenc = encMatch[1];
    }

    if (!stuenc) {
      console.error("[getWorkList] Failed to extract stuenc from middle page");
      return [];
    }

    // Step 2: Fetch student page (pageHeader=-1) and extract workEnc from hidden field
    if (!stuPageUrl) {
      stuPageUrl = `https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/stu?courseid=${courseId}&clazzid=${clazzId}&cpi=${cpi}&enc=${stuenc}&t=${Date.now()}&pageHeader=-1&v=2&hideHead=0`;
    }

    const stuRes = await fetch(stuPageUrl, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: middleUrl,
      }),
      redirect: "follow",
    });
    const stuHtml = await stuRes.text();

    // Extract workEnc from hidden input: <input ... name="workEnc" value="xxx" />
    const workEncMatch = stuHtml.match(/name=["']workEnc["'][^>]*value=["']([a-f0-9]+)["']/);
    const workEnc = workEncMatch?.[1] || "";

    if (!workEnc) {
      // Try reverse order: value before name
      const altMatch = stuHtml.match(/value=["']([a-f0-9]{32})["'][^>]*name=["']workEnc["']/);
      if (!altMatch) return [];
    }

    const finalWorkEnc = workEnc || stuenc;
    const t = Date.now().toString();
    const workListUrl = `https://mooc1.chaoxing.com/mooc2/work/list?courseId=${courseId}&classId=${clazzId}&cpi=${cpi}&ut=s&t=${t}&stuenc=${stuenc}&enc=${finalWorkEnc}`;

    // Step 3: Fetch the work list
    const res = await fetch(workListUrl, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: stuPageUrl,
      }),
      redirect: "follow",
    });

    const html = await res.text();
    const $ = cheerio.load(html);
    const works: WorkItem[] = [];

    // New mooc2 format: each <li> has data="taskUrl"
    $(".bottomList ul li[data]").each((_, el) => {
      const $el = $(el);
      const taskUrl = $el.attr("data") || "";
      if (!taskUrl) return;

      // Parse workId, answerId from the task URL
      const urlObj = new URL(taskUrl, "https://mooc1.chaoxing.com");
      const workId = urlObj.searchParams.get("workId") || "";
      const workAnswerId = urlObj.searchParams.get("answerId") || "0";

      const title = $el.find("p.overHidden2").text().trim();
      const status = $el.find("p.status").text().trim() || "未交";

      // Parse remaining time text as deadline hint
      let deadline = "";
      const timeText = $el.find(".time").text().trim();
      if (timeText) deadline = timeText.replace(/^.*?剩余/, "剩余");

      if (workId) {
        works.push({ workId, workAnswerId, title, status, deadline, taskUrl });
      }
    });

    return works;
  }

  /** 3. 获取题目详情 (via task URL → dowork redirect) */
  async getWorkDetail(
    taskUrl: string
  ): Promise<WorkDetail> {
    let html = "";
    let finalUrl = taskUrl;

    // Step 1: Fetch the task URL (may be an intermediate page that redirects via JS)
    const res = await fetch(taskUrl, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Host: new URL(taskUrl).host,
      }),
      redirect: "follow",
    });

    html = await res.text();

    console.log(`[getWorkDetail] Fetched ${finalUrl}`);
    console.log(`[getWorkDetail] Response status: ${res.status}, HTML length: ${html.length}`);
    console.log(`[getWorkDetail] Has singleQuesId: ${html.includes("singleQuesId")}, Has answertype: ${html.includes("answertype")}`);
    console.log(`[getWorkDetail] HTML title match:`, html.match(/<title[^>]*>(.*?)<\/title>/i)?.[1] || "N/A");
    console.log(`[getWorkDetail] First 300 chars of body:`, html.replace(/[\s\S]*?<body[^>]*>/i, "").substring(0, 300));

    if (!html.includes("singleQuesId") && !html.includes("answertype")) {
      console.log("[getWorkDetail] No questions in initial response, looking for JS redirect...");

      let redirectUrl = "";

      // Pattern: location.href = "..." or window.location = "..."
      const locMatch = html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+dowork[^"']*?)["']/i);
      if (locMatch) redirectUrl = locMatch[1];

      // Pattern: location.replace("...")
      if (!redirectUrl) {
        const replaceMatch = html.match(/location\.replace\s*\(\s*["']([^"']+dowork[^"']*?)["']\s*\)/i);
        if (replaceMatch) redirectUrl = replaceMatch[1];
      }

      // Pattern: any URL containing /work/dowork
      if (!redirectUrl) {
        const anyDowork = html.match(/["'](https?:\/\/[^"']*?\/mooc(?:-ans)?(?:\/mooc2)?\/work\/dowork[^"']*?)["']/i);
        if (anyDowork) redirectUrl = anyDowork[1];
      }

      // Pattern: meta refresh
      if (!redirectUrl) {
        const metaMatch = html.match(/<meta[^>]*?url=["']?([^"'\s>]+dowork[^"'\s>]*)/i);
        if (metaMatch) redirectUrl = metaMatch[1];
      }

      // Pattern: general URL with standardEnc (the dowork page always has this)
      if (!redirectUrl) {
        const encMatch = html.match(/["'](https?:\/\/[^"']*?standardEnc=[^"']*?)["']/i);
        if (encMatch) redirectUrl = encMatch[1];
      }

      // Pattern: any full URL in the HTML that goes to work pages
      if (!redirectUrl) {
        const workUrlMatch = html.match(/["'](https?:\/\/mooc1[^"']*?\/work\/[^"']*?workId[^"']*?)["']/i);
        if (workUrlMatch) redirectUrl = workUrlMatch[1];
      }

      if (redirectUrl) {
        // Make absolute if relative
        if (redirectUrl.startsWith("/")) {
          const base = new URL(finalUrl);
          redirectUrl = `${base.protocol}//${base.host}${redirectUrl}`;
        } else if (redirectUrl.startsWith("//")) {
          redirectUrl = `https:${redirectUrl}`;
        }

        console.log("[getWorkDetail] Following JS redirect to:", redirectUrl);
        finalUrl = redirectUrl;

        const res2 = await fetch(finalUrl, {
          method: "GET",
          headers: this.headers({
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            Host: new URL(finalUrl).host,
            Referer: taskUrl,
          }),
          redirect: "follow",
        });

        html = await res2.text();
      } else {
        console.warn("[getWorkDetail] Could not find redirect URL in intermediate page. HTML length:", html.length);
      }
    }

    const $ = cheerio.load(html);

    const allQDivs = $("div.singleQuesId[data]");
    console.log(`[getWorkDetail] Cheerio found ${allQDivs.length} question divs`);
    if (allQDivs.length > 0) {
      const firstQ = allQDivs.first();
      const firstQId = firstQ.attr("data");
      console.log(`[getWorkDetail] First Q attrs:`, JSON.stringify({
        data: firstQ.attr("data"),
        typeName: firstQ.attr("typeName"),
        typename: firstQ.attr("typename"),
        id: firstQ.attr("id"),
        class: firstQ.attr("class"),
      }));
      const atInput = $(`input[name="answertype${firstQId}"]`);
      const atInputScoped = firstQ.find(`input[name="answertype${firstQId}"]`);
      console.log(`[getWorkDetail] answertype input - global: ${atInput.length}, scoped: ${atInputScoped.length}`);
      if (atInput.length > 0) console.log(`[getWorkDetail] answertype val:`, atInput.val());
      if (atInputScoped.length > 0) console.log(`[getWorkDetail] answertype scoped val:`, atInputScoped.val());
      console.log(`[getWorkDetail] First Q children count:`, firstQ.children().length);
      console.log(`[getWorkDetail] First Q has .answerBg:`, firstQ.find(".answerBg").length);
      console.log(`[getWorkDetail] First Q has span[data]:`, firstQ.find("span[data]").length);
      console.log(`[getWorkDetail] First Q inner HTML (first 500):`, (firstQ.html() || "").substring(0, 500));
    }

    // Parse hidden fields (works for both old and new format)
    const hiddenFields = {
      enc_work: ($('#enc_work').val() || $('input[name="enc_work"]').val()) as string || "",
      totalQuestionNum: ($('#totalQuestionNum').val() || $('input[name="totalQuestionNum"]').val()) as string || "",
      standardEnc: ($('#standardEnc').val() || $('input[name="standardEnc"]').val()) as string || "",
      workRelationId: ($('#workId').val() || $('input[name="workRelationId"]').val()) as string || "",
      workLibraryId: "",
      knowledgeid: ($('#knowledgeId').val() || $('input[name="knowledgeid"]').val()) as string || "0",
      randomOptions: ($('#randomOptions').val() || $('input[name="randomOptions"]').val()) as string || "false",
    };

    // workLibraryId is embedded in JS: data.workLibraryId = "XXX"
    const wlMatch = html.match(/workLibraryId\s*[=:]\s*["']([a-f0-9-]+)["']/);
    if (wlMatch) hiddenFields.workLibraryId = wlMatch[1];
    // Fallback: try hidden input
    if (!hiddenFields.workLibraryId) {
      hiddenFields.workLibraryId = ($('#workLibraryId').val() || $('input[name="workLibraryId"]').val()) as string || "";
    }

    const questions: Question[] = [];
    const questionEls = $("div.singleQuesId[data]");

    questionEls.each((_, el) => {
      const $q = $(el);
      const quesId = $q.attr("data") || "";
      if (!quesId) return;

      // Try both scoped and global selectors for answertype input
      const answerTypeInput =
        $q.find(`input[name="answertype${quesId}"]`).length > 0
          ? $q.find(`input[name="answertype${quesId}"]`)
          : $(`input[name="answertype${quesId}"]`);
      const rawAnswer = String(
        $q.find(`#answer${quesId}`).val() ||
        $q.find(`input[name="answer${quesId}"]`).val() ||
        $(`#answer${quesId}`).val() ||
        $(`input[name="answer${quesId}"]`).val() || ""
      );
      // Cheerio may preserve attribute case; try both typeName and typename
      const typeNameAttr = $q.attr("typeName") || $q.attr("typename") || $q.attr("TYPENAME") || "";

      let type = -1;
      let typeName = typeNameAttr;

      if (answerTypeInput.length > 0) {
        const val = answerTypeInput.val() as string;
        if (val !== undefined && val !== "") {
          type = parseInt(val, 10);
          if (isNaN(type)) type = -1;
        }
      }

      // Fallback: read qtype from answerBg divs (Chaoxing sets qtype="0" etc.)
      if (type === -1) {
        const qtypeAttr = $q.find("[qtype]").first().attr("qtype");
        if (qtypeAttr !== undefined && qtypeAttr !== "") {
          const parsed = parseInt(qtypeAttr, 10);
          if (!isNaN(parsed)) type = parsed;
        }
      }

      if (type === -1 && typeNameAttr) {
        if (typeNameAttr.includes("单选")) type = 0;
        else if (typeNameAttr.includes("多选")) type = 1;
        else if (typeNameAttr.includes("判断")) type = 2;
        else if (typeNameAttr.includes("填空")) type = 3;
        else if (typeNameAttr.includes("简答")) type = 4;
        else if (typeNameAttr.includes("程序")) type = 17;
      }

      // Fallback: detect type from inline text like "(单选题)" in the title area
      if (type === -1) {
        const headText = $q.find("h3, .mark_name, .Zy_TItle").first().text();
        if (headText.includes("单选")) { type = 0; typeName = typeName || "单选题"; }
        else if (headText.includes("多选")) { type = 1; typeName = typeName || "多选题"; }
        else if (headText.includes("判断")) { type = 2; typeName = typeName || "判断题"; }
        else if (headText.includes("程序")) { type = 17; typeName = typeName || "程序题"; }
        else if (headText.includes("填空")) { type = 3; typeName = typeName || "填空题"; }
        else if (headText.includes("简答")) { type = 4; typeName = typeName || "简答题"; }
      }

      if (type === -1) {
        // Check for choice indicators FIRST (more common)
        const hasChoiceOptions = $q.find(
          ".mark_letter li, .answerBg, ul.Zy_ulTop li, .stem_answer .clearfix em, input[type='radio'], input[type='checkbox'], div[onclick*='addChoice'], span.num_option"
        ).length > 0;
        const hasChoiceDiv = $q.find("[id^='chamark_']").length > 0 || $q.find("a.check_answer").length > 0;
        const hasProcedural = $q.find(`.proceduralQue, [id="procedural-${quesId}"], .codeEditWrap, .codeEditorBoxDiv`).length > 0;

        if (hasChoiceOptions || hasChoiceDiv) {
          const hasCheckbox =
            $q.find("input[type='checkbox']").length > 0 ||
            $q.find(".num_option_dx, .check_answer_dx").length > 0;
          type = hasCheckbox ? 1 : 0;
          typeName = typeName || parseQuestionType(type);
        } else if (hasProcedural) {
          type = 17;
          typeName = typeName || parseQuestionType(17);
        } else {
          type = 0;
          typeName = typeName || parseQuestionType(0);
        }
      }

      if (!typeName) {
        typeName = parseQuestionType(type);
      }

      let titleHtml = $q.find(".Zy_TItle").html() || "";
      if (!titleHtml) {
        titleHtml = $q.find("h3.mark_name").html() || "";
      }
      if (!titleHtml) {
        titleHtml = $q.find(".mark_name, .TiMu_title, .questionTitle, .question-title").html() || "";
      }
      if (!titleHtml) {
        titleHtml = $q.find("h3, h4").first().html() || "";
      }

      const options: Question["options"] = [];
      if (type === 0 || type === 1 || type === 2) {
        const seen = new Set<string>();

        const OPTION_SELECTORS = [
          ".stem_answer .answerBg",
          ".stem_answer .clearfix.answerBg",
          ".stem_answer .clearfix",
          ".Zy_ulTop li",
          ".Zy_ulBottom li",
          "ul.mark_letter > li",
          ".TiMu .stem_answer li",
          ".stem_answer li",
          ".answerBg",
        ];

        for (const sel of OPTION_SELECTORS) {
          if (options.length > 0) break;
          $q.find(sel).each((_, optEl) => {
            const $opt = $(optEl);

            // Strategy 1: structured child element (.num_option span with data attr)
            const optionNode = $opt
              .find(".num_option, .num_option_dx, em, b, .option_ABCD, [class*='num_option']")
              .first();
            let displayKey = optionNode.text().trim();
            let submitValue = optionNode.attr("data")?.trim() || displayKey;
            let valueHtml =
              $opt.find(".answer_p, .after_wid, .fl.answer_p, .fl.after_wid, .answerContent, p:not(.num_option):not(.num_option_dx)").first().html()?.trim() ||
              "";
            if (!valueHtml && optionNode.length > 0) {
              valueHtml = $opt.clone().children(".num_option, .num_option_dx, em, b, [class*='num_option']").remove().end().html()?.trim() || "";
            }

            // Strategy 2: plain text format "A. text" or "A、text" (preview page)
            if (!submitValue) {
              const fullText = $opt.text().trim();
              const m = fullText.match(/^([A-Z])[\.\．、\s]\s*([\s\S]*)/);
              if (m) {
                displayKey = m[1];
                submitValue = m[1];
                valueHtml = m[2].trim();
              }
            }

            if (!submitValue || seen.has(submitValue)) return;

            seen.add(submitValue);
            options.push({
              displayKey: displayKey || submitValue,
              submitValue,
              valueHtml: valueHtml || submitValue,
            });
          });
        }

        // Extra: also try .mark_letter li, .qtDetail li for preview pages
        if (options.length === 0) {
          $q.find(".mark_letter li, .qtDetail li, ul.Zy_ulTop li").each((_, li) => {
            const text = $(li).text().trim();
            const m = text.match(/^([A-Z])[\.\．、\s]\s*([\s\S]*)/);
            if (!m) return;
            const sv = m[1];
            if (seen.has(sv)) return;
            seen.add(sv);
            options.push({ displayKey: sv, submitValue: sv, valueHtml: m[2].trim() || sv });
          });
        }

        if (options.length === 0) {
          $q.find("a.check_answer, a.check_answer_dx, [class*='check_answer']").each((_, el) => {
            const $el = $(el);
            const submitValue = $el.attr("data")?.trim() || $el.text().trim() || "";
            if (!submitValue || seen.has(submitValue)) return;
            seen.add(submitValue);
            const $parent = $el.closest("li, .answerBg, .clearfix, div");
            const valueHtml = $parent?.find(".answer_p, .after_wid, p:last-child").first().html()?.trim() || "";
            options.push({
              displayKey: submitValue,
              submitValue,
              valueHtml: valueHtml || submitValue,
            });
          });
        }

        if (options.length === 0) {
          $q.find("[class*='choice']").each((_, choiceEl) => {
            const $choice = $(choiceEl);
            const submitValue = $choice.attr("data")?.trim() || "";
            const displayKey = $choice.text().trim() || submitValue;
            if (!submitValue || seen.has(submitValue)) return;
            seen.add(submitValue);
            const valueHtml =
              $choice.parent().find(".answer_p, .after_wid").first().html()?.trim() || "";
            options.push({
              displayKey,
              submitValue,
              valueHtml: valueHtml || submitValue,
            });
          });
        }

        if (options.length === 0) {
          $q.find("input[type='radio'], input[type='checkbox']").each((_, el) => {
            const $input = $(el);
            const submitValue = ($input.val() as string)?.trim() || "";
            if (!submitValue || seen.has(submitValue)) return;
            seen.add(submitValue);
            const $label = $input.closest("label").length
              ? $input.closest("label")
              : $input.parent().find("label").first();
            const valueHtml = $label.html()?.trim() || submitValue;
            options.push({
              displayKey: submitValue,
              submitValue,
              valueHtml,
            });
          });
        }

        // Ultimate fallback: find span[data] inside .answerBg or onclick=addChoice containers
        if (options.length === 0) {
          $q.find("div[onclick*='addChoice'], div.answerBg, div.clearfix.answerBg").each((_, el) => {
            const $opt = $(el);
            const $span = $opt.find("span[data]").first();
            const submitValue = $span.attr("data")?.trim() || "";
            if (!submitValue || seen.has(submitValue)) return;
            seen.add(submitValue);
            const displayKey = $span.text().trim() || submitValue;
            const $content = $opt.find(".answer_p, div.fl").not($span).first();
            const valueHtml = $content.html()?.trim() || $opt.text().replace(displayKey, "").trim() || submitValue;
            options.push({ displayKey, submitValue, valueHtml });
          });
        }

        // Last resort: any span with single-char data attr (A-Z) inside the question
        if (options.length === 0) {
          $q.find("span[data]").each((_, el) => {
            const $span = $(el);
            const submitValue = $span.attr("data")?.trim() || "";
            if (!submitValue || seen.has(submitValue)) return;
            if (!/^[A-Za-z]$/.test(submitValue)) return;
            seen.add(submitValue);
            const displayKey = $span.text().trim() || submitValue;
            const $parent = $span.parent();
            const parentText = $parent.text().replace(displayKey, "").trim();
            const $sibling = $span.next();
            const valueHtml = $sibling.html()?.trim() || parentText || submitValue;
            options.push({ displayKey, submitValue, valueHtml });
          });
        }
      }

      const languageOptions: { code: string; name: string }[] = [];
      let savedCode: string | undefined;
      let savedLanguage: string | undefined;

      if (type === 17) {
        $q.find("select#languageSelect option, select[id*=language] option").each(
          (_, opt) => {
            const $opt = $(opt);
            const val = $opt.attr("value") || "";
            if (val && val !== "-1") {
              languageOptions.push({ code: val, name: $opt.text().trim() });
            }
          }
        );

        if (languageOptions.length === 0) {
          const regex = /"codenum"\s*:\s*"(\d+)"\s*,\s*"codeName"\s*:\s*"([^"]+)"/g;
          let match;
          while ((match = regex.exec(html)) !== null) {
            const code = match[1];
            const name = match[2];
            if (code !== "-1" && !languageOptions.find(l => l.code === code)) {
              languageOptions.push({ code, name });
            }
          }
        }

        if (languageOptions.length === 0) {
          $("#languageSelect option").each((_, opt) => {
            const $opt = $(opt);
            const val = $opt.attr("value") || "";
            if (val && val !== "-1") {
              languageOptions.push({ code: val, name: $opt.text().trim() });
            }
          });
        }

        const parsedAnswer = extractProgrammingAnswer(rawAnswer);
        savedCode = parsedAnswer.savedCode;
        savedLanguage = parsedAnswer.savedLanguage;

        if (!savedLanguage) {
          const scriptState = extractScriptLanguageState(html, quesId);
          savedLanguage = scriptState.savedLanguage;
        }

        if (!savedCode) {
          const preparedCodeAttr = $q.find(`.codeEditorBoxDiv[data-business-id="${quesId}"]`).attr("prepared-code");
          if (preparedCodeAttr && preparedCodeAttr !== "[]") {
            const prepared = extractProgrammingAnswer(preparedCodeAttr);
            savedCode = prepared.savedCode;
            savedLanguage = savedLanguage || prepared.savedLanguage;
          }
        }
      }

      questions.push({
        quesId,
        type,
        typeName,
        title: titleHtml,
        rawHtml: $q.html() || undefined,
        options: options.length > 0 ? options : undefined,
        savedAnswer: rawAnswer || undefined,
        savedCode,
        savedLanguage,
        languageOptions: languageOptions.length > 0 ? languageOptions : undefined,
      });
    });

    return { questions, hiddenFields };
  }

  /** 4. 运行代码（程序题） */
  async runCode(
    code: string,
    language: string,
    quesId: string,
    workLibraryId: string,
    classId: string
  ): Promise<RunResult> {
    const url =
      "https://mooc1-api.chaoxing.com/mooc-ans/exam/test/procedural-run";

    const body = new URLSearchParams({
      type: "work",
      language,
      code,
      quesid: quesId,
      workLibraryId,
      classId,
    });

    const res = await fetch(url, {
      method: "POST",
      headers: this.headers({
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://mooc1-2.chaoxing.com/mooc-ans/work/doHomeWorkNew",
        Host: "mooc1-api.chaoxing.com",
      }),
      body: body.toString(),
    });

    return res.json();
  }

  /** 5. 提交答案 */
  async submitWork(params: {
    courseId: string;
    classId: string;
    cpi: string;
    workId: string;
    workAnswerId: string;
    enc_work: string;
    totalQuestionNum: string;
    standardEnc: string;
    randomOptions: string;
    answers: {
      quesId: string;
      answerType: number;
      answer: string; // Choice: "B", Programming: JSON array string
    }[];
    isDraft?: boolean; // true=暂存(pyFlag=1), false=正式提交
  }): Promise<{ status: boolean; msg?: string }> {
    const isDraft = params.isDraft ?? false;

    // Query params
    const queryObj: Record<string, string> = {
      _classId: params.classId,
      courseid: params.courseId,
      token: params.enc_work,
      totalQuestionNum: params.totalQuestionNum,
      ua: "pc",
      formType: "post",
      saveStatus: "1",
      version: "1",
    };
    if (isDraft) queryObj.pyFlag = "1";
    const queryParams = new URLSearchParams(queryObj);

    const url = `https://mooc1.chaoxing.com/mooc-ans/work/addStudentWorkNewWeb?${queryParams}`;

    // Build form data
    const formParts: string[] = [];
    formParts.push(`courseId=${params.courseId}`);
    formParts.push(`classId=${params.classId}`);
    formParts.push(`knowledgeid=0`);
    formParts.push(`cpi=${params.cpi}`);
    formParts.push(`workRelationId=${params.workId}`);
    formParts.push(`workAnswerId=${params.workAnswerId}`);
    formParts.push(`jobid=`);
    formParts.push(`standardEnc=${params.standardEnc}`);
    formParts.push(`enc_work=${params.enc_work}`);
    formParts.push(`totalQuestionNum=${params.totalQuestionNum}`);
    formParts.push(`pyFlag=${isDraft ? "1" : ""}`);

    // answerwqbid is comma-separated quesIds
    const quesIds = params.answers.map((a) => a.quesId).join(",");
    formParts.push(`answerwqbid=${encodeURIComponent(quesIds + ",")}`);
    formParts.push(`mooc2=1`);
    formParts.push(`randomOptions=${params.randomOptions || "false"}`);
    formParts.push(`workTimesEnc=`);

    // Per-question answers
    for (const ans of params.answers) {
      formParts.push(`answertype${ans.quesId}=${ans.answerType}`);
      // Choice answers (type 0,1,2) don't need URL encoding; programming (17) does
      if (ans.answerType === 17) {
        formParts.push(`answer${ans.quesId}=${encodeURIComponent(ans.answer)}`);
      } else {
        formParts.push(`answer${ans.quesId}=${ans.answer}`);
      }
    }

    const body = formParts.join("&");

    const res = await fetch(url, {
      method: "POST",
      headers: this.headers({
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://mooc1.chaoxing.com/mooc-ans/mooc2/work/dowork",
        Host: "mooc1.chaoxing.com",
        "X-Requested-With": "XMLHttpRequest",
      }),
      body,
    });

    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { status: text.includes("success") || text.includes("成功"), msg: text };
    }
  }
}

function parseQuestionType(type: number): string {
  const typeNames: Record<number, string> = {
    0: "单选题",
    1: "多选题",
    2: "判断题",
    3: "填空题",
    4: "简答题",
    17: "程序题",
  };

  return typeNames[type] || `题型${type}`;
}

function extractProgrammingAnswer(rawAnswer: string): {
  savedCode?: string;
  savedLanguage?: string;
} {
  if (!rawAnswer) {
    return {};
  }

  try {
    const parsed = JSON.parse(rawAnswer);
    const first = Array.isArray(parsed) ? parsed[0] : undefined;
    if (!first || typeof first !== "object") {
      return {};
    }

    return {
      savedCode: typeof first.answerTxt === "string" ? first.answerTxt : undefined,
      savedLanguage:
        first.language !== undefined && first.language !== null
          ? String(first.language)
          : undefined,
    };
  } catch {
    return {};
  }
}

function extractScriptLanguageState(html: string, quesId: string): {
  savedLanguage?: string;
} {
  const escapedQid = quesId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const scriptPattern = new RegExp(
    `var\\s+currLanguageName\\s*=\\s*"([^"]*)"[\\s\\S]*?var\\s+currLanguageIndex\\s*=\\s*"([^"]*)"[\\s\\S]*?businessId:\\s*${escapedQid}`,
    "i"
  );
  const match = html.match(scriptPattern);
  const currLanguageIndex = match?.[2];

  if (!currLanguageIndex || currLanguageIndex === "-1") {
    return {};
  }

  return {
    savedLanguage: currLanguageIndex,
  };
}

// ─── Helper: Build programming answer payload ────────────────────────

export function buildProgrammingAnswer(
  code: string,
  language: number
): string {
  // HTML-escape the code for the `answer` field
  const htmlEscaped = code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const answerObj = [
    {
      language,
      answer: `<pre class="line-numbers hover newProcedure"><code class="language-plain" lang="Plain Text">${htmlEscaped}</code></pre>`,
      answerTxt: code,
    },
  ];

  return JSON.stringify(answerObj);
}

// ─── Status code mapping ─────────────────────────────────────────────

export const RUN_STATUS: Record<number, string> = {
  0: "Partial",
  1: "Accepted",
  2: "Wrong Answer",
  3: "Runtime Error",
  4: "Time Limit Exceeded",
  6: "Compile Error",
  8: "Server Timeout",
};
