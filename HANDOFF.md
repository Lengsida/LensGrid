# LensGrid 开发与验证说明

[使用说明](README.md) · [离线程序](LensGrid.html) · [项目约定](AGENTS.md)

## 目录与构建

- `src/index.html`、`src/style.css`、`src/icons.mjs` 和 `src/logo.svg` 提供界面和图标。
- `src/optics.mjs` 处理几何、求解和导出，`src/draw.mjs` 绘制积分器，`src/app.mjs` 管理交互，`src/macro.mjs` 生成宏。
- `src/arc.mjs` 定义组合光源，`src/apod.mjs` 解析切趾文件，`src/xenon.mjs` 负责采样、功率分配和文件生成。`src/xeplots.mjs` 和 `src/xeui.mjs` 负责预览和交互。
- `src/mirror.mjs` 求解旋转椭球面与单次反射，`src/mistep.mjs` 生成解析 STEP，`src/miplots.mjs` 和 `src/miui.mjs` 负责预览与氙灯联动。
- `src/ltmacro.mjs` 生成氙灯和椭球镜的 BASIC 宏，`src/ltpackage.mjs` 生成单文件和 ZIP，`src/ltui.mjs` 管理两个模块共用的导出设置。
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

## 两种 LightTools 宏的验证

- 用 350 条示例光线核对单文件宏中 PRINT 写出的数据与 TXT 导出逐行一致。检查切趾零值区、轴向、总功率和波长。光源使用全局坐标，导入用单位变换。
- 检查单文件、配套文件包和手动导入选项。对比镜体 STEP 时忽略生成时间。组合宏只使用一个镜体，不包含遮挡光线的参考实体。分别核对六种灯轴、焦距、顶孔与双焦点坐标。
- 网页测试无法验证 BASIC 解释器、STEP 交换模块和光线文件导入器。实机测试请记录 LT 版本、出错行、命令回显和实际创建对象。先运行 ZIP 中的短宏，再测试单文件写入。若自动导入命令不匹配，以本机手动导入已知样例时的命令记录为准。不得把自动测试当作 LT 实测。
## 接收器后处理验证

- `src/grid.mjs` 负责解码、规则网格规整、单位、评价区、截面与 CSV。`src/gridplots.mjs` 实现热图、三维投影和曲线。`src/gridui.mjs` 负责导入、选区与多组交互。离线构建使用同一组模块。
- 用 [四格数学算例](examples/receiver-math.csv) 核对 README 的结果。十字位置应能指向 (5, 10) mm，该格值为 1 W/m²。再用纯矩阵“0,1”和“2,3”两行，全宽 20 mm、全高 40 mm，首行 +Y，应得到相同结果。测试区域越界、反向坐标、全零、缺失格、禁止混用单位，以及导出文件中的来源与评价区。
- 保留默认计零。三维图可对大网格分块取均值，统计、截面和质心用原始网格。导入数据不写入本地存储。尚未使用 LightTools 9.0 实机导出的接收器表格逐项核对，兼容范围以 README 列出的文本排布为准。
