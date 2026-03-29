"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useParams, useSearchParams } from "next/navigation"
import { SiteHeader } from "@/components/site-header"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ArrowLeft, ChevronRight, Loader2, RefreshCw,
  Clock, CheckCircle2, AlertCircle, FileText
} from "lucide-react"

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
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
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
    })
    router.push(`/work/${work.workId}?${qs}`)
  }

  const statusConfig: Record<string, { icon: React.ReactNode; color: string }> = {
    "待做": { icon: <Clock className="h-3.5 w-3.5" />, color: "text-yellow-600 bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20" },
    "未交": { icon: <Clock className="h-3.5 w-3.5" />, color: "text-yellow-600 bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20" },
    "已完成": { icon: <CheckCircle2 className="h-3.5 w-3.5" />, color: "text-green-600 bg-green-50 border-green-200 dark:bg-green-950/20" },
    "已过期": { icon: <AlertCircle className="h-3.5 w-3.5" />, color: "text-red-600 bg-red-50 border-red-200 dark:bg-red-950/20" },
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">
        <div className="container mx-auto max-w-5xl px-4 py-8">
          {/* Header */}
          <div className="mb-8">
            <Button
              variant="ghost"
              size="sm"
              className="mb-4 -ml-2 gap-1 text-muted-foreground hover:text-foreground"
              onClick={() => router.push("/dashboard")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回课程列表
            </Button>
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">{courseName}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  共 {works.length} 个作业
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={fetchWorks}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                刷新
              </Button>
            </div>
          </div>

          {/* Loading */}
          {loading && works.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin mb-4" />
              <p className="text-sm">正在加载作业列表...</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Empty */}
          {!loading && !error && works.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <FileText className="h-10 w-10 mb-4 opacity-50" />
              <p>暂无作业</p>
            </div>
          )}

          {/* Work list */}
          <div className="grid gap-3">
            {works.map((work) => {
              const sc = statusConfig[work.status] || statusConfig["待做"]
              return (
                <Card
                  key={work.workId}
                  className="group cursor-pointer transition-all hover:shadow-md hover:border-primary/20 p-0"
                  onClick={() => handleWorkClick(work)}
                >
                  <div className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <FileText className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-medium truncate">{work.title}</h3>
                        <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                          {work.deadline && (
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              截止: {work.deadline}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Badge variant="outline" className={`gap-1 ${sc.color}`}>
                        {sc.icon}
                        {work.status}
                      </Badge>
                      <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      </main>
    </div>
  )
}
