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
  type: number; // 17 = 程序题
  title: string; // HTML content of the question
  options?: { key: string; value: string }[];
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
    cpi: string,
    _enc: string,
    _openc: string,
    _stuenc: string = ""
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
    // The task URL redirects to /mooc2/work/dowork with standardEnc
    const res = await fetch(taskUrl, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Host: new URL(taskUrl).host,
      }),
      redirect: "follow",
    });

    const html = await res.text();
    const $ = cheerio.load(html);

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

    // Parse questions — handle both formats:
    // Old: div.TiMu[data] with .Zy_TItle
    // New: div.questionLi.singleQuesId[data] with h3.mark_name
    const questions: Question[] = [];

    // Select question containers (both old and new)
    const questionEls = $("div.singleQuesId[data]");

    questionEls.each((_, el) => {
      const $q = $(el);
      const quesId = $q.attr("data") || "";
      if (!quesId) return;

      // Determine question type
      const answerTypeVal = $(`input[name="answertype${quesId}"]`).val() as string;
      const type = answerTypeVal ? parseInt(answerTypeVal, 10) : 17;

      // Get question title HTML (try both formats)
      let titleHtml = $q.find(".Zy_TItle").html() || "";
      if (!titleHtml) {
        titleHtml = $q.find("h3.mark_name").html() || "";
      }

      // Parse language options from JS: languages.push({ "codenum": "22", "codeName": "Python 3.12.12", ... })
      const languageOptions: { code: string; name: string }[] = [];

      // Try select element first (old format)
      $q.find("select#languageSelect option, select[id*=language] option").each(
        (_, opt) => {
          const $opt = $(opt);
          const val = $opt.attr("value") || "";
          if (val && val !== "-1") {
            languageOptions.push({ code: val, name: $opt.text().trim() });
          }
        }
      );

      // If no select options found, parse from JS
      if (languageOptions.length === 0) {
        // Find the script block for this question's procedural section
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

      // Also try global languageSelect (old format)
      if (languageOptions.length === 0) {
        $("#languageSelect option").each((_, opt) => {
          const $opt = $(opt);
          const val = $opt.attr("value") || "";
          if (val && val !== "-1") {
            languageOptions.push({ code: val, name: $opt.text().trim() });
          }
        });
      }

      questions.push({
        quesId,
        type,
        title: titleHtml,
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
    answers: {
      quesId: string;
      answerType: number;
      answer: string; // For programming: JSON array string
    }[];
    saveStatus?: number; // 0=draft, 1=submit
  }): Promise<{ status: boolean; msg?: string }> {
    const { saveStatus = 1 } = params;

    const queryParams = new URLSearchParams({
      _classId: params.classId,
      courseid: params.courseId,
      token: params.enc_work,
      totalQuestionNum: params.totalQuestionNum,
      ua: "pc",
      formType: "post",
      saveStatus: saveStatus.toString(),
      version: "1",
    });

    const url = `https://mooc1-api.chaoxing.com/mooc-ans/work/addStudentWorkNewWeb?${queryParams}`;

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
    formParts.push(`pyFlag=`);

    // answerwqbid is comma-separated quesIds
    const quesIds = params.answers.map((a) => a.quesId).join(",");
    formParts.push(`answerwqbid=${quesIds},`);
    formParts.push(`mooc2=1`);
    formParts.push(`randomOptions=false`);
    formParts.push(`workTimesEnc=`);

    // Per-question answers
    for (const ans of params.answers) {
      formParts.push(`answertype${ans.quesId}=${ans.answerType}`);
      formParts.push(
        `answer${ans.quesId}=${encodeURIComponent(ans.answer)}`
      );
    }

    const body = formParts.join("&");

    const res = await fetch(url, {
      method: "POST",
      headers: this.headers({
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Referer: "https://mooc1-2.chaoxing.com/mooc-ans/work/doHomeWorkNew",
        Host: "mooc1-api.chaoxing.com",
      }),
      body,
    });

    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      // Sometimes returns HTML or plain text
      return { status: text.includes("success") || text.includes("成功"), msg: text };
    }
  }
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
