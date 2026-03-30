"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter, useParams, useSearchParams } from "next/navigation"
import { motion } from "framer-motion"
import { SiteHeader } from "@/components/site-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ArrowLeft, ChevronRight, Loader2, RefreshCw,
  Clock, CheckCircle2, AlertCircle, FileText,
  ClipboardList, Timer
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
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <CourseWorksPage />
    </Suspense>
  )
}

const statusConfig: Record<string, { icon: React.ReactNode; color: string; bg: string }> = {
  "待做": {
    icon: <Clock className="h-3.5 w-3.5" />,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-800/30",
  },
  "未交": {
    icon: <Timer className="h-3.5 w-3.5" />,
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:border-amber-800/30",
  },
  "已完成": {
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    color: "text-emerald-600 dark:text-emerald-400",
    bg: "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800/30",
  },
  "已过期": {
    icon: <AlertCircle className="h-3.5 w-3.5" />,
    color: "text-red-600 dark:text-red-400",
    bg: "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800/30",
  },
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

  const pendingCount = works.filter((w) => w.status === "待做" || w.status === "未交").length
  const doneCount = works.filter((w) => w.status === "已完成").length

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">
        <div className="container mx-auto max-w-5xl px-4 py-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <Button
              variant="ghost"
              size="sm"
              className="mb-4 -ml-2 gap-1.5 text-muted-foreground hover:text-foreground"
              onClick={() => router.push("/dashboard")}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回课程列表
            </Button>

            <div className="flex items-start justify-between mb-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                  <ClipboardList className="h-6 w-6 text-primary" />
                  {courseName}
                </h1>
                <div className="mt-2 flex items-center gap-3 text-sm text-muted-foreground">
                  <span>共 {works.length} 个作业</span>
                  {works.length > 0 && (
                    <>
                      <span className="h-1 w-1 rounded-full bg-muted-foreground/30" />
                      <span className="text-amber-600 dark:text-amber-400">{pendingCount} 待完成</span>
                      <span className="h-1 w-1 rounded-full bg-muted-foreground/30" />
                      <span className="text-emerald-600 dark:text-emerald-400">{doneCount} 已完成</span>
                    </>
                  )}
                </div>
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
          </motion.div>

          {loading && works.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
              <p className="text-sm mt-4 font-medium">正在加载作业列表...</p>
            </div>
          )}

          {error && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            >
              {error}
            </motion.div>
          )}

          {!loading && !error && works.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                <FileText className="h-8 w-8 opacity-50" />
              </div>
              <p className="font-medium">暂无作业</p>
              <p className="text-xs mt-1.5">本课程目前没有作业</p>
            </div>
          )}

          <div className="grid gap-2.5">
            {works.map((work, i) => {
              const sc = statusConfig[work.status] || statusConfig["待做"]
              return (
                <motion.div
                  key={work.workId}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(i * 0.03, 0.3) }}
                >
                  <div
                    className="group cursor-pointer rounded-xl border bg-card p-4 transition-all duration-200 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 active:scale-[0.995]"
                    onClick={() => handleWorkClick(work)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted">
                        <FileText className="h-5 w-5 text-muted-foreground" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate group-hover:text-primary transition-colors">
                          {work.title}
                        </h3>
                        {work.deadline && (
                          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            <span>{work.deadline}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Badge
                          variant="outline"
                          className={`gap-1 text-xs font-medium ${sc.color} ${sc.bg}`}
                        >
                          {sc.icon}
                          {work.status}
                        </Badge>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </main>
    </div>
  )
}
