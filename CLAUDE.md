# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

- `npm run dev` — start dev server (Next.js 16, http://localhost:3000)
- `npm run build` — production build
- `npm run lint` — ESLint

No test framework is configured.

## Architecture

**XXT Code Pro** is a web proxy/enhancement tool for the Chaoxing (学习通) online learning platform. Users paste their Chaoxing browser cookie to authenticate, then browse courses, view programming assignments with a Monaco editor, run code, and submit answers — all through this app instead of the Chaoxing web UI.

### Tech stack

- **Next.js 16.2.1** with App Router, React 19, React Compiler enabled
- **Tailwind CSS v4** + shadcn/ui components (`src/components/ui/`)
- **framer-motion** for animations, **cheerio** for server-side HTML scraping
- **Monaco Editor** (`@monaco-editor/react`) for the code workspace

### Key layers

| Layer | Location | Purpose |
|-------|----------|---------|
| Chaoxing client | `src/lib/chaoxing.ts` | `ChaoxingClient` class — scrapes/calls Chaoxing APIs using the user's cookie. Parses HTML with cheerio to extract courses, works, questions, and submits answers. Central backend logic. |
| Session | `src/lib/session.ts` | Stores the Chaoxing cookie in an HTTP-only cookie (`xxt_chaoxing_cookie`). |
| Route guard | `src/proxy.ts` | Exported as `proxy()` — acts as middleware. Redirects unauthenticated users away from protected routes (`/dashboard`, `/course`, `/work`). |
| API routes | `src/app/api/` | Thin handlers that get the stored cookie, instantiate `ChaoxingClient`, call a method, and return JSON. |
| Pages | `src/app/` | `page.tsx` (login), `dashboard/page.tsx` (course list), `course/[courseId]/page.tsx` (assignment list), `work/[workId]/page.tsx` (workspace). All client components. |
| Workspace | `src/components/workspace.tsx` | Main work UI — renders questions, Monaco editor, run/submit controls. Handles code execution and answer submission via API calls. |

### Data flow

1. User pastes Chaoxing cookie on `/` → `POST /api/auth` stores it server-side
2. Dashboard fetches `GET /api/courses` → `ChaoxingClient.getCourses()` scrapes Chaoxing
3. Course page fetches works list → `ChaoxingClient.getWorks()`
4. Work page fetches question detail → `ChaoxingClient.getWorkDetail()` parses the full HTML form
5. Code run: `POST /api/code/run` → `ChaoxingClient.runCode()` proxies to Chaoxing's judge
6. Submit: `POST /api/works/submit` → `ChaoxingClient.submitWork()` posts the form back

### Notes

- All UI text is in Chinese (zh-CN).
- The middleware file is `src/proxy.ts`, not the standard `middleware.ts`.
- `ChaoxingClient` methods are tightly coupled to Chaoxing's HTML structure — changes on their end will break scraping.
