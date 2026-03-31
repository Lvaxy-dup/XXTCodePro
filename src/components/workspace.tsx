"use client"

import { useState, useCallback, useEffect, useMemo, useRef } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { CodeEditor } from "@/components/code-editor"
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable"

// ─── Types ───────────────────────────────────────────────────────────

interface Question {
  quesId: string
  type: number
  typeName: string
  title: string
  rawHtml?: string
  options?: {
    displayKey: string
    submitValue: string
    valueHtml: string
  }[]
  savedAnswer?: string
  savedCode?: string
  savedLanguage?: string
  languageOptions?: { code: string; name: string }[]
}

interface HiddenFields {
  enc_work: string
  totalQuestionNum: string
  standardEnc: string
  workRelationId: string
  workLibraryId: string
  knowledgeid: string
  randomOptions: string
}

interface WorkDetail {
  questions: Question[]
  hiddenFields: HiddenFields
}

interface RunResultData {
  result: boolean
  status: number
  right: number
  wrong: number
  results: { result: string; access: string; utime: number; exit_code: number; umemory: number }[]
  errorDetails: { total: number; isPassed: boolean; access: string; index: number; message: string }[]
  errors: string
}

interface WorkspaceViewProps {
  workId: string
  workTitle: string
  courseId: string
  classId: string
  workAnswerId: string
  cpi: string
  courseName: string
  detail: WorkDetail | null
  loading: boolean
  error: string
}

// ─── Constants ───────────────────────────────────────────────────────

const EMPTY_QUESTIONS: Question[] = []

const STATUS_MAP: Record<number, { label: string; color: string }> = {
  0: { label: "Partial", color: "text-amber-600" },
  1: { label: "Accepted", color: "text-emerald-600" },
  2: { label: "Wrong Answer", color: "text-red-500" },
  3: { label: "Runtime Error", color: "text-red-500" },
  4: { label: "Time Limit Exceeded", color: "text-amber-600" },
  6: { label: "Compile Error", color: "text-red-500" },
  8: { label: "Server Timeout", color: "text-muted-foreground" },
}

const LANG_EDITOR_MAP: Record<string, string> = {
  "2": "csharp", "1": "cpp", "17": "cpp", "3": "java", "4": "vb",
  "5": "python", "6": "go", "7": "ruby", "16": "python", "22": "python",
  "9": "plaintext", "10": "clojure", "11": "shell", "13": "mysql",
  "19": "javascript", "20": "r",
}

const TYPE_LABELS: Record<number, string> = {
  0: "单选",
  1: "多选",
  2: "判断",
  17: "编程",
}

// ─── Helpers ─────────────────────────────────────────────────────────

function buildProgrammingAnswer(code: string, language: number) {
  const htmlEscaped = code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
  return JSON.stringify([{
    language,
    answer: `<pre class="line-numbers hover newProcedure"><code class="language-plain" lang="Plain Text">${htmlEscaped}</code></pre>`,
    answerTxt: code,
  }])
}

function normalizeChoiceAnswer(answer: string, options: Question["options"] | undefined) {
  if (!answer || !options?.length) return answer || ""
  const selected = new Set(answer.split(""))
  return options.filter((o) => selected.has(o.submitValue)).map((o) => o.submitValue).join("")
}

