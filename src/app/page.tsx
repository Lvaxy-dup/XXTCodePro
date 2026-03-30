"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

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
        } catch {
          // network hiccup, keep polling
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

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-background bg-grid">
      <div className="w-full max-w-[760px] rounded-2xl border bg-card shadow-lg overflow-hidden">
        <div className="flex flex-col sm:flex-row">
          {/* Left: Branding */}
          <div className="flex-1 flex flex-col items-center justify-center p-10 sm:p-12">
            <h1 className="text-3xl font-bold tracking-tight mb-3 shine-text">
              厉不厉害你超哥
            </h1>
            <p className="text-sm text-muted-foreground mb-6">
              XXT Code Pro · 学习通编程题增强工具
            </p>
            <div className="flex items-center gap-4 text-xs text-muted-foreground/60">
              <span>扫码登录</span>
              <span>·</span>
              <span>在线编程</span>
              <span>·</span>
              <span>一键提交</span>
            </div>
          </div>

          {/* Right: QR Code */}
          <div className="sm:w-[300px] shrink-0 flex flex-col items-center justify-center p-8 sm:p-10 border-t sm:border-t-0 sm:border-l">
            <p className="text-sm font-medium mb-4">使用学习通 APP 扫码登录</p>
            <div className="relative w-[200px] h-[200px] flex items-center justify-center rounded-xl bg-muted/30 overflow-hidden mb-4">
              {status === "loading" && (
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <div className="h-5 w-5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  <span className="text-xs">加载中</span>
                </div>
              )}

              {(status === "ready" || status === "scanned") && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrSrc}
                    alt="登录二维码"
                    className="w-full h-full object-contain p-1"
                  />
                  {status === "scanned" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/90 backdrop-blur-sm">
                      <div className="h-10 w-10 rounded-full border-2 border-foreground flex items-center justify-center mb-3">
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-foreground">
                          <path d="M3 8L6.5 11.5L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </div>
                      <span className="text-sm font-medium">扫码成功</span>
                      <span className="text-xs text-muted-foreground mt-1">请在手机上确认</span>
                    </div>
                  )}
                </>
              )}

              {status === "success" && (
                <div className="flex flex-col items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-foreground flex items-center justify-center">
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-background">
                      <path d="M3 8L6.5 11.5L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </div>
                  <span className="text-sm font-medium">登录成功</span>
                </div>
              )}

              {status === "error" && (
                <div className="flex flex-col items-center gap-2 text-center px-4">
                  <span className="text-sm text-muted-foreground">{error}</span>
                </div>
              )}
            </div>

            {/* Status */}
            <p className="text-xs text-muted-foreground mb-4 text-center h-4">
              {status === "loading" && "正在加载二维码..."}
              {status === "ready" && "打开学习通 APP 扫描二维码"}
              {status === "scanned" && "等待确认中..."}
              {status === "success" && "正在跳转..."}
            </p>

            {/* Actions */}
            {(status === "ready" || status === "error") && (
              <Button
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={initQr}
              >
                刷新二维码
              </Button>
            )}

            {status === "success" && (
              <Button
                size="sm"
                className="text-xs"
                onClick={() => router.push("/dashboard")}
              >
                进入工作台
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
