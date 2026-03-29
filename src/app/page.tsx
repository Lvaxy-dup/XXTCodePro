"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { KeyRound, ArrowRight, BookOpen, Code2, Zap, Shield } from "lucide-react"

export default function LoginPage() {
  const [cookie, setCookie] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()

  const handleLogin = async () => {
    if (!cookie.trim()) {
      setError("请粘贴你的学习通 Cookie")
      return
    }
    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie: cookie.trim() }),
      })
      const data = await res.json()
      if (data.success) {
        router.push("/dashboard")
      } else {
        setError(data.error || "登录失败")
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/30">
      <div className="container mx-auto flex min-h-screen flex-col items-center justify-center px-4">
        {/* Hero section */}
        <div className="mb-10 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-muted/50 px-4 py-1.5 text-sm text-muted-foreground">
            <Zap className="h-3.5 w-3.5 text-yellow-500" />
            更好的做题体验
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            XXT Code <span className="text-primary/70">Pro</span>
          </h1>
          <p className="mt-3 text-lg text-muted-foreground max-w-md mx-auto">
            学习通编程题增强工具 — 现代化的代码编辑器，流畅的提交体验
          </p>
        </div>

        {/* Features */}
        <div className="mb-10 grid grid-cols-3 gap-4 max-w-lg w-full">
          <div className="flex flex-col items-center gap-1.5 rounded-lg border bg-card p-3 text-center">
            <Code2 className="h-5 w-5 text-blue-500" />
            <span className="text-xs font-medium">Monaco 编辑器</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-lg border bg-card p-3 text-center">
            <BookOpen className="h-5 w-5 text-green-500" />
            <span className="text-xs font-medium">题目清晰展示</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-lg border bg-card p-3 text-center">
            <Shield className="h-5 w-5 text-purple-500" />
            <span className="text-xs font-medium">本地代理安全</span>
          </div>
        </div>

        {/* Login Card */}
        <Card className="w-full max-w-lg p-6 shadow-lg">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-semibold">Cookie 认证</h2>
          </div>

          <p className="mb-4 text-sm text-muted-foreground leading-relaxed">
            从浏览器开发者工具 (F12 → Network → 任意请求 → Cookie) 复制完整的 Cookie 字符串粘贴到下方。
            Cookie 仅存储在本地服务端，不会上传到任何第三方。
          </p>

          <textarea
            className="w-full rounded-lg border bg-muted/30 px-3 py-3 text-sm font-mono placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            rows={4}
            placeholder="_uid=xxx; fid=xxx; _d=xxx; vc3=xxx; uf=xxx; cx_p_token=xxx; p_auth_token=xxx; ..."
            value={cookie}
            onChange={(e) => setCookie(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.ctrlKey) handleLogin()
            }}
          />

          {error && (
            <p className="mt-2 text-sm text-destructive">{error}</p>
          )}

          <Button
            className="mt-4 w-full gap-2"
            size="lg"
            onClick={handleLogin}
            disabled={loading}
          >
            {loading ? "验证中..." : "进入工作台"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </Button>

          <p className="mt-3 text-center text-xs text-muted-foreground">
            Ctrl + Enter 快速登录 · Cookie 有效期约 7 天
          </p>
        </Card>
      </div>
    </div>
  )
}