function parseChoiceOptionsFromRawHtml(rawHtml: string | undefined) {
  if (!rawHtml || typeof window === "undefined") return [] as NonNullable<Question["options"]>

  const container = document.createElement("div")
  container.innerHTML = rawHtml
  const options: NonNullable<Question["options"]> = []
  const seen = new Set<string>()

  const SELECTORS = [
    ".stem_answer .answerBg",
    ".stem_answer .clearfix.answerBg",
    ".stem_answer .clearfix",
    ".Zy_ulTop li",
    ".Zy_ulBottom li",
    "ul.mark_letter > li",
    ".TiMu .stem_answer li",
    ".stem_answer li",
    ".answerBg",
  ]

  for (const selector of SELECTORS) {
    if (options.length > 0) break
    container.querySelectorAll(selector).forEach((node) => {
      const optionNode = node.querySelector(".num_option, .num_option_dx, em, b, .option_ABCD, [class*='num_option']")
      let displayKey = optionNode?.textContent?.trim() || ""
      let submitValue = optionNode?.getAttribute("data")?.trim() || displayKey
      let valueHtml = ""
      const valueNode = node.querySelector(".answer_p, .after_wid, .fl.answer_p, .fl.after_wid, .answerContent, p:not(.num_option):not(.num_option_dx)")
      valueHtml = valueNode?.innerHTML?.trim() || ""
      if (!valueHtml && optionNode) {
        const clone = node.cloneNode(true) as HTMLElement
        clone.querySelector(".num_option, .num_option_dx, em, b, [class*='num_option']")?.remove()
        valueHtml = clone.innerHTML?.trim() || ""
      }

      if (!submitValue) {
        const fullText = (node as HTMLElement).textContent?.trim() || ""
        const m = fullText.match(/^([A-Z])[\.\．、\s]\s*([\s\S]*)/)
        if (m) {
          displayKey = m[1]
          submitValue = m[1]
          valueHtml = m[2].trim()
        }
      }

      if (!submitValue || seen.has(submitValue)) return
      seen.add(submitValue)
      options.push({ displayKey: displayKey || submitValue, submitValue, valueHtml: valueHtml || submitValue })
    })
  }

  if (options.length === 0) {
    container.querySelectorAll(".mark_letter li, .qtDetail li").forEach((li) => {
      const text = (li as HTMLElement).textContent?.trim() || ""
      const m = text.match(/^([A-Z])[\.\．、\s]\s*([\s\S]*)/)
      if (!m) return
      const sv = m[1]
      if (seen.has(sv)) return
      seen.add(sv)
      options.push({ displayKey: sv, submitValue: sv, valueHtml: m[2].trim() || sv })
    })
  }

  if (options.length === 0) {
    container.querySelectorAll("a.check_answer, a.check_answer_dx, [class*='check_answer']").forEach((el) => {
      const sv = el.getAttribute("data")?.trim() || el.textContent?.trim() || ""
      if (!sv || seen.has(sv)) return
      seen.add(sv)
      const parent = el.closest("li, .answerBg, .clearfix, div")
      const vh = parent?.querySelector(".answer_p, .after_wid, p:last-child")?.innerHTML?.trim() || ""
      options.push({ displayKey: sv, submitValue: sv, valueHtml: vh || sv })
    })
  }

  if (options.length === 0) {
    container.querySelectorAll("input[type='radio'], input[type='checkbox']").forEach((input) => {
      const sv = (input as HTMLInputElement).value?.trim() || ""
      if (!sv || seen.has(sv)) return
      seen.add(sv)
      const label = input.closest("label") || input.parentElement?.querySelector("label")
      options.push({ displayKey: sv, submitValue: sv, valueHtml: label?.innerHTML?.trim() || sv })
    })
  }

  if (options.length === 0) {
    container.querySelectorAll("div[onclick*='addChoice'], div.answerBg, div.clearfix.answerBg").forEach((el) => {
      const span = el.querySelector("span[data]")
      const sv = span?.getAttribute("data")?.trim() || ""
      if (!sv || seen.has(sv)) return
      seen.add(sv)
      const dk = span?.textContent?.trim() || sv
      const content = el.querySelector(".answer_p, div.fl:not(span)")
      const vh = content?.innerHTML?.trim() || el.textContent?.replace(dk, "").trim() || sv
      options.push({ displayKey: dk, submitValue: sv, valueHtml: vh })
    })
  }

  if (options.length === 0) {
    container.querySelectorAll("span[data]").forEach((span) => {
      const sv = span.getAttribute("data")?.trim() || ""
      if (!sv || seen.has(sv) || !/^[A-Za-z]$/.test(sv)) return
      seen.add(sv)
      const dk = span.textContent?.trim() || sv
      const sibling = span.nextElementSibling
      const vh = sibling?.innerHTML?.trim() || span.parentElement?.textContent?.replace(dk, "").trim() || sv
      options.push({ displayKey: dk, submitValue: sv, valueHtml: vh })
    })
  }

  return options
}

// ─── Panel Card wrapper ──────────────────────────────────────────────

function PanelCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`h-full rounded-xl bg-card border shadow-sm overflow-hidden flex flex-col ${className}`}>
      {children}
    </div>
  )
}

