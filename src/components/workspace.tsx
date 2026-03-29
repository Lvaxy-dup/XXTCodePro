"use client"

import { useState, useCallback, useEffect } from "react"
import { toast } from "sonner"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Play, Send, RotateCcw, CheckCircle2, XCircle,
  Loader2, ChevronLeft, ChevronRight, AlertTriangle, Clock
} from "lucide-react"
import { CodeEditor } from "@/components/code-editor"

// ─── Types ───────────────────────────────────────────────────────────

interface Question {
  quesId: string
  type: number
  title: string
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

const STATUS_MAP: Record<number, { label: string; color: string }> = {
  0: { label: "Partial", color: "text-yellow-500" },
  1: { label: "Accepted", color: "text-green-500" },
  2: { label: "Wrong Answer", color: "text-red-500" },
  3: { label: "Runtime Error", color: "text-red-500" },
  4: { label: "Time Limit Exceeded", color: "text-orange-500" },
  6: { label: "Compile Error", color: "text-red-500" },
  8: { label: "Server Timeout", color: "text-gray-500" },
}

const LANG_EDITOR_MAP: Record<string, string> = {
  "1": "cpp",
  "3": "java",
  "5": "python",
  "16": "python",
  "22": "python",
  "9": "plaintext",
  "13": "mysql",
  "19": "javascript",
}

// ─── Component ───────────────────────────────────────────────────────

export function WorkspaceView({
  workId, workTitle, courseId, classId, workAnswerId, cpi,
  detail, loading, error,
}: WorkspaceViewProps) {
  const [currentQIdx, setCurrentQIdx] = useState(0)
  const [codeMap, setCodeMap] = useState<Record<string, string>>({})
  const [langMap, setLangMap] = useState<Record<string, string>>({})
  const [runResult, setRunResult] = useState<RunResultData | null>(null)
  const [running, setRunning] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState<{ status: boolean; msg?: string } | null>(null)
  const [activeTab, setActiveTab] = useState("result")

  const questions = detail?.questions || []
  const currentQ = questions[currentQIdx]

  const getCode = (qId: string) => codeMap[qId] || ""
  const setCode = (qId: string, code: string) => setCodeMap((prev) => ({ ...prev, [qId]: code }))

  const getLang = (qId: string) => {
    if (langMap[qId]) return langMap[qId]
    const q = questions.find((q) => q.quesId === qId)
    if (q?.languageOptions?.length) return q.languageOptions[0].code
    return "22"
  }
  const setLang = (qId: string, lang: string) => setLangMap((prev) => ({ ...prev, [qId]: lang }))

  // ─── Run code ────────────────────────────────────────────────────
  const handleRun = useCallback(async () => {
    if (!currentQ || !detail) return
    setRunning(true)
    setRunResult(null)
    setActiveTab("result")

    try {
      const res = await fetch("/api/code/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: getCode(currentQ.quesId),
          language: getLang(currentQ.quesId),
          quesId: currentQ.quesId,
          workLibraryId: detail.hiddenFields.workLibraryId,
          classId,
        }),
      })
      const data = await res.json()
      setRunResult(data)
      if (data.status === 1) {
        toast.success(`全部通过 (${data.right}/${data.right + data.wrong})`)
      } else if (data.status !== undefined) {
        toast.warning(`通过 ${data.right}/${data.right + data.wrong}`)
      }
    } catch {
      setRunResult(null)
      toast.error("运行请求失败")
    } finally {
      setRunning(false)
    }
  }, [currentQ, detail, classId, codeMap, langMap])

  // ─── Submit ──────────────────────────────────────────────────────
  const handleSubmit = useCallback(async (saveStatus: number = 1) => {
    if (!detail) return
    setSubmitting(true)
    setSubmitResult(null)

    // Build programming answer
    const answers = questions.map((q) => {
      const code = getCode(q.quesId)
      const lang = parseInt(getLang(q.quesId), 10)
      const htmlEscaped = code
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")

      const answerJson = JSON.stringify([{
        language: lang,
        answer: `<pre class="line-numbers hover newProcedure"><code class="language-plain" lang="Plain Text">${htmlEscaped}</code></pre>`,
        answerTxt: code,
      }])

      return {
        quesId: q.quesId,
        answerType: q.type || 17,
        answer: answerJson,
      }
    })

    try {
      const res = await fetch("/api/works/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          classId,
          cpi,
          workId,
          workAnswerId,
          enc_work: detail.hiddenFields.enc_work,
          totalQuestionNum: detail.hiddenFields.totalQuestionNum,
          standardEnc: detail.hiddenFields.standardEnc,
          answers,
          saveStatus,
        }),
      })
      const data = await res.json()
      setSubmitResult(data)
      if (data.status) {
        toast.success(saveStatus === 1 ? "提交成功！" : "草稿已保存")
      } else {
        toast.error(data.msg || "提交失败")
      }
      setActiveTab("submit")
    } catch {
      setSubmitResult({ status: false, msg: "网络错误" })
      toast.error("网络错误")
    } finally {
      setSubmitting(false)
    }
  }, [detail, questions, courseId, classId, cpi, workId, workAnswerId, codeMap, langMap])

  // ─── Keyboard shortcuts ────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === "Enter") {
        e.preventDefault()
        handleSubmit(1)
      } else if (e.ctrlKey && e.key === "Enter") {
        e.preventDefault()
        handleRun()
      } else if (e.ctrlKey && e.key === "s") {
        e.preventDefault()
        handleSubmit(0)
        toast.info("已暂存草稿")
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [handleRun, handleSubmit])

  // ─── Loading / Error states ──────────────────────────────────────
  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin" />
          <p className="text-sm">正在加载题目...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-destructive">
          <AlertTriangle className="h-8 w-8" />
          <p className="text-sm">{error}</p>
        </div>
      </div>
    )
  }

  if (!detail || questions.length === 0) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-muted-foreground">
        <p>未找到题目</p>
      </div>
    )
  }

  const editorLang = LANG_EDITOR_MAP[getLang(currentQ.quesId)] || "python"

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <div className="flex flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal" className="flex-1">
          {/* 左侧：题目 + 结果 */}
          <ResizablePanel defaultSize={40} minSize={25}>
            <ResizablePanelGroup direction="vertical">
              {/* 题目描述 */}
              <ResizablePanel defaultSize={55} minSize={20}>
                <div className="flex h-full flex-col bg-background">
                  <div className="flex items-center justify-between border-b px-4 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-sm font-semibold truncate">
                        {workTitle}
                      </h2>
                      {questions.length > 1 && (
                        <Badge variant="outline" className="shrink-0 text-xs">
                          {currentQIdx + 1}/{questions.length}
                        </Badge>
                      )}
                    </div>
                    {questions.length > 1 && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost" size="icon" className="h-6 w-6"
                          disabled={currentQIdx === 0}
                          onClick={() => setCurrentQIdx((i) => i - 1)}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost" size="icon" className="h-6 w-6"
                          disabled={currentQIdx === questions.length - 1}
                          onClick={() => setCurrentQIdx((i) => i + 1)}
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <ScrollArea className="flex-1 p-4">
                    <div
                      className="prose prose-sm dark:prose-invert max-w-none [&_img]:max-w-full [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:rounded-md"
                      dangerouslySetInnerHTML={{ __html: currentQ.title }}
                    />
                  </ScrollArea>
                </div>
              </ResizablePanel>

              <ResizableHandle withHandle />

              {/* 运行结果 */}
              <ResizablePanel defaultSize={45} minSize={15}>
                <div className="flex h-full flex-col border-t bg-muted/30">
                  <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-full flex-col">
                    <div className="flex items-center justify-between border-b px-2 bg-background">
                      <TabsList className="h-9 bg-transparent">
                        <TabsTrigger value="result" className="text-xs data-[state=active]:bg-muted flex items-center gap-1">
                          运行结果
                          {runResult && (
                            <span className={`flex h-2 w-2 rounded-full ${runResult.status === 1 ? "bg-green-500" : "bg-red-500"}`} />
                          )}
                        </TabsTrigger>
                        <TabsTrigger value="submit" className="text-xs data-[state=active]:bg-muted">
                          提交状态
                        </TabsTrigger>
                      </TabsList>
                    </div>

                    <div className="flex-1 overflow-auto">
                      <TabsContent value="result" className="h-full m-0 p-4">
                        {running ? (
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-sm">正在运行...</span>
                          </div>
                        ) : runResult ? (
                          <RunResultView data={runResult} />
                        ) : (
                          <p className="text-sm text-muted-foreground">点击「运行测试」查看结果</p>
                        )}
                      </TabsContent>
                      <TabsContent value="submit" className="h-full m-0 p-4">
                        {submitting ? (
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-sm">正在提交...</span>
                          </div>
                        ) : submitResult ? (
                          <div className="space-y-2">
                            <div className={`flex items-center gap-2 font-semibold ${submitResult.status ? "text-green-500" : "text-red-500"}`}>
                              {submitResult.status ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                              <span>{submitResult.status ? "提交成功" : "提交失败"}</span>
                            </div>
                            {submitResult.msg && (
                              <p className="text-xs text-muted-foreground whitespace-pre-wrap">{submitResult.msg}</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-sm text-muted-foreground">点击「正式提交」或「暂存草稿」</p>
                        )}
                      </TabsContent>
                    </div>
                  </Tabs>
                </div>
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>

          <ResizableHandle className="w-1.5 bg-border/50 hover:bg-border transition-colors" />

          {/* 右侧：代码编辑器 */}
          <ResizablePanel defaultSize={60} minSize={30}>
            <div className="flex h-full flex-col border-l bg-background">
              {/* 顶部工具栏 */}
              <div className="flex items-center justify-between border-b px-2 py-1.5 bg-muted/10">
                <div className="flex items-center gap-2">
                  <select
                    className="h-7 text-xs bg-muted border-none rounded-md px-2 focus:ring-0 cursor-pointer hover:bg-muted/80 transition-colors"
                    value={getLang(currentQ.quesId)}
                    onChange={(e) => setLang(currentQ.quesId, e.target.value)}
                  >
                    {(currentQ.languageOptions || [
                      { code: "22", name: "Python 3.12" },
                      { code: "16", name: "Python 3.6" },
                      { code: "1", name: "C/C++" },
                      { code: "3", name: "Java" },
                      { code: "19", name: "JavaScript" },
                    ]).map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost" size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title="重置代码"
                    onClick={() => setCode(currentQ.quesId, "")}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {/* 编辑器 */}
              <div className="flex-1 overflow-hidden relative">
                <CodeEditor
                  language={editorLang}
                  theme="vs-dark"
                  value={getCode(currentQ.quesId)}
                  onChange={(val) => setCode(currentQ.quesId, val || "")}
                />
              </div>

              {/* 底部操作栏 */}
              <div className="flex items-center justify-between border-t px-4 py-2 bg-background">
                <div className="text-xs text-muted-foreground flex items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="flex h-2 w-2 rounded-full bg-green-500" />
                    第 {currentQIdx + 1} 题
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-2 opacity-60">
                    <kbd className="rounded bg-muted px-1 py-0.5 text-[10px]">Ctrl+Enter</kbd> 运行
                    <kbd className="rounded bg-muted px-1 py-0.5 text-[10px]">Ctrl+Shift+Enter</kbd> 提交
                    <kbd className="rounded bg-muted px-1 py-0.5 text-[10px]">Ctrl+S</kbd> 暂存
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline" size="sm"
                    className="h-8 gap-1.5 text-xs font-medium"
                    onClick={() => handleSubmit(0)}
                    disabled={submitting}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    暂存草稿
                  </Button>
                  <Button
                    variant="secondary" size="sm"
                    className="h-8 gap-1.5 text-xs font-medium"
                    onClick={handleRun}
                    disabled={running}
                  >
                    {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    运行测试
                  </Button>
                  <Button
                    size="sm"
                    className="h-8 gap-1.5 text-xs font-medium bg-green-600 hover:bg-green-700 text-white shadow-sm"
                    onClick={() => handleSubmit(1)}
                    disabled={submitting}
                  >
                    {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    正式提交
                  </Button>
                </div>
              </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  )
}

// ─── RunResult sub-component ─────────────────────────────────────────

function RunResultView({ data }: { data: RunResultData }) {
  const st = STATUS_MAP[data.status] || { label: `Status ${data.status}`, color: "text-gray-500" }

  return (
    <div className="space-y-4">
      {/* Status header */}
      <div className={`flex items-center gap-2 font-semibold text-lg ${st.color}`}>
        {data.status === 1 ? (
          <CheckCircle2 className="h-5 w-5" />
        ) : (
          <XCircle className="h-5 w-5" />
        )}
        <span>{st.label}</span>
      </div>

      {/* Summary */}
      <div className="text-xs text-muted-foreground">
        通过: {data.right} · 未通过: {data.wrong} · 总计: {(data.errorDetails?.[0]?.total) || (data.right + data.wrong)}
      </div>

      {/* Test case details */}
      {data.errorDetails && data.errorDetails.length > 0 && (
        <div className="space-y-2 pt-2 border-t">
          {data.errorDetails.map((detail, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 text-sm rounded-md px-2 py-1.5 ${
                detail.isPassed
                  ? "bg-green-50 text-green-700 dark:bg-green-950/20 dark:text-green-400"
                  : "bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400"
              }`}
            >
              {detail.isPassed ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="text-xs">
                测试点 {detail.index}/{detail.total}: {detail.message}
              </span>
              {data.results?.[i] && (
                <span className="ml-auto text-[10px] text-muted-foreground">
                  {data.results[i].utime}ms · {(data.results[i].umemory / 1024).toFixed(1)}KB
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
