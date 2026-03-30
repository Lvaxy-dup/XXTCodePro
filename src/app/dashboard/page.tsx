"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { SiteHeader } from "@/components/site-header"
import { Button } from "@/components/ui/button"

interface Course {
  courseId: string
  clazzId: string
  cpi: string
  courseName: string
  teacherName: string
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
    <div className="flex min-h-screen flex-col bg-background bg-grid">
      <SiteHeader />
      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-6 py-10">
          <div className="flex items-center justify-between mb-2">
            <h1 className="text-2xl font-semibold tracking-tight">我的课程</h1>
            <Button
              variant="ghost"
              size="sm"
              className="text-sm text-muted-foreground hover:text-foreground"
              onClick={fetchCourses}
              disabled={loading}
            >
              {loading ? "加载中..." : "刷新"}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground mb-8">
            共 {courses.length} 门课程
            {search && ` · ${filtered.length} 条结果`}
          </p>

          {courses.length > 0 && (
            <input
              type="text"
              placeholder="搜索课程或教师..."
              className="w-full rounded-lg border bg-background px-4 py-2.5 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring/20 transition-shadow mb-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}

          {loading && courses.length === 0 && (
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

          {!loading && !error && courses.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
              <p className="text-sm">暂无课程数据</p>
              <p className="text-xs mt-1">请确认登录状态是否正常</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((course) => (
              <div
                key={`${course.courseId}-${course.clazzId}`}
                className="group cursor-pointer rounded-xl border bg-card p-5 transition-all hover:shadow-md hover:border-foreground/15 active:scale-[0.99]"
                onClick={() => handleCourseClick(course)}
              >
                <h3 className="text-sm font-medium truncate group-hover:text-foreground transition-colors">
                  {course.courseName}
                </h3>
                <p className="text-xs text-muted-foreground mt-1.5 truncate">
                  {course.teacherName || "未知教师"}
                </p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
