---
title: "欢迎"
publish: true
links:
  - label: GitHub
    url: https://github.com/
  - label: 个人主页
    url: https://example.com/
tags: ["start", "meta"]
summary: "本笔记介绍站点结构、双向链接与知识图谱。"
---

# 欢迎

这是你的**本地知识博客**。它支持 Markdown、LaTeX，并且可以生成双向链接与知识星图。

## 如何写一篇新笔记

你可以用两种方式创建：

1) 在 `content/notes/` 新建一个 `.md` 文件  
2) 登录首页管理员面板 → “新建笔记”

建议每篇笔记都带上 frontmatter（放在文件最上方）：

```yaml
---
title: "我的笔记标题"
publish: true
summary: "一句话摘要"
tags: ["tag-a", "tag-b"]
links:
  - label: GitHub
    url: https://github.com/
---
```

- `publish: false` 可隐藏这篇笔记  
- `links` 会显示在右侧“外部链接”区域  

## 如何做双向链接（知识图谱）

使用 Obsidian 风格的 `[[笔记名或slug]]` 即可：

- `[[latex-demo]]`
- `[[knowledge-graph]]`

也支持标准 Markdown 链接：

- `[LaTeX 示例](latex-demo.md)`

双向链接会自动生成“被引用”列表，并进入知识图谱。

你可以像 Obsidian 一样使用 `[[链接]]` 来引用另一篇笔记，例如：

- [[latex-demo]]
- [[knowledge-graph]]

也支持标准 Markdown 链接：

- [LaTeX 示例](latex-demo.md)
- [知识图谱](knowledge-graph.md)

下面是一段公式示例：

$$
E = mc^2
$$
