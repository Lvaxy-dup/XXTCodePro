"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { SiteHeader } from "@/components/site-header"
import { Badge } from "@/components/ui/badge"
import {
  BookOpen, User, ChevronRight, Loader2, RefreshCw, Search,
  GraduationCap
} from "lucide-react"
import { Button } from "@/components/ui/button"

interface Course {
  courseId: string
  clazzId: string
  cpi: string
  courseName: string
  teacherName: string
}

const COURSE_COLORS = [
  "from-blue-500/15 to-blue-600/5 text-blue-600 dark:text-blue-400",
  "from-emerald-500/15 to-emerald-600/5 text-emerald-600 dark:text-emerald-400",
  "from-violet-500/15 to-violet-600/5 text-violet-600 dark:text-violet-400",
  "from-amber-500/15 to-amber-600/5 text-amber-600 dark:text-amber-400",
  "from-rose-500/15 to-rose-600/5 text-rose-600 dark:text-rose-400",
  "from-cyan-500/15 to-cyan-600/5 text-cyan-600 dark:text-cyan-400",
  "from-orange-500/15 to-orange-600/5 text-orange-600 dark:text-orange-400",
  "from-indigo-500/15 to-indigo-600/5 text-indigo-600 dark:text-indigo-400",
]

function getCourseColor(courseId: string) {
  let hash = 0
  for (let i = 0; i < courseId.length; i++) {
    hash = (hash * 31 + courseId.charCodeAt(i)) | 0
  }
  return COURSE_COLORS[Math.abs(hash) % COURSE_COLORS.length]
}

export default function DashboardPage() {
  const [courses, setCourses] = useState<Course[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const router = useRouter()

  const fetchCourses = async () => {
    setLoading(true)
    setError("")
    try {
      const res = await fetch("/api/courses")
      if (res.status === 401) {
        router.push("/")
        return
      }
      const data = await res.json()
      if (data.error) {
        setError(data.error)
      } else {
        setCourses(data.courses || [])
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCourses()
  }, [])

  const handleCourseClick = (course: Course) => {
    const params = new URLSearchParams({
      clazzId: course.clazzId,
      cpi: course.cpi,
      name: course.courseName,
    })
    router.push(`/course/${course.courseId}?${params}`)
  }

  const filtered = search.trim()
    ? courses.filter(
        (c) =>
          c.courseName.toLowerCase().includes(search.toLowerCase()) ||
          c.teacherName.toLowerCase().includes(search.toLowerCase())
      )
    : courses

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">
        <div className="container mx-auto max-w-5xl px-4 py-8">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-8"
          >
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                  <GraduationCap className="h-6 w-6 text-primary" />
                  我的课程
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  共 {courses.length} 门课程 {search && `· 筛选出 ${filtered.length} 条结果`}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={fetchCourses}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                刷新
              </Button>
            </div>

            {courses.length > 0 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="搜索课程名或教师名..."
                  className="w-full rounded-xl border bg-muted/30 pl-10 pr-4 py-2.5 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition-all"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            )}
          </motion.div>

          {loading && courses.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <div className="relative">
                <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              </div>
              <p className="text-sm mt-4 font-medium">正在加载课程列表...</p>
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

          {!loading && !error && courses.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                <BookOpen className="h-8 w-8 opacity-50" />
              </div>
              <p className="font-medium">暂无课程数据</p>
              <p className="text-xs mt-1.5">请确认 Cookie 是否正确且未过期</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((course, i) => {
              const colorClass = getCourseColor(course.courseId)
              return (
                <motion.div
                  key={`${course.courseId}-${course.clazzId}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(i * 0.04, 0.4) }}
                >
                  <div
                    className="group cursor-pointer rounded-xl border bg-card p-4 transition-all duration-200 hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20 active:scale-[0.99]"
                    onClick={() => handleCourseClick(course)}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${colorClass}`}>
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate leading-tight group-hover:text-primary transition-colors">
                          {course.courseName}
                        </h3>
                        <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                          <User className="h-3 w-3 shrink-0" />
                          <span className="truncate">{course.teacherName || "未知教师"}</span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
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
