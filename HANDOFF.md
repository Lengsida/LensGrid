# LensGrid 开发与验证说明

[使用说明](README.md) · [离线程序](LensGrid.html) · [项目约定](AGENTS.md)

## 目录与构建

- `src/index.html`、`src/style.css`、`src/icons.mjs` 和 `src/logo.svg` 提供界面和图标。
- `src/optics.mjs` 处理几何、求解和导出，`src/draw.mjs` 绘制积分器，`src/app.mjs` 管理交互，`src/macro.mjs` 生成宏。
- `src/arc.mjs` 定义组合光源，`src/apod.mjs` 解析切趾文件，`src/xenon.mjs` 负责采样、功率分配和文件生成。`src/xeplots.mjs` 和 `src/xeui.mjs` 负责预览和交互。
- `src/mirror.mjs` 求解旋转椭球面与单次反射，`src/mistep.mjs` 生成解析 STEP，`src/miplots.mjs` 和 `src/miui.mjs` 负责预览与氙灯联动。
- `src/review.mjs` 根据当前参数和求解结果生成分析摘要，`src/reviewui.mjs` 管理问题、预览、复制、TXT 和可选的只读授权。
- 使用 Node.js 22 或更高版本，在仓库根目录执行 `node --test test.mjs`，再执行 `node build.mjs`。无需安装额外依赖。用浏览器打开生成的 LensGrid.html，确认计算、预览和导出正常。

## 积分器验证

[默认设计](examples/hex19.json) 为 19 个六边形单元，单元对边距 5.4 mm，间隙 0.1 mm。默认母透镜前半径 10.8 mm、后表面为平面、中心厚度 2 mm、折射率 1.5。近轴计算的有效焦距为 21.6 mm，相对孔径为 1∶4。

[带偏移的设计](examples/hex19-position.json) 使用全局前顶点 (10, −5, 600) mm，转角 90°。先绕局部原点旋转，再整体平移。2 号单元的前顶点应为 (10, 0.5, 600) mm，后顶点 Z 为 602 mm。平移不应改变焦距。

在 LightTools 9.0 的毫米制空白模型中先检查 [母透镜宏](examples/mother.ltb)，再用另一个空白模型检查 [阵列宏](examples/hex19.ltb)。核对曲面朝向、边缘厚度、实体数量与位置。材料按本机库指定，单一折射率无法唯一确定材料。

## 氙灯验证

组合模型以阴极点定位，正向指向阳极，0° 指向阴极。单体模型以发光区中心定位，0° 沿灯轴。切换模型时检查坐标基准。每个非零功率分量至少分配一条光线，光线权重之和为 1。

用 [双柱一球样例](examples/xenon-composite-350.json) 生成光线，和 [350 条参考光线](examples/xenon-composite-350.txt) 核对。另有 [单体模型参数](examples/xenon-normalized-100.json) 和 [100 条参考光线](examples/xenon-normalized-100.txt)。在空白工程中核对导入单位、方向余弦和总功率。

自动测试用于检查计算与文件生成。LightTools 9.0 实际执行仍待验证，项目未提供完整系统追迹结果。

## 椭球反射镜验证

组合数据使用 `LensGrid/Mirror/1` 并内嵌 `LensGrid/Xenon/1`。导入时由两组输入重建几何。沿局部灯轴 w，左端面中心 = F₁，V = F₁ − f₁ w，F₂ = F₁ + (f₂ − f₁) w。球心偏移只对阴极斑生效。

长半轴 a = (f₁ + f₂)/2，短半轴 b = √(f₁ f₂)，半焦距 c = (f₂ − f₁)/2，顶点半径 R = b²/a，K = −(c/a)²。近顶点支满足 r² = 2Rz − (1 + K)z²。z 以 V 起算。光线求交用 F₁ 局部坐标，先加 f₁ 再代入面型，剔除背支、顶孔与口径外命中。焦面统计仅计一次理想反射。

复核 [样例装配](examples/ellipsoid-assembly.step) 时可用 CAD 读取 STEP。预期有四个独立实体。两个圆柱在 Z = 0 的端面中心与 F₁ 重合，大、小圆柱另一端分别在 Z = 6、3.5 mm，球心在 Z = 0.7 mm。镜体体积为 π(D² − d²)t/4。在六种灯轴下分别测试顶孔 45 和 0 mm，并核实随动关系。光源参考实体相互重叠，请保持独立。

## ChatGPT 分析验证

- 逐一打开三个模块和“全部模块”检查预览。改动焦距、光源坐标或导入曲线后重新打开面板，确认摘要更新。无效模型要显示校验信息，不能复用上次有效值。单体氙灯与反射镜组合副本需区分。
- 只选取显示在预览中的必要数据。禁用自动提交，不把参数放入网页链接。检查复制内容与预览一致，检查 TXT 编码、空问题禁用操作和手动复制途径。
- 支持 WebMCP 的宿主可以注册只读的 `read_lensgrid_review`。用空对象调用，确认授权前拒绝、授权后只返回当前预览、改问题或切换范围或关窗后拒绝。工具不接受模型参数。宿主不提供该接口时隐藏读取选项，复制和 TXT 功能继续可用。
