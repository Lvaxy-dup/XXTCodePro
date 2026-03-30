"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useParams, useSearchParams } from "next/navigation"
import { SiteHeader } from "@/components/site-header"
import { Button } from "@/components/ui/button"

interface WorkItem {
  workId: string
  workAnswerId: string
  title: string
  status: string
  deadline: string
  taskUrl: string
}

export default function CourseWorksPageWrapper() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-5 w-5 rounded-full border-2 border-muted-foreground border-t-transparent animate-spin" />
      </div>
    }>
      <CourseWorksPage />
    </Suspense>
  )
}

function CourseWorksPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()

  const courseId = params.courseId as string
  const clazzId = searchParams.get("clazzId") || ""
  const cpi = searchParams.get("cpi") || ""
  const courseName = searchParams.get("name") || "课程"

  const [works, setWorks] = useState<WorkItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const fetchWorks = async () => {
    setLoading(true)
    setError("")
    try {
      const qs = new URLSearchParams({ clazzId, cpi })
      const res = await fetch(`/api/courses/${courseId}/works?${qs}`)
      if (res.status === 401) {
        router.push("/")
        return
      }
      const data = await res.json()
      if (data.error) {
        setError(data.error)
      } else {
        setWorks(data.works || [])
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (clazzId && cpi) fetchWorks()
  }, [courseId, clazzId, cpi])

  const handleWorkClick = (work: WorkItem) => {
    const qs = new URLSearchParams({
      taskUrl: work.taskUrl,
      title: work.title,
      courseId,
      classId: clazzId,
      cpi,
      workAnswerId: work.workAnswerId,
      courseName,
    })
    router.push(`/work/${work.workId}?${qs}`)
  }

  const pendingWorks = works.filter((w) => w.status === "待做" || w.status === "未交")
  const doneWorks = works.filter((w) => w.status === "已完成")
  const expiredWorks = works.filter((w) => w.status === "已过期")

  const statusColor = (status: string) => {
    if (status === "已完成") return "text-emerald-600 dark:text-emerald-400"
    if (status === "待做" || status === "未交") return "text-amber-600 dark:text-amber-400"
    if (status === "已过期") return "text-muted-foreground"
    return "text-muted-foreground"
  }

  const renderWorkRow = (work: WorkItem, idx: number) => {
    const expired = work.status === "已过期"
    const noDeadline = !work.deadline
    const greyed = expired || noDeadline
    return (
      <div
        key={work.workId}
        onClick={() => handleWorkClick(work)}
        className={`group flex items-center gap-4 px-5 py-3.5 cursor-pointer transition-colors hover:bg-muted/50 ${
          idx > 0 ? "border-t border-border/50" : ""
        } ${greyed ? "opacity-50" : ""}`}
      >
        <span className={`text-sm w-8 shrink-0 tabular-nums text-center ${greyed ? "text-muted-foreground/60" : "text-muted-foreground"}`}>
          {idx + 1}
        </span>
        <span className={`flex-1 text-sm font-medium truncate group-hover:text-foreground transition-colors ${greyed ? "text-muted-foreground" : "text-foreground"}`}>
          {work.title}
        </span>
        {work.deadline && (
          <span className="text-xs text-muted-foreground shrink-0 hidden sm:block">
            {work.deadline}
          </span>
        )}
        {!work.deadline && (
          <span className="text-xs text-muted-foreground/50 shrink-0 hidden sm:block">
            已结束
          </span>
        )}
        <span className={`text-xs font-medium shrink-0 ${greyed ? "text-muted-foreground/60" : statusColor(work.status)}`}>
          {work.status}
        </span>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-background bg-grid">
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-6 py-10">
          {/* Header */}
          <div className="flex items-center justify-between mb-1">
            <h1 className="text-2xl font-bold tracking-tight truncate">{courseName}</h1>
            <Button
              variant="ghost"
              size="sm"
              className="text-sm text-muted-foreground hover:text-foreground shrink-0"
              onClick={fetchWorks}
              disabled={loading}
            >
              {loading ? "加载中..." : "刷新"}
            </Button>
          </div>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mb-8">
            <span>共 {works.length} 个作业</span>
            {works.length > 0 && (
              <>
                <span className="text-amber-600 dark:text-amber-400">{pendingWorks.length} 待完成</span>
                <span className="text-emerald-600 dark:text-emerald-400">{doneWorks.length} 已完成</span>
              </>
            )}
          </div>

          {loading && works.length === 0 && (
            <div className="flex items-center justify-center py-24 text-muted-foreground">
              <div className="h-5 w-5 rounded-full border-2 border-current border-t-transparent animate-spin" />
              <span className="text-sm ml-3">正在加载...</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {!loading && !error && works.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <p className="text-sm">暂无作业</p>
            </div>
          )}

          {/* Pending works section */}
          {pendingWorks.length > 0 && (
            <div className="mb-6">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 mb-2">
                待完成
              </h2>
              <div className="rounded-xl border bg-card overflow-hidden">
                {pendingWorks.map((work, i) => renderWorkRow(work, i))}
              </div>
            </div>
          )}

          {/* Done works section */}
          {doneWorks.length > 0 && (
            <div className="mb-6">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 mb-2">
                已完成
              </h2>
              <div className="rounded-xl border bg-card overflow-hidden">
                {doneWorks.map((work, i) => renderWorkRow(work, i))}
              </div>
            </div>
          )}

          {/* Expired works section */}
          {expiredWorks.length > 0 && (
            <div className="mb-6">
              <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 mb-2">
                已过期
              </h2>
              <div className="rounded-xl border bg-card overflow-hidden">
                {expiredWorks.map((work, i) => renderWorkRow(work, i))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
