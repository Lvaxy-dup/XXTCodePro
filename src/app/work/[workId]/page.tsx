"use client"

import { Suspense, useEffect, useState, useCallback } from "react"
import { useRouter, useParams, useSearchParams } from "next/navigation"
import { WorkspaceView } from "@/components/workspace"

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

export default function WorkPageWrapper() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center bg-workspace">
        <div className="h-5 w-5 rounded-full border-2 border-muted-foreground border-t-transparent animate-spin" />
      </div>
    }>
      <WorkPage />
    </Suspense>
  )
}

function WorkPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()

  const workId = params.workId as string
  const taskUrl = searchParams.get("taskUrl") || ""
  const courseId = searchParams.get("courseId") || ""
  const classId = searchParams.get("classId") || ""
  const workAnswerId = searchParams.get("workAnswerId") || ""
  const cpi = searchParams.get("cpi") || ""
  const workTitle = searchParams.get("title") || "作业"
  const courseName = searchParams.get("courseName") || "课程"

  const [detail, setDetail] = useState<WorkDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const fetchDetail = useCallback(async () => {
    if (!taskUrl) return
    setLoading(true)
    setError("")
    try {
      const qs = new URLSearchParams({ taskUrl })
      const res = await fetch(`/api/works/detail?${qs}`)
      if (res.status === 401) {
        router.push("/")
        return
      }
      const data = await res.json()
      if (data.error) {
        setError(data.error)
      } else {
        setDetail(data)
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setLoading(false)
    }
  }, [taskUrl, router])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  return (
    <WorkspaceView
      workId={workId}
      workTitle={workTitle}
      courseId={courseId}
      classId={classId}
      workAnswerId={workAnswerId}
      cpi={cpi}
      courseName={courseName}
      detail={detail}
      loading={loading}
      error={error}
    />
  )
}