function PanelHeader({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex items-center justify-between px-5 py-3.5 border-b bg-card shrink-0 ${className}`}>
      {children}
    </div>
  )
}

// ─── Main Component ──────────────────────────────────────────────────

export function WorkspaceView({
  workId, workTitle, courseId, classId, workAnswerId, cpi, courseName,
  detail, loading, error,
}: WorkspaceViewProps) {
  const [codeMap, setCodeMap] = useState<Record<string, string>>({})
  const [langMap, setLangMap] = useState<Record<string, string>>({})
  const [choiceMap, setChoiceMap] = useState<Record<string, string>>({})
  const [runResults, setRunResults] = useState<Record<string, RunResultData>>({})
  const [runningId, setRunningId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState<{ status: boolean; msg?: string } | null>(null)
  const [activeQId, setActiveQId] = useState<string | null>(null)
  const questionRefs = useRef<Record<string, HTMLDivElement | null>>({})

  const questions = detail?.questions ?? EMPTY_QUESTIONS

  // Separate programming and non-programming questions
  const programmingQuestions = useMemo(() => questions.filter(q => q.type === 17), [questions])
  const hasProgramming = programmingQuestions.length > 0
  // For programming view, track which programming question is active
  const [activeProgramIdx, setActiveProgramIdx] = useState(0)

  const allOptions = useMemo(() => {
    const map: Record<string, NonNullable<Question["options"]>> = {}
    for (const q of questions) {
      if (q.type === 0 || q.type === 1 || q.type === 2) {
        map[q.quesId] = q.options?.length ? q.options : parseChoiceOptionsFromRawHtml(q.rawHtml)
      }
    }
    return map
  }, [questions])

  const getCode = useCallback((qId: string) => codeMap[qId] || "", [codeMap])
  const setCode = useCallback(
    (qId: string, code: string) => setCodeMap((prev) => ({ ...prev, [qId]: code })),
    []
  )
  const getChoice = useCallback((qId: string) => choiceMap[qId] || "", [choiceMap])

  const toggleChoice = useCallback((question: Question, submitValue: string) => {
    setChoiceMap((prev) => {
      if (question.type !== 1) {
        return { ...prev, [question.quesId]: submitValue }
      }
      const selected = new Set((prev[question.quesId] || "").split("").filter(Boolean))
      if (selected.has(submitValue)) selected.delete(submitValue)
      else selected.add(submitValue)
      const opts = allOptions[question.quesId] || []
      const normalized = opts.filter((o) => selected.has(o.submitValue)).map((o) => o.submitValue).join("")
      return { ...prev, [question.quesId]: normalized }
    })
  }, [allOptions])

  const getLang = useCallback((qId: string) => {
    if (langMap[qId]) return langMap[qId]
    const q = questions.find((q) => q.quesId === qId)
    if (q?.savedLanguage) return q.savedLanguage
    if (q?.languageOptions?.length) {
      const python3 = q.languageOptions.find((o) => o.code === "22")
      if (python3) return python3.code
      return q.languageOptions[0].code
    }
    return "22"
  }, [langMap, questions])

  const setLang = useCallback(
    (qId: string, lang: string) => setLangMap((prev) => ({ ...prev, [qId]: lang })),
    []
  )

  const isAnswered = useCallback((q: Question) => {
    if (q.type === 17) return !!codeMap[q.quesId]
    return !!choiceMap[q.quesId]
  }, [codeMap, choiceMap])

  useEffect(() => {
    if (!detail) return
    setCodeMap((prev) => {
      const next = { ...prev }
      for (const q of detail.questions) {
        if (q.savedCode !== undefined && next[q.quesId] === undefined) next[q.quesId] = q.savedCode
      }
      return next
    })
    setLangMap((prev) => {
      const next = { ...prev }
      for (const q of detail.questions) {
        if (q.savedLanguage && next[q.quesId] === undefined) next[q.quesId] = q.savedLanguage
      }
      return next
    })
    setChoiceMap((prev) => {
      const next = { ...prev }
      for (const q of detail.questions) {
        if (q.savedAnswer !== undefined && next[q.quesId] === undefined) {
          next[q.quesId] = normalizeChoiceAnswer(
            q.savedAnswer,
            q.options?.length ? q.options : parseChoiceOptionsFromRawHtml(q.rawHtml)
          )
        }
      }
      return next
    })
  }, [detail])

  const handleRun = useCallback(async (q: Question) => {
    if (!detail || q.type !== 17) return
    setRunningId(q.quesId)
    setRunResults((prev) => { const next = { ...prev }; delete next[q.quesId]; return next })
    try {
      const res = await fetch("/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: getCode(q.quesId), language: getLang(q.quesId),
          quesId: q.quesId, workLibraryId: detail.hiddenFields.workLibraryId, classId,
        }),
      })
      const data = await res.json()
      setRunResults((prev) => ({ ...prev, [q.quesId]: data }))
      if (data.status === 1) toast.success(`全部通过 (${data.right}/${data.right + data.wrong})`)
      else if (data.status !== undefined) toast.warning(`通过 ${data.right}/${data.right + data.wrong}`)
    } catch {
      toast.error("运行请求失败")
    } finally {
      setRunningId(null)
    }
  }, [classId, detail, getCode, getLang])

  const handleSubmit = useCallback(async (isDraft: boolean = false) => {
    if (!detail) return
    setSubmitting(true)
    setSubmitResult(null)
    const answers = questions.map((q) => {
      if (q.type === 17) {
        return { quesId: q.quesId, answerType: 17, answer: buildProgrammingAnswer(getCode(q.quesId), parseInt(getLang(q.quesId), 10)) }
      }
      return {
        quesId: q.quesId, answerType: q.type,
        answer: normalizeChoiceAnswer(getChoice(q.quesId), allOptions[q.quesId] || []),
      }
    })
    try {
      const res = await fetch("/api/works/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId, classId, cpi, workId, workAnswerId,
          enc_work: detail.hiddenFields.enc_work,
          totalQuestionNum: detail.hiddenFields.totalQuestionNum,
          standardEnc: detail.hiddenFields.standardEnc,
          randomOptions: detail.hiddenFields.randomOptions,
          answers, isDraft,
        }),
      })
      const data = await res.json()
      setSubmitResult(data)
      if (data.status) toast.success(isDraft ? "草稿已保存" : "提交成功")
      else toast.error(data.msg || "提交失败")
    } catch {
      setSubmitResult({ status: false, msg: "网络错误" })
      toast.error("网络错误")
    } finally {
      setSubmitting(false)
    }
  }, [allOptions, classId, courseId, cpi, detail, getChoice, getCode, getLang, questions, workAnswerId, workId])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === "Enter") { e.preventDefault(); handleSubmit(false) }
      else if (e.ctrlKey && e.key === "s") { e.preventDefault(); handleSubmit(true) }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [handleSubmit])

  // Intersection observer for scroll-based active tracking (choice mode)
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveQId(entry.target.getAttribute("data-qid"))
            break
          }
        }
      },
      { rootMargin: "-20% 0px -60% 0px", threshold: 0.1 }
    )
    for (const ref of Object.values(questionRefs.current)) {
      if (ref) observer.observe(ref)
    }
    return () => observer.disconnect()
  }, [questions])

  const scrollToQuestion = useCallback((qId: string) => {
    questionRefs.current[qId]?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [])

  // ─── Loading / Error / Empty ────────────────────────────────────

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-workspace">
        <div className="flex flex-col items-center gap-3">
          <div className="h-5 w-5 rounded-full border-2 border-foreground/20 border-t-foreground animate-spin" />
          <p className="text-sm text-muted-foreground">加载中...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-screen items-center justify-center bg-workspace">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    )
  }

  if (!detail || questions.length === 0) {
    return (
      <div className="flex h-screen items-center justify-center bg-workspace text-muted-foreground">
        <p className="text-sm">未找到题目</p>
      </div>
    )
  }

  const answeredCount = questions.filter(isAnswered).length

  // Decide layout: if there are programming questions, use programming layout
  // Otherwise use scrollable choice/exam layout
  const activeProgQ = programmingQuestions[activeProgramIdx] || programmingQuestions[0]

  return (
    <div className="flex h-screen flex-col bg-workspace">
      {/* ─── Top Nav Bar ─── */}
      <div className="flex items-center justify-between px-6 h-16 shrink-0 border-b bg-card">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href={`/course/${courseId}?${new URLSearchParams({ clazzId: classId, cpi, name: courseName }).toString()}`}
            className="text-base text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            &larr; 返回
          </a>
          <span className="text-muted-foreground/30">|</span>
          <span className="text-base font-medium truncate">{workTitle}</span>
          <span className="text-sm text-muted-foreground shrink-0 tabular-nums">
            ({answeredCount}/{questions.length})
          </span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline" size="default"
            className="text-sm h-10 px-5"
            onClick={() => handleSubmit(true)}
            disabled={submitting}
          >
            保存草稿
          </Button>
          <Button
            size="default"
            className="text-sm h-10 px-6"
            onClick={() => handleSubmit(false)}
            disabled={submitting}
          >
            {submitting ? "提交中..." : "提交作业"}
          </Button>
        </div>
      </div>

      {/* Submit result banner */}
      {submitResult && (
        <div className={`flex items-center px-5 py-2 text-sm font-medium ${
          submitResult.status ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400"
        }`}>
          {submitResult.status ? "提交成功" : submitResult.msg || "提交失败"}
        </div>
      )}

      {/* ─── Main Workspace ─── */}
      {hasProgramming ? (
        <div className="flex-1 p-1.5 overflow-hidden">
          {/* If multiple programming questions, show tabs */}
          {programmingQuestions.length > 1 && (
            <div className="flex items-center gap-1 pb-2 overflow-x-auto">
              {programmingQuestions.map((q, i) => {
                const globalIdx = questions.indexOf(q)
                const answered = isAnswered(q)
                const active = i === activeProgramIdx
                return (
                  <button
                    key={q.quesId}
                    onClick={() => setActiveProgramIdx(i)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all shrink-0 ${
                      active
                        ? "bg-card text-foreground shadow-sm border"
                        : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${answered ? "bg-emerald-500" : "bg-border"}`} />
                    第 {globalIdx + 1} 题
                  </button>
                )
              })}
            </div>
          )}

          <div className={`${programmingQuestions.length > 1 ? "h-[calc(100%-2.5rem)]" : "h-full"}`}>
            <ProgrammingLayout
              question={activeProgQ}
              globalIdx={questions.indexOf(activeProgQ)}
              getCode={getCode}
              setCode={setCode}
              getLang={getLang}
              setLang={setLang}
              handleRun={handleRun}
              runningId={runningId}
              runResults={runResults}
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 p-1.5 overflow-hidden">
          <ChoiceScrollLayout
            questions={questions}
            allOptions={allOptions}
            getChoice={getChoice}
            toggleChoice={toggleChoice}
            isAnswered={isAnswered}
            activeQId={activeQId}
            questionRefs={questionRefs}
            scrollToQuestion={scrollToQuestion}
          />
        </div>
      )}
    </div>
  )
}

