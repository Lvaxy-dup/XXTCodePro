"use client"

import { useState, useCallback, useEffect, useMemo, useRef } from "react"
import { toast } from "sonner"
import { motion } from "framer-motion"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Play, Send, RotateCcw, CheckCircle2, XCircle,
  Loader2, AlertTriangle, Clock, Check, Hash, Cpu,
  ListChecks, ToggleLeft, Circle, Save
} from "lucide-react"
import { CodeEditor } from "@/components/code-editor"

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
  detail: WorkDetail | null
  loading: boolean
  error: string
}

const EMPTY_QUESTIONS: Question[] = []

const STATUS_MAP: Record<number, { label: string; color: string }> = {
  0: { label: "Partial", color: "text-amber-500" },
  1: { label: "Accepted", color: "text-emerald-500" },
  2: { label: "Wrong Answer", color: "text-red-500" },
  3: { label: "Runtime Error", color: "text-red-500" },
  4: { label: "Time Limit Exceeded", color: "text-orange-500" },
  6: { label: "Compile Error", color: "text-red-500" },
  8: { label: "Server Timeout", color: "text-muted-foreground" },
}

const LANG_EDITOR_MAP: Record<string, string> = {
  "2": "csharp", "1": "cpp", "17": "cpp", "3": "java", "4": "vb",
  "5": "python", "6": "go", "7": "ruby", "16": "python", "22": "python",
  "9": "plaintext", "10": "clojure", "11": "shell", "13": "mysql",
  "19": "javascript", "20": "r",
}

const TYPE_CONFIG: Record<number, { label: string; icon: typeof Hash; color: string; bgColor: string }> = {
  0: { label: "单选题", icon: Circle, color: "text-blue-600", bgColor: "bg-blue-50 dark:bg-blue-950/30" },
  1: { label: "多选题", icon: ListChecks, color: "text-violet-600", bgColor: "bg-violet-50 dark:bg-violet-950/30" },
  2: { label: "判断题", icon: ToggleLeft, color: "text-amber-600", bgColor: "bg-amber-50 dark:bg-amber-950/30" },
  17: { label: "程序题", icon: Cpu, color: "text-emerald-600", bgColor: "bg-emerald-50 dark:bg-emerald-950/30" },
}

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

      // Fallback: plain text "A. text" format (preview page)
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

  // Extra: try .mark_letter li, .qtDetail li for preview pages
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

  // Ultimate fallback: find onclick=addChoice containers or div.answerBg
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

  // Last resort: find span[data] with single-letter data values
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

  if (options.length === 0) {
    console.warn("[parseChoiceOptions] Failed to parse options from rawHtml, length:", rawHtml.length)
  }

  return options
}

