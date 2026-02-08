---
title: "LaTeX 示例"
publish: true
links:
  - label: KaTeX 文档
    url: https://katex.org/
tags: ["math", "latex"]
---

# LaTeX 示例

这里展示行内公式 $a^2 + b^2 = c^2$，以及多行公式：

$$
\begin{aligned}
\nabla \cdot \vec{E} &= \frac{\rho}{\varepsilon_0} \\
\nabla \times \vec{B} &= \mu_0 \vec{J} + \mu_0 \varepsilon_0 \frac{\partial \vec{E}}{\partial t}
\end{aligned}
$$

## 写法说明

### 1) 行内公式
使用单个 `$` 包裹：

```markdown
这是行内公式 $a^2 + b^2 = c^2$ 示例。
```

### 2) 独立公式块
使用 `$$` 包裹：

```markdown
$$
E = mc^2
$$
```

### 3) 多行对齐公式
用 `aligned` 环境并用 `\\\\` 换行：

```markdown
$$
\\begin{aligned}
\\nabla \\cdot \\vec{E} &= \\frac{\\rho}{\\varepsilon_0} \\\\
\\nabla \\times \\vec{B} &= \\mu_0 \\vec{J} + \\mu_0 \\varepsilon_0 \\frac{\\partial \\vec{E}}{\\partial t}
\\end{aligned}
$$
```

### 4) 常见技巧
- 下标：`\\varepsilon_0`  
- 向量：`\\vec{E}`  
- 希腊字母：`\\alpha, \\beta, \\mu, \\rho`  
- 想显示字面 `$` 请用 `\\$`

更多语法见 KaTeX 文档链接。

如果需要跳转到另一个概念：[[knowledge-graph]]。
