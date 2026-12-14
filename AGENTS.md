# LensGrid 项目约定

后续开发统一使用本仓库 Lengsida/LensGrid，默认分支为 main。开始前阅读 [开发与验证说明](HANDOFF.md)。

- 修改 src 下的源码，在仓库根目录运行 `node --test test.mjs` 和 `node build.mjs`，同步提交更新后的 LensGrid.html，检查离线交互与文件下载。
- 保持 LensGrid/1、LensGrid/Xenon/1 参数兼容。长度用 mm，角度用度，波长用 nm。光线文件中的起点坐标单独换算为 μm。
- 区分用户输入、示例值、一阶计算、发射光线和实际光线追迹。未实机验证的功能应明确说明。
- 公开提交只包含项目源码、构建产物、公开说明和可复现示例。不要提交个人笔记、账户信息、访问凭据或本机路径。
