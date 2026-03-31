"use client"

import { useRouter, usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"

export function SiteHeader() {
  const router = useRouter()
  const pathname = usePathname()

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" })
    router.push("/")
  }

  const isCoursePage = pathname.startsWith("/course/")

  // Navigate to parent route, not browser history
  const getParentHref = () => {
    if (isCoursePage) return "/dashboard"
    return "/dashboard"
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-16 items-center px-8">
        <div className="flex items-center gap-2">
          {isCoursePage && (
            <a
              className="mr-2 text-muted-foreground hover:text-foreground transition-colors text-base"
              href={getParentHref()}
            >
              &larr;
            </a>
          )}
          <a
            className="flex items-center gap-2 hover:opacity-70 transition-opacity"
            href="/dashboard"
          >
            <span className="font-semibold text-base tracking-tight shine-text">
              超新星
            </span>
          </a>
        </div>

        <div className="flex flex-1 items-center justify-end">
          <Button
            variant="ghost"
            size="default"
            className="text-sm text-muted-foreground hover:text-foreground"
            onClick={handleLogout}
          >
            退出登录
          </Button>
        </div>
      </div>
    </header>
  )
}
