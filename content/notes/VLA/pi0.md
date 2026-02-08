---
title: "pi0"
publish: true
summary: "Physical Intelligence 于 2024-10-31 发布的首个通用机器人策略模型（VLA）。"
links:
  - label: 官网
    url: https://www.pi.website/
  - label: 官方博客：π0
    url: https://www.pi.website/blog/pi0
  - label: 官方博客：开源 π0
    url: https://www.pi.website/blog/openpi
  - label: 开源仓库 openpi
    url: https://github.com/Physical-Intelligence/openpi
  - label: 论文 PDF
    url: https://www.pi.website/download/pi0.pdf
  - label: 官方博客：π0.5
    url: https://www.pi.website/blog/pi05
  - label: π0.5 论文 PDF
    url: https://www.pi.website/download/pi05.pdf
    
tags: ["VLA", "robotics", "pi"]
---

# π0

## 简介
π0 是 Physical Intelligence 的首个通用机器人策略模型（VLA）。它能够同时处理 **图像、语言和动作**，并输出低层控制指令，用于直接驱动机器人执行任务。

## 架构要点
- **VLM → VLA**：以预训练视觉语言模型（VLM）为基础，再扩展为视觉-语言-动作（VLA）模型。
- **连续动作输出**：使用 **flow matching** 预测动作，支持高频率（最高约 50Hz）控制。
- **跨本体训练**：在多种机器人平台上联合训练，提升跨平台泛化。

## 训练与数据
- 使用互联网级视觉语言预训练。
- 结合开源机器人数据集与 PI 自采数据（覆盖多个机器人平台）进行训练。

## 能力与示例
- 可通过文本提示直接执行任务，也可在特定任务上微调。
- 官方展示包含折叠衣物、清理桌面、组装纸箱等任务示例。

## 开源与实现
- **openpi** 已开源 π0 的代码与权重，并提供推理示例与微调流程。
- openpi 同时包含 π0、π0-FAST 与 π0.5 的实现入口，可作为项目级实现参考。
- 实操建议：先按 openpi README 安装依赖 → 下载模型权重 → 跑推理示例 → 按需微调。

## 延伸阅读
- 相关链接见本页 `links`（官网、博客、论文、开源仓库）。
- 你也可以阅读 [[VLA/pi05]]（π0.5）了解后续升级。
