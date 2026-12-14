# LensGrid 项目约定

本目录是 LightTools 9.0 光学积分器工具。先读 [HANDOFF.md](HANDOFF.md) 了解项目状态。用中文沟通，区分用户输入、示例、解析计算、软件实测和光线追迹。

- 源码在 src，离线版由 node build.mjs 生成。修改源码后在 LensGrid 目录运行 node --test test.mjs 和 node build.mjs，检查单文件离线版的交互与下载。
- 保留 LensGrid/1 JSON 兼容性，长度使用 mm，角度使用度，保持光沿 +Z 方向传播的符号约定。
- 宏的静态检查和下载通过不代表在 LightTools 中执行成功。验证时用新的空白模型，不改已有模型。未实测的结果明确标注。
- 工作范围默认是 LensGrid，保留仓库其他笔记。GitHub 离线版与私有在线站点独立发布。
