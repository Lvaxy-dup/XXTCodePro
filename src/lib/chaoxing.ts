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
  status: string; // 待做 / 已完成 / 已过期
  deadline: string;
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
      const teacherName = $el.find("p.line2").attr("title") || "";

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

    // Extract enc and openc from the page content (usually in JS or links)
    let enc = "";
    let openc = "";

    // Try to find in getAllWork links
    const encMatch = html.match(/[&?]enc=([a-f0-9]+)/);
    if (encMatch) enc = encMatch[1];

    const opencMatch = html.match(/[&?]openc=([a-f0-9]+)/);
    if (opencMatch) openc = opencMatch[1];

    // Also try from script variables
    if (!enc) {
      const encVarMatch = html.match(/enc\s*[=:]\s*["']([a-f0-9]+)["']/);
      if (encVarMatch) enc = encVarMatch[1];
    }
    if (!openc) {
      const opencVarMatch = html.match(/openc\s*[=:]\s*["']([a-f0-9]+)["']/);
      if (opencVarMatch) openc = opencVarMatch[1];
    }

    return { enc, openc };
  }

  /** 2. 获取作业列表 */
  async getWorkList(
    courseId: string,
    clazzId: string,
    cpi: string,
    enc: string,
    openc: string
  ): Promise<WorkItem[]> {
    const params = new URLSearchParams({
      classId: clazzId,
      courseId,
      isdisplaytable: "2",
      mooc: "1",
      ut: "s",
      enc,
      cpi,
      openc,
    });

    const url = `https://mooc1-2.chaoxing.com/mooc-ans/work/getAllWork?${params}`;

    const res = await fetch(url, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: `https://mooc1-1.chaoxing.com/mooc-ans/visit/stucoursemiddle?courseid=${courseId}&clazzid=${clazzId}`,
        Host: "mooc1-2.chaoxing.com",
      }),
      redirect: "follow",
    });

    const html = await res.text();
    const $ = cheerio.load(html);
    const works: WorkItem[] = [];

    $("li").each((_, el) => {
      const $el = $(el);
      const $link = $el.find("a.inspectTask");
      if (!$link.length) return;

      const workId = $link.attr("data") || "";
      const workAnswerId = $link.attr("data2") || "";
      const title = $link.attr("title") || $link.text().trim();

      // Parse status
      let status = "待做";
      const statusText = $el.find("strong").text().trim();
      if (statusText) status = statusText;
      // Also check for completed/expired classes
      if ($el.find(".Completed").length || $el.hasClass("done")) {
        status = "已完成";
      }

      // Parse deadline
      let deadline = "";
      const deadlineText = $el.text();
      const deadlineMatch = deadlineText.match(
        /(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})/
      );
      if (deadlineMatch) deadline = deadlineMatch[1];

      if (workId) {
        works.push({ workId, workAnswerId, title, status, deadline });
      }
    });

    return works;
  }

  /** 3. 获取题目详情 */
  async getWorkDetail(
    courseId: string,
    clazzId: string,
    workId: string,
    workAnswerId: string,
    cpi: string,
    enc: string,
    openc: string
  ): Promise<WorkDetail> {
    const params = new URLSearchParams({
      courseId,
      classId: clazzId,
      workId,
      workAnswerId,
      isdisplaytable: "2",
      mooc: "1",
      enc,
      workSystem: "0",
      cpi,
      openc,
    });

    const url = `https://mooc1-2.chaoxing.com/mooc-ans/work/doHomeWorkNew?${params}`;

    const res = await fetch(url, {
      method: "GET",
      headers: this.headers({
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: `https://mooc1-2.chaoxing.com/mooc-ans/work/getAllWork?classId=${clazzId}&courseId=${courseId}`,
        Host: "mooc1-2.chaoxing.com",
      }),
      redirect: "follow",
    });

    const html = await res.text();
    const $ = cheerio.load(html);

    // Parse hidden fields
    const hiddenFields = {
      enc_work: $('input[name="enc_work"]').val() as string || "",
      totalQuestionNum: $('input[name="totalQuestionNum"]').val() as string || "",
      standardEnc: $('input[name="standardEnc"]').val() as string || "",
      workRelationId: $('input[name="workRelationId"]').val() as string || "",
      workLibraryId: $('input[name="workLibraryId"]').val() as string || "",
      knowledgeid: $('input[name="knowledgeid"]').val() as string || "0",
      randomOptions: $('input[name="randomOptions"]').val() as string || "false",
    };

    // Parse questions
    const questions: Question[] = [];

    $("div.TiMu").each((_, el) => {
      const $q = $(el);
      const quesId = $q.attr("data") || "";

      // Determine question type from answer type input
      const answerTypeVal = $q.find(`input[name="answertype${quesId}"]`).val() as string;
      const type = answerTypeVal ? parseInt(answerTypeVal, 10) : 17;

      // Get question title HTML
      const titleHtml = $q.find(".Zy_TItle").html() || "";

      // Parse language options for programming questions
      const languageOptions: { code: string; name: string }[] = [];
      $q.find("select#languageSelect option, select[id*=language] option").each(
        (_, opt) => {
          const $opt = $(opt);
          languageOptions.push({
            code: $opt.attr("value") || "",
            name: $opt.text().trim(),
          });
        }
      );

      // Also check global languageSelect
      if (languageOptions.length === 0) {
        $("#languageSelect option").each((_, opt) => {
          const $opt = $(opt);
          languageOptions.push({
            code: $opt.attr("value") || "",
            name: $opt.text().trim(),
          });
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
