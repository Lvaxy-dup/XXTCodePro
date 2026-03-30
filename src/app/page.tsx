"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  QrCode, ArrowRight, BookOpen, Code2, Zap, Shield,
  Terminal, CheckCircle2, Sparkles, RefreshCw, Loader2,
  Smartphone
} from "lucide-react"

type QrStatus = "loading" | "ready" | "scanned" | "success" | "error"

export default function LoginPage() {
  const [status, setStatus] = useState<QrStatus>("loading")
  const [error, setError] = useState("")
  const [qrSrc, setQrSrc] = useState("")
  const uuidRef = useRef("")
  const encRef = useRef("")
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const router = useRouter()

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }, [])

  const initQr = useCallback(async () => {
    stopPolling()
    setStatus("loading")
    setError("")

    try {
      const res = await fetch("/api/auth/qr-init")
      const data = await res.json()
      if (!res.ok || !data.uuid) {
        setError(data.error || "获取二维码失败")
        setStatus("error")
        return
      }

      uuidRef.current = data.uuid
      encRef.current = data.enc
      setQrSrc(`/api/auth/qr-image?uuid=${data.uuid}&t=${Date.now()}`)
      setStatus("ready")

      // 开始轮询
      pollingRef.current = setInterval(async () => {
        try {
          const pollRes = await fetch("/api/auth/qr-poll", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              uuid: uuidRef.current,
              enc: encRef.current,
            }),
          })
          const pollData = await pollRes.json()

          if (pollData.status === "success") {
            stopPolling()
            setStatus("success")
            router.push("/dashboard")
          } else if (pollData.status === "scanned") {
            setStatus("scanned")
          } else if (pollData.error) {
            stopPolling()
            setError(pollData.error)
            setStatus("error")
          }
          // "waiting" → continue polling
        } catch {
          // 网络抖动不立即报错，继续轮询
        }
      }, 2000)
    } catch {
      setError("网络错误，请重试")
      setStatus("error")
    }
  }, [stopPolling, router])

  useEffect(() => {
    initQr()
    return () => stopPolling()
  }, [initQr, stopPolling])

  const features = [
    {
      icon: Code2,
      title: "Monaco 编辑器",
      desc: "VS Code 同款编辑器",
      color: "text-blue-500 bg-blue-500/10",
    },
    {
      icon: Terminal,
      title: "在线运行",
      desc: "一键运行查看结果",
      color: "text-emerald-500 bg-emerald-500/10",
    },
    {
      icon: BookOpen,
      title: "题目清晰",
      desc: "优化排版更易读",
      color: "text-amber-500 bg-amber-500/10",
    },
    {
      icon: Shield,
      title: "安全可靠",
      desc: "本地代理不传第三方",
      color: "text-purple-500 bg-purple-500/10",
    },
  ]

  const statusHint: Record<QrStatus, { text: string; color: string }> = {
    loading: { text: "正在加载二维码...", color: "text-muted-foreground" },
    ready: { text: "请使用学习通 APP 扫描二维码登录", color: "text-muted-foreground" },
    scanned: { text: "扫码成功，请在手机上确认登录", color: "text-primary" },
    success: { text: "登录成功，正在跳转...", color: "text-emerald-500" },
    error: { text: error || "出错了", color: "text-destructive" },
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-primary/3" />
      <div className="absolute top-0 right-0 w-[600px] h-[600px] rounded-full bg-primary/5 blur-3xl -translate-y-1/2 translate-x-1/3" />
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] rounded-full bg-primary/5 blur-3xl translate-y-1/2 -translate-x-1/3" />

      <div className="relative z-10 container mx-auto flex min-h-screen flex-col items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8 text-center"
        >
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 text-sm font-medium text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            更好的做题体验
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            XXT <span className="bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">Code Pro</span>
          </h1>
          <p className="mt-4 text-lg text-muted-foreground max-w-lg mx-auto leading-relaxed">
            学习通编程题增强工具 — 现代化的代码编辑器，流畅的提交体验，让做题变得简单高效
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="mb-8 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl w-full"
        >
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.2 + i * 0.08 }}
              className="flex flex-col items-center gap-2.5 rounded-xl border bg-card/80 backdrop-blur-sm p-4 text-center hover:shadow-md hover:border-primary/20 transition-all duration-300"
            >
              <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${f.color}`}>
                <f.icon className="h-5 w-5" />
              </div>
              <div>
                <span className="text-sm font-semibold">{f.title}</span>
                <p className="text-xs text-muted-foreground mt-0.5">{f.desc}</p>
              </div>
            </motion.div>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="w-full max-w-sm"
        >
          <Card className="p-6 shadow-xl shadow-primary/5 border-primary/10 bg-card/95 backdrop-blur-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">扫码登录</h2>
                <p className="text-xs text-muted-foreground">使用学习通 APP 扫码</p>
              </div>
            </div>

            {/* 二维码区域 */}
            <div className="relative flex items-center justify-center rounded-xl bg-white p-4 mb-4 aspect-square max-w-[260px] mx-auto">
              {status === "loading" && (
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <span className="text-sm">加载中...</span>
                </div>
              )}

              {(status === "ready" || status === "scanned") && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrSrc}
                    alt="登录二维码"
                    className="w-full h-full object-contain"
                  />
                  {status === "scanned" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/85 rounded-xl">
                      <Smartphone className="h-10 w-10 text-primary mb-2" />
                      <span className="text-sm font-medium text-primary">请在手机上确认</span>
                    </div>
                  )}
                </>
              )}

              {status === "success" && (
                <div className="flex flex-col items-center gap-3 text-emerald-500">
                  <CheckCircle2 className="h-10 w-10" />
                  <span className="text-sm font-medium">登录成功</span>
                </div>
              )}

              {status === "error" && (
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <QrCode className="h-10 w-10 opacity-30" />
                  <span className="text-sm text-destructive">{error}</span>
                </div>
              )}
            </div>

            {/* 状态提示 */}
            <p className={`text-center text-sm font-medium mb-4 ${statusHint[status].color}`}>
              {statusHint[status].text}
            </p>

            {/* 刷新按钮 */}
            {(status === "ready" || status === "error") && (
              <Button
                variant="outline"
                className="w-full gap-2"
                onClick={initQr}
              >
                <RefreshCw className="h-4 w-4" />
                刷新二维码
              </Button>
            )}

            {status === "success" && (
              <Button
                className="w-full gap-2"
                onClick={() => router.push("/dashboard")}
              >
                进入工作台
                <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </Card>
        </motion.div>
      </div>
    </div>
  )
}
