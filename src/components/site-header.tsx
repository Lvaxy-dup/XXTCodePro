"use client"

import { useRouter, usePathname } from "next/navigation"
import { LogOut, Code2, BookOpen, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"

export function SiteHeader() {
  const router = useRouter()
  const pathname = usePathname()

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/")
  }

  const isWorkPage = pathname.startsWith("/work/")
  const isCoursePage = pathname.startsWith("/course/")

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-13 items-center px-4">
        <div className="flex items-center gap-1">
          {(isWorkPage || isCoursePage) && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="mr-1 text-muted-foreground hover:text-foreground"
              onClick={() => router.back()}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
          )}
          <a
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
            href="/dashboard"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Code2 className="h-4 w-4" />
            </div>
            <span className="font-bold text-sm tracking-tight">
              XXT Code Pro
            </span>
          </a>
        </div>

        {!isWorkPage && (
          <nav className="ml-6 flex items-center gap-1">
            <a
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname === "/dashboard"
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
              href="/dashboard"
            >
              <BookOpen className="h-3.5 w-3.5" />
              我的课程
            </a>
          </nav>
        )}

        <div className="flex flex-1 items-center justify-end">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5" />
            退出
          </Button>
        </div>
      </div>
    </header>
  )
}
