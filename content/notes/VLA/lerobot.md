---
title: "LeRobot"
publish: true
summary: "Hugging Face 的开源机器人学习框架：提供模型、数据集与工具，面向真实世界机器人。"
links:
  - label: 官方文档
    url: https://huggingface.co/docs/lerobot/main/index
  - label: GitHub 仓库
    url: https://github.com/huggingface/lerobot
  - label: Dataset v3 文档
    url: https://huggingface.co/docs/lerobot/lerobot-dataset-v3
  - label: Dataset v3 博客
    url: https://huggingface.co/blog/lerobot-datasets-v3
  - label: 项目首页
    url: https://huggingface.github.io/lerobot/
tags: ["robotics", "VLA", "lerobot", "huggingface"]
---

# LeRobot

## 简介
LeRobot 是 Hugging Face 提供的开源机器人学习框架，目标是让**真实世界机器人**的模型、数据集与训练工具更易用，并降低机器人学习的入门门槛。它基于 PyTorch，聚焦模仿学习与强化学习，并提供预训练模型、演示数据集、仿真环境与统一的训练/评估工具链。

## 核心架构（模块）
LeRobot 的核心模块可理解为「机器人接口 + 数据 + 策略 + 脚本工具」：

1) **机器人控制层（Robot Interface）**  
提供统一的 `Robot` 接口，屏蔽硬件差异（机械臂、移动平台、人形、遥操作设备等），实现可移植的观测/动作控制流程。

2) **数据层（LeRobotDataset）**  
采用标准化的数据集格式：**Parquet + MP4（或图片）**，支持大规模数据的存储、可视化与流式读取，并可直接托管在 Hugging Face Hub。

3) **策略层（Policies）**  
实现多种 SOTA 策略（模仿学习、强化学习、VLA 等），并提供统一的训练与推理接口。

4) **脚本与 CLI 工具链**  
包括训练、评估、采集、可视化等脚本，形成从数据采集 → 训练 → 评估 → 部署的闭环流程。

## 代码结构（实现视角）
官方主页给出了清晰的代码结构示例（简化版）：

```
lerobot/
  configs/        # 配置项
  common/
    datasets/     # 数据集实现
    envs/         # 仿真环境
    policies/     # 策略实现
    robot_devices/# 真实设备
    utils/        # 工具
  scripts/        # 训练/评估/遥操作/数据集工具
examples/         # 示例与演示
```

## 功能清单（你会实际用到的）
- **统一机器人接口**：同一段代码可在不同机器人上复用。  
- **数据集采集与管理**：录制演示、上传到 Hub、流式读取、可视化。  
- **训练与评估**：一条命令即可训练/评估；支持标准基准。  
- **预训练模型 & 开源生态**：可直接加载社区共享的模型与数据。  

## 代码流程（从数据到部署）
下面是一个典型工作流（抽象流程）：

1) **数据采集**  
使用 `lerobot-record` 通过遥操作采集真实机器人演示数据 → 保存为 LeRobotDataset → 上传到 Hub。  

2) **训练策略**  
使用 `lerobot-train` 加载数据集 + 策略配置 → 训练模型并保存权重。  

3) **评估**  
使用 `lerobot-eval` 在仿真环境或真实机器人上评估策略。  

4) **部署**  
通过统一的 `Robot` 接口，将训练好的策略用于实时控制。  

## Dataset v3.0（重要更新）
LeRobotDataset v3.0 引入“多 episode 合并存储 + 关系元数据 + 流式读取”，显著降低文件系统压力并提升可扩展性。该格式将随 `lerobot >= 0.4.0` 正式发布。

## 常用命令（示例）
```bash
# 训练
lerobot-train --policy=act --dataset.repo_id=lerobot/aloha_mobile_cabinet

# 评估
lerobot-eval --policy.path=lerobot/pi0_libero_finetuned --env.type=libero

# 采集数据
lerobot-record --robot.type=so101_follower --teleop.type=so101_leader
```
以上命令出自官方文档与 README（参数需按你的设备与数据集调整）。

## 参考链接
见本页 `links`（官方文档、GitHub、Dataset v3）。 
