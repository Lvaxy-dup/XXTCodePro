"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { SiteHeader } from "@/components/site-header"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { BookOpen, User, ChevronRight, Loader2, RefreshCw } from "lucide-react"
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

  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="flex-1">
        <div className="container mx-auto max-w-5xl px-4 py-8">
          <div className="mb-8 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">我的课程</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                共 {courses.length} 门课程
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

          {loading && courses.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin mb-4" />
              <p className="text-sm">正在加载课程列表...</p>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 text-sm text-destructive">
              {error}
            </div>
          )}

          {!loading && !error && courses.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <BookOpen className="h-10 w-10 mb-4 opacity-50" />
              <p>暂无课程数据</p>
              <p className="text-xs mt-1">请确认 Cookie 是否正确</p>
            </div>
          )}

          <div className="grid gap-3">
            {courses.map((course) => (
              <Card
                key={`${course.courseId}-${course.clazzId}`}
                className="group cursor-pointer transition-all hover:shadow-md hover:border-primary/20 p-0"
                onClick={() => handleCourseClick(course)}
              >
                <div className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/5 text-primary">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-medium truncate">{course.courseName}</h3>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <User className="h-3 w-3" />
                        <span>{course.teacherName || "未知教师"}</span>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          ID: {course.courseId}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