// ─── Custom Vertical Splitter ────────────────────────────────────────

function VerticalSplit({
  topDefault = 62,
  topMin = 20,
  topMax = 85,
  gap = 0,
  topContent,
  bottomContent,
}: {
  topDefault?: number
  topMin?: number
  topMax?: number
  gap?: number
  topContent: React.ReactNode
  bottomContent: React.ReactNode
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [topPct, setTopPct] = useState(topDefault)
  const dragging = useRef(false)

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragging.current = true
    const startY = e.clientY
    const startPct = topPct

    const onMouseMove = (ev: MouseEvent) => {
      if (!containerRef.current || !dragging.current) return
      const rect = containerRef.current.getBoundingClientRect()
      const dy = ev.clientY - startY
      const newPct = Math.min(topMax, Math.max(topMin, startPct + (dy / rect.height) * 100))
      setTopPct(newPct)
    }

    const onMouseUp = () => {
      dragging.current = false
      document.removeEventListener("mousemove", onMouseMove)
      document.removeEventListener("mouseup", onMouseUp)
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
    }

    document.body.style.cursor = "row-resize"
    document.body.style.userSelect = "none"
    document.addEventListener("mousemove", onMouseMove)
    document.addEventListener("mouseup", onMouseUp)
  }, [topPct, topMin, topMax])

  return (
    <div ref={containerRef} className="flex flex-col h-full w-full" style={{ gap }}>
      <div className="overflow-hidden" style={{ height: `${topPct}%`, minHeight: 0 }}>
        {topContent}
      </div>
      {/* Drag handle */}
      <div
        className="shrink-0 flex items-center justify-center cursor-row-resize group z-10 select-none"
        style={{ height: 6, marginTop: -3, marginBottom: -3 }}
        onMouseDown={onMouseDown}
      >
        <div className="w-10 h-1 rounded-full bg-border group-hover:bg-foreground/30 transition-colors" />
      </div>
      <div className="overflow-hidden flex-1" style={{ minHeight: 0 }}>
        {bottomContent}
      </div>
    </div>
  )
}