export function WorkspaceView({
  workId, workTitle, courseId, classId, workAnswerId, cpi,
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
    if (q?.languageOptions?.length) return q.languageOptions[0].code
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
      if (data.status) toast.success(isDraft ? "草稿已保存" : "提交成功！")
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

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.25rem)] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
          <p className="text-sm text-muted-foreground font-medium">正在加载题目...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-[calc(100vh-3.25rem)] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-destructive">
          <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <p className="text-sm font-medium">{error}</p>
        </div>
      </div>
    )
  }

  if (!detail || questions.length === 0) {
    return (
      <div className="flex h-[calc(100vh-3.25rem)] items-center justify-center text-muted-foreground">
        <p className="text-sm">未找到题目</p>
      </div>
    )
  }

  const answeredCount = questions.filter(isAnswered).length

  return (
    <div className="flex h-[calc(100vh-3.25rem)] flex-col">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between border-b bg-background px-6 py-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm font-semibold truncate text-primary">{workTitle}</h1>
          <Badge variant="outline" className="shrink-0 text-xs">
            {answeredCount}/{questions.length} 已答
          </Badge>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline" size="sm"
            className="gap-1.5 text-xs font-medium"
            onClick={() => handleSubmit(true)}
            disabled={submitting}
          >
            <Save className="h-3.5 w-3.5" />
            暂时保存
          </Button>
          <Button
            size="sm"
            className="gap-1.5 text-xs font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
            onClick={() => handleSubmit(false)}
            disabled={submitting}
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            提交
          </Button>
        </div>
      </div>

      {/* Submit result banner */}
      {submitResult && (
        <div className={`flex items-center gap-2 px-6 py-2 text-sm font-medium border-b ${
          submitResult.status ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400" : "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400"
        }`}>
          {submitResult.status ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {submitResult.status ? "提交成功" : submitResult.msg || "提交失败"}
        </div>
      )}

      {/* Main Content: Questions + Sidebar */}
      <div className="flex flex-1 overflow-hidden">
        {/* Questions List */}
        <ScrollArea className="flex-1">
          <div className="max-w-4xl mx-auto px-6 py-6 pb-32">
            {questions.map((q, idx) => {
              const isChoice = q.type === 0 || q.type === 1 || q.type === 2
              const isProgramming = q.type === 17
              const opts = allOptions[q.quesId] || []
              const tc = TYPE_CONFIG[q.type] || { label: q.typeName, icon: Hash, color: "text-muted-foreground", bgColor: "bg-muted" }

              return (
                <div
                  key={q.quesId}
                  ref={(el) => { questionRefs.current[q.quesId] = el }}
                  data-qid={q.quesId}
                  className="mb-8 scroll-mt-16"
                >
                  {/* Question Header */}
                  <div className="flex items-start gap-3 mb-3">
                    <span className="text-base font-bold text-foreground leading-relaxed shrink-0">
                      {idx + 1}.
                    </span>
                    <div className="flex-1 min-w-0">
                      <span className={`inline-flex text-xs font-medium px-1.5 py-0.5 rounded ${tc.color} ${tc.bgColor} mr-2`}>
                        {q.typeName || tc.label}
                        {q.type === 1 && "（多选）"}
                      </span>
                      <div
                        className="inline prose prose-sm dark:prose-invert max-w-none [&_img]:max-w-full [&_img]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:rounded-lg [&_p]:inline [&_p]:leading-relaxed leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: q.title }}
                      />
                    </div>
                  </div>

                  {/* Choice Options */}
                  {isChoice && (
                    <div className="ml-7 space-y-1.5">
                      {opts.map((opt) => {
                        const selected = getChoice(q.quesId).includes(opt.submitValue)
                        return (
                          <button
                            key={`${q.quesId}-${opt.submitValue}`}
                            type="button"
                            onClick={() => toggleChoice(q, opt.submitValue)}
                            className={`group flex items-start gap-3 w-full text-left rounded-lg px-3.5 py-2.5 transition-all duration-150 border ${
                              selected
                                ? "border-primary bg-primary/5 shadow-sm"
                                : "border-transparent hover:bg-muted/50"
                            }`}
                          >
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold mt-0.5 transition-all duration-150 ${
                              selected
                                ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
                                : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
                            }`}>
                              {selected ? <Check className="h-3 w-3" strokeWidth={3} /> : opt.displayKey}
                            </span>
                            <span
                              className="text-sm leading-relaxed pt-0.5 [&_p]:inline [&_p]:m-0"
                              dangerouslySetInnerHTML={{ __html: opt.valueHtml || opt.submitValue }}
                            />
                          </button>
                        )
                      })}
                      {opts.length === 0 && (
                        <p className="text-xs text-muted-foreground py-2 ml-1">选项数据未能解析</p>
                      )}
                    </div>
                  )}

                  {/* Programming Question */}
                  {isProgramming && (
                    <div className="ml-7 mt-3">
                      <div className="rounded-xl border overflow-hidden bg-card">
                        <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-b">
                          <div className="flex items-center gap-2">
                            <select
                              className="h-7 text-xs bg-background border rounded-lg px-2.5 cursor-pointer hover:border-primary/30 transition-colors"
                              value={getLang(q.quesId)}
                              onChange={(e) => setLang(q.quesId, e.target.value)}
                            >
                              {(q.languageOptions || [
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
                              variant="ghost" size="icon-xs"
                              className="text-muted-foreground hover:text-foreground"
                              onClick={() => setCode(q.quesId, "")}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="secondary" size="sm"
                              className="h-7 gap-1.5 text-xs font-medium"
                              onClick={() => handleRun(q)}
                              disabled={runningId === q.quesId}
                            >
                              {runningId === q.quesId ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                              运行测试
                            </Button>
                          </div>
                        </div>
                        <div className="h-[350px]">
                          <CodeEditor
                            language={LANG_EDITOR_MAP[getLang(q.quesId)] || "python"}
                            theme="vs-dark"
                            value={getCode(q.quesId)}
                            onChange={(val) => setCode(q.quesId, val || "")}
                          />
                        </div>
                        {/* Run Result */}
                        {(runningId === q.quesId || runResults[q.quesId]) && (
                          <div className="border-t p-4 bg-muted/20">
                            {runningId === q.quesId ? (
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                                正在运行...
                              </div>
                            ) : runResults[q.quesId] ? (
                              <RunResultView data={runResults[q.quesId]} />
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Other types */}
                  {!isChoice && !isProgramming && (
                    <div className="ml-7 py-4 text-sm text-muted-foreground">
                      暂不支持此题型（{q.typeName || `type=${q.type}`}）
                    </div>
                  )}

                  {/* Separator */}
                  {idx < questions.length - 1 && (
                    <div className="mt-6 border-b" />
                  )}
                </div>
              )
            })}
          </div>
        </ScrollArea>

        {/* Right Sidebar */}
        <div className="w-56 shrink-0 border-l bg-muted/20 overflow-y-auto">
          <div className="sticky top-0 p-4">
            <div className="mb-4">
              <h3 className="text-xs font-semibold text-muted-foreground mb-1">
                {questions[0]?.typeName ? `一. ${questions[0].typeName}` : "答题卡"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {answeredCount}/{questions.length} 已完成
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${questions.length > 0 ? (answeredCount / questions.length) * 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {questions.map((q, idx) => {
                const answered = isAnswered(q)
                const isActive = activeQId === q.quesId
                return (
                  <button
                    key={q.quesId}
                    type="button"
                    onClick={() => scrollToQuestion(q.quesId)}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold transition-all duration-150 ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-md shadow-primary/30 scale-110"
                        : answered
                          ? "bg-primary/15 text-primary hover:bg-primary/25"
                          : "bg-background border text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>

            <div className="mt-5 space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-primary/15 border border-primary/30" />
                已作答
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-background border" />
                未作答
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-primary shadow-sm" />
                当前题目
              </div>
            </div>

            <div className="mt-6 pt-4 border-t space-y-2">
              <p className="text-[10px] text-muted-foreground">
                <kbd className="rounded border bg-muted px-1 py-0.5 font-mono">Ctrl+S</kbd> 暂时保存
              </p>
              <p className="text-[10px] text-muted-foreground">
                <kbd className="rounded border bg-muted px-1 py-0.5 font-mono">Ctrl+Shift+Enter</kbd> 提交
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function RunResultView({ data }: { data: RunResultData }) {
  const st = STATUS_MAP[data.status] || { label: `Status ${data.status}`, color: "text-muted-foreground" }
  const total = data.errorDetails?.[0]?.total || data.right + data.wrong

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className={`flex items-center gap-2 font-bold text-sm ${st.color}`}>
          {data.status === 1 ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {st.label}
        </div>
        <span className="text-xs text-muted-foreground font-mono">{data.right}/{total} passed</span>
      </div>
      {data.errorDetails?.length > 0 && (
        <div className="space-y-1">
          {data.errorDetails.map((d, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 text-xs rounded-md px-2.5 py-1.5 ${
                d.isPassed
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400"
                  : "bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400"
              }`}
            >
              {d.isPassed ? <CheckCircle2 className="h-3 w-3 shrink-0" /> : <XCircle className="h-3 w-3 shrink-0" />}
              <span className="flex-1 font-medium">测试点 {d.index}/{d.total}: {d.message}</span>
              {data.results?.[i] && (
                <span className="text-[10px] text-muted-foreground font-mono shrink-0">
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
