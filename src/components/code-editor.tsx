"use client"

import { useState } from "react"
import Editor from "@monaco-editor/react"

interface CodeEditorProps {
  language: string
  theme?: string
  value?: string
  onChange?: (value: string | undefined) => void
}

const defaultCode = `class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        # 请在此处编写你的代码
        pass
`

export function CodeEditor({ 
  language = "python", 
  theme = "vs-dark", 
  value = defaultCode,
  onChange 
}: CodeEditorProps) {
  return (
    <Editor
      height="100%"
      language={language}
      theme={theme}
      value={value}
      onChange={onChange}
      options={{
        minimap: { enabled: false },
        fontSize: 14,
        fontFamily: "var(--font-mono), Consolas, 'Courier New', monospace",
        wordWrap: "on",
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 4,
        padding: { top: 16, bottom: 16 },
        smoothScrolling: true,
        cursorBlinking: "smooth",
        formatOnPaste: true,
      }}
      loading={
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          正在加载编辑器...
        </div>
      }
    />
  )
}
