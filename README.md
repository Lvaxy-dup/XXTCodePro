# XXT Code Pro

超新星 · 学习通编程题增强工具

一个基于 Next.js 构建的全栈 Web 应用，作为超星学习通平台的代理增强工具。用户通过扫码登录后，可以浏览课程、查看编程作业、在线编辑代码、运行并提交答案。

## 功能特性

- **扫码登录** — 使用学习通 APP 扫码快速登录，无需手动粘贴 Cookie
- **课程浏览** — 自动获取并展示所有已加入的课程列表
- **作业查看** — 查看课程下的编程作业及题目详情
- **在线编程** — 内置 Monaco Editor（VS Code 同款编辑器），支持语法高亮、智能提示
- **代码运行** — 在线运行代码并查看输出结果
- **一键提交** — 直接提交作业答案到学习通平台

## 技术栈

| 技术 | 版本 |
|------|------|
| [Next.js](https://nextjs.org/) | 16.2.1 (App Router) |
| [React](https://react.dev/) | 19 + React Compiler |
| [Tailwind CSS](https://tailwindcss.com/) | v4 |
| [shadcn/ui](https://ui.shadcn.com/) | 组件库 |
| [Monaco Editor](https://microsoft.github.io/monaco-editor/) | 代码编辑器 |
| [Framer Motion](https://www.framer.com/motion/) | 动画 |
| [Cheerio](https://cheerio.js.org/) | 服务端 HTML 解析 |

## 项目结构

```
src/
├── app/
│   ├── api/              # API 路由
│   │   ├── auth/         # 认证（扫码登录）
│   │   ├── code/         # 代码运行
│   │   ├── courses/      # 课程列表
│   │   └── works/        # 作业提交
│   ├── dashboard/        # 课程列表页
│   ├── course/[courseId]/ # 作业列表页
│   ├── work/[workId]/    # 编程工作台
│   └── page.tsx          # 登录页
├── components/
│   ├── ui/               # shadcn/ui 组件
│   └── workspace.tsx     # 编程工作台组件
├── lib/
│   ├── chaoxing.ts       # 学习通客户端（核心逻辑）
│   └── session.ts        # 会话管理
└── proxy.ts              # 路由守卫中间件
```

## 快速开始

### 环境要求

- Node.js >= 18
- npm 或其他包管理器

### 安装

```bash
git clone https://github.com/<your-username>/xxt-frontend.git
cd xxt-frontend
npm install
```

### 开发

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000) 即可访问。

### 构建

```bash
npm run build
npm run start
```

## 部署

### Vercel（推荐）

1. 将代码推送到 GitHub
2. 在 [Vercel](https://vercel.com/) 导入项目
3. 框架会自动识别为 Next.js，直接部署即可

### Docker

```dockerfile
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:18-alpine AS runner
WORKDIR /app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```

### 自托管

```bash
npm run build
npm run start
```

默认监听 3000 端口，可通过 Nginx 反向代理配置域名和 HTTPS。

## 数据流

```
用户扫码登录 → 存储 Cookie → 请求 API 路由 → ChaoxingClient 代理请求 → 学习通平台
```

所有与学习通的交互均在服务端完成，用户浏览器不直接访问学习通。

## 许可证

MIT