// ─── Programming Layout (LeetCode 3-panel) ──────────────────────────

function ProgrammingLayout({
  question, globalIdx, getCode, setCode, getLang, setLang,
  handleRun, runningId, runResults,
}: {
  question: Question
  globalIdx: number
  getCode: (qId: string) => string
  setCode: (qId: string, code: string) => void
  getLang: (qId: string) => string
  setLang: (qId: string, lang: string) => void
  handleRun: (q: Question) => void
  runningId: string | null
  runResults: Record<string, RunResultData>
}) {
  const [debugTab, setDebugTab] = useState<"cases" | "results">("cases")
  const hasResult = !!runResults[question.quesId]
  const isRunning = runningId === question.quesId

  // Auto-switch to results tab when run completes
  useEffect(() => {
    if (hasResult) setDebugTab("results")
  }, [hasResult])

  return (
    <ResizablePanelGroup direction="horizontal" className="h-full gap-1">
      {/* ── Left: Problem Description ── */}
      <ResizablePanel defaultSize={42} minSize={25}>
        <PanelCard>
          {/* LeetCode-style tab header */}
          <div className="flex items-center gap-1 px-4 pt-3 pb-0 shrink-0">
            <span className="text-sm font-medium px-3 py-1.5 rounded-t-lg bg-muted/60 text-foreground border-b-2 border-foreground">
              题目描述
            </span>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <h2 className="text-lg font-bold mb-4">
              {globalIdx + 1}. {(question.typeName || "编程题")}
            </h2>
            <div
              className="prose prose-sm dark:prose-invert max-w-none [&_img]:max-w-full [&_img]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:rounded-lg leading-relaxed text-[15px]"
              dangerouslySetInnerHTML={{ __html: question.title }}
            />
          </div>
        </PanelCard>
      </ResizablePanel>

      <ResizableHandle className="w-0 bg-transparent hover:bg-transparent" />

      {/* ── Right: Editor (top) + Debug (bottom), custom vertical split ── */}
      <ResizablePanel defaultSize={58} minSize={30}>
        <VerticalSplit
          topDefault={62}
          topMin={25}
          topMax={85}
          gap={4}
          topContent={
            <PanelCard>
              {/* Editor header: language + actions */}
              <div className="flex items-center justify-between px-4 py-2 border-b bg-card shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-muted-foreground">{"</>"}</span>
                  <span className="text-sm font-medium">代码</span>
                  <select
                    className="ml-2 h-7 text-xs bg-muted/50 border rounded-md px-2 cursor-pointer focus:outline-none"
                    value={getLang(question.quesId)}
                    onChange={(e) => setLang(question.quesId, e.target.value)}
                  >
                    {(question.languageOptions || [
                      { code: "22", name: "Python 3.12" },
                      { code: "16", name: "Python 3.6" },
                      { code: "1", name: "C/C++" },
                      { code: "3", name: "Java" },
                      { code: "19", name: "JavaScript" },
                    ]).map((opt) => (
                      <option key={opt.code} value={opt.code}>{opt.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost" size="sm"
                    className="text-xs text-muted-foreground hover:text-foreground h-7 px-2"
                    onClick={() => setCode(question.quesId, "")}
                  >
                    清空
                  </Button>
                </div>
              </div>
              <div className="flex-1 min-h-0">
                <CodeEditor
                  language={LANG_EDITOR_MAP[getLang(question.quesId)] || "python"}
                  theme="vs-dark"
                  value={getCode(question.quesId)}
                  onChange={(val) => setCode(question.quesId, val || "")}
                />
              </div>
              {/* Run bar at bottom of editor */}
              <div className="flex items-center justify-end gap-2 px-4 py-2 border-t bg-card shrink-0">
                <Button
                  variant="outline" size="sm"
                  className="h-8 text-sm px-4"
                  onClick={() => handleRun(question)}
                  disabled={isRunning}
                >
                  {isRunning ? (
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
                      运行中
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2l10 6-10 6V2z"/></svg>
                      运行
                    </span>
                  )}
                </Button>
              </div>
            </PanelCard>
          }
          bottomContent={
            <PanelCard>
              {/* LeetCode-style tabs: 测试用例 / 运行结果 */}
              <div className="flex items-center gap-0 px-4 pt-2 pb-0 border-b shrink-0">
                <button
                  onClick={() => setDebugTab("cases")}
                  className={`text-sm font-medium px-3 py-2 transition-colors relative ${
                    debugTab === "cases"
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  测试用例
                  {debugTab === "cases" && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground rounded-full" />
                  )}
                </button>
                <button
                  onClick={() => setDebugTab("results")}
                  className={`text-sm font-medium px-3 py-2 transition-colors relative ${
                    debugTab === "results"
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  运行结果
                  {hasResult && (
                    <span className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full ${
                      runResults[question.quesId]?.status === 1 ? "bg-emerald-500" : "bg-amber-500"
                    }`} />
                  )}
                  {debugTab === "results" && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground rounded-full" />
                  )}
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {debugTab === "cases" ? (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">点击「运行」提交代码进行测试</p>
                    <div className="rounded-lg bg-muted/40 border p-3">
                      <p className="text-xs text-muted-foreground mb-1 font-medium">说明</p>
                      <p className="text-sm text-foreground">代码将使用平台内置的测试用例进行评测</p>
                    </div>
                  </div>
                ) : (
                  <div>
                    {isRunning ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                        <div className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                        正在评测...
                      </div>
                    ) : hasResult ? (
                      <RunResultView data={runResults[question.quesId]} />
                    ) : (
                      <p className="text-sm text-muted-foreground">运行代码后查看结果</p>
                    )}
                  </div>
                )}
              </div>
            </PanelCard>
          }
        />
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}

// ─── Choice Scroll Layout (exam paper style) ────────────────────────

function ChoiceScrollLayout({
  questions, allOptions, getChoice, toggleChoice, isAnswered,
  activeQId, questionRefs, scrollToQuestion,
}: {
  questions: Question[]
  allOptions: Record<string, NonNullable<Question["options"]>>
  getChoice: (qId: string) => string
  toggleChoice: (q: Question, sv: string) => void
  isAnswered: (q: Question) => boolean
  activeQId: string | null
  questionRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>
  scrollToQuestion: (qId: string) => void
}) {
  const answeredCount = questions.filter(isAnswered).length

  return (
    <ResizablePanelGroup direction="horizontal" className="h-full gap-1">
      {/* Left: Scrollable question list */}
      <ResizablePanel defaultSize={78} minSize={55}>
        <PanelCard>
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-3xl mx-auto px-8 py-8 pb-32">
              {questions.map((q, idx) => {
                const isChoice = q.type === 0 || q.type === 1 || q.type === 2
                const opts = allOptions[q.quesId] || []
                const typeLabel = TYPE_LABELS[q.type] || q.typeName

                return (
                  <div
                    key={q.quesId}
                    ref={(el) => { questionRefs.current[q.quesId] = el }}
                    data-qid={q.quesId}
                    className="mb-12 scroll-mt-8"
                  >
                    {/* Question Header */}
                    <div className="flex items-start gap-3 mb-5">
                      <span className="text-base font-semibold text-foreground shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}.
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs text-muted-foreground font-medium mr-2 uppercase tracking-wide">
                          {typeLabel}
                          {q.type === 1 && " (多选)"}
                        </span>
                        <div
                          className="inline prose prose-sm dark:prose-invert max-w-none [&_img]:max-w-full [&_img]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:rounded-lg [&_p]:inline [&_p]:leading-relaxed leading-relaxed text-[15px]"
                          dangerouslySetInnerHTML={{ __html: q.title }}
                        />
                      </div>
                    </div>

                    {/* Options */}
                    {isChoice && (
                      <div className="ml-8 space-y-2">
                        {opts.map((opt) => {
                          const selected = getChoice(q.quesId).includes(opt.submitValue)
                          return (
                            <button
                              key={`${q.quesId}-${opt.submitValue}`}
                              type="button"
                              onClick={() => toggleChoice(q, opt.submitValue)}
                              className={`group flex items-start gap-3.5 w-full text-left rounded-xl px-4 py-3.5 transition-all border ${
                                selected
                                  ? "border-foreground/20 bg-foreground/[0.03]"
                                  : "border-transparent hover:bg-muted/50"
                              }`}
                            >
                              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium mt-0.5 transition-all ${
                                selected
                                  ? "bg-foreground text-background"
                                  : "border border-border text-muted-foreground group-hover:border-foreground/30"
                              }`}>
                                {selected ? (
                                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                                    <path d="M3 8L6.5 11.5L13 4.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                                  </svg>
                                ) : opt.displayKey}
                              </span>
                              <span
                                className="text-[15px] leading-relaxed pt-0.5 [&_p]:inline [&_p]:m-0"
                                dangerouslySetInnerHTML={{ __html: opt.valueHtml || opt.submitValue }}
                              />
                            </button>
                          )
                        })}
                        {opts.length === 0 && (
                          <p className="text-sm text-muted-foreground py-4">选项数据未能解析</p>
                        )}
                      </div>
                    )}

                    {/* Unsupported */}
                    {!isChoice && q.type !== 17 && (
                      <div className="ml-8 py-4 text-sm text-muted-foreground">
                        暂不支持此题型（{q.typeName || `type=${q.type}`}）
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </PanelCard>
      </ResizablePanel>

      <ResizableHandle className="w-0 bg-transparent hover:bg-transparent" />

      {/* Right: Answer card */}
      <ResizablePanel defaultSize={22} minSize={15}>
        <PanelCard>
          <PanelHeader>
            <span className="text-base font-medium">答题卡</span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {answeredCount}/{questions.length}
            </span>
          </PanelHeader>
          <div className="flex-1 overflow-y-auto p-5">
            <div className="h-1.5 rounded-full bg-muted overflow-hidden mb-6">
              <div
                className="h-full rounded-full bg-foreground transition-all duration-500"
                style={{ width: `${questions.length > 0 ? (answeredCount / questions.length) * 100 : 0}%` }}
              />
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, i) => {
                const answered = isAnswered(q)
                const isActive = activeQId === q.quesId
                return (
                  <button
                    key={q.quesId}
                    type="button"
                    onClick={() => scrollToQuestion(q.quesId)}
                    className={`flex h-10 w-10 items-center justify-center rounded-lg text-sm font-medium transition-all ${
                      isActive
                        ? "bg-foreground text-background shadow-sm"
                        : answered
                          ? "bg-foreground/10 text-foreground hover:bg-foreground/15"
                          : "text-muted-foreground hover:bg-muted border border-border/50"
                    }`}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>

            <div className="mt-8 pt-5 border-t space-y-3">
              <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="h-3.5 w-3.5 rounded bg-foreground/10" />
                已作答
              </div>
              <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="h-3.5 w-3.5 rounded border border-border/50" />
                未作答
              </div>
              <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                <span className="h-3.5 w-3.5 rounded bg-foreground" />
                当前
              </div>
            </div>

            <div className="mt-8 pt-5 border-t space-y-2.5 text-xs text-muted-foreground">
              <p><kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono">Ctrl+S</kbd> 保存</p>
              <p><kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono">Ctrl+Shift+Enter</kbd> 提交</p>
            </div>
          </div>
        </PanelCard>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}

// ─── Run Result ──────────────────────────────────────────────────────

function RunResultView({ data }: { data: RunResultData }) {
  const st = STATUS_MAP[data.status] || { label: `Status ${data.status}`, color: "text-muted-foreground" }
  const total = data.errorDetails?.[0]?.total || data.right + data.wrong

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className={`text-sm font-semibold ${st.color}`}>{st.label}</span>
        <span className="text-sm text-muted-foreground font-mono tabular-nums">{data.right}/{total} passed</span>
      </div>
      {data.errorDetails?.length > 0 && (
        <div className="space-y-1.5">
          {data.errorDetails.map((d, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 text-sm rounded-lg px-3 py-2.5 ${
                d.isPassed
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400"
                  : "bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400"
              }`}
            >
              <span className={`h-2 w-2 rounded-full shrink-0 ${d.isPassed ? "bg-emerald-500" : "bg-red-500"}`} />
              <span className="flex-1 font-medium">测试点 {d.index}/{d.total}: {d.message}</span>
              {data.results?.[i] && (
                <span className="text-xs text-muted-foreground font-mono shrink-0 tabular-nums">
                  {data.results[i].utime}ms
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
