# dsh-ayanami-skin · 改动清单与图片清单

基于参考仓库 `dsh-eva-mari-skin`（真希波 EVA 装甲 HUD 皮肤）完整复刻，改为**绫波丽（Ayanami Rei）**主题，并按需求**移除了开场（开机）动画**、**将背景图统一替换为工作区提供的绫波丽图片**。

**复刻原则**：代码结构、文件目录、插件配置、交互逻辑、CSS 结构、动画时序、DOM 约束全部沿用原仓库；只替换素材、配色、文字、命名，并移除开机动画。插件命名与 DSH 插件规范（`dsh.bundle.patch` / `dsh.client` / `cordis.patch.yml`）保持完整，可正常加载运行。

---

## 2026-12-26 · 发布前文件规范化

- 根目录原始素材（`7662769423358821093_*.jpg`、`7710621810895169423_*.jpg`、`.miora`）与未使用的旧素材 / 旧主题截图（`assets/4.png`、`preview-*.png`、旧 `screenshot-*.jpg`）已移出仓库，归档到项目外本地备份目录。
- `assets/screenshot-1~3.jpg` 换成按绫波丽皮肤实际渲染的界面截图（新会话 HUD 横幅 / 插件页 / 插件详情页），`screenshots.json` 同步为 3 张。
- `package.json`：修正 description（移除已不存在的开机视频描述）；`files` 补充 `LICENSE`、`CHANGELOG.md`。
- `LICENSE`：版权人改为 `SorenLorn`，素材清单移除已删除的 `boot.webm` / `boot.mp4`。
- `CHANGES.md` 更名为 `CHANGELOG.md`；清理 `lib/index.js` / `lib/client.js` / `skin.css` 中残留的开机视频注释与无用 MIME 类型（webm/mp4/vtt）。

---

## 一、本次需求改动

### 1. 开场动画去除

原插件首次加载时全屏播放 `boot.webm` / `boot.mp4` 开机视频，播完再起跑入场。本次**整体移除**：

- 删除素材 `assets/boot.webm`、`assets/boot.mp4`。
- `lib/client.js`：删除视频创建 / 播放 / 退场 / 清理全部逻辑（`createVideo` / `startBoot` / `finishBoot` / `disposeVideo` / `scheduleGo` 等）及相关状态、定时器、变量；`apply()` 改为**直接进入顺序入场**（`armEnter()` + `fireGo()`），系统开启「减少动效」时跳过入场。
- `skin.css`：删除 §8.1 开机视频覆盖层（`video.dsh-ayanami-boot-video` / `.is-handoff` / `.is-fading` / `.is-gone`）、开机冻结与锁滚动规则、§19.7 视频层硬保护；删除 §1 的 `--ayanami-boot-fade` / `--ayanami-boot-curve` / `--ayanami-boot-hold`；简化 §8.6 标题条（移除开场黑场阶段 ② / ②b / ③b / ③c 及 `--ayanami-caption-boot` / `--ayanami-caption-symbol-boot`）。
- **保留**顺序入场动画（`@keyframes ayanami-enter` 等）与全部交互逻辑。移除后，本插件**不再创建任何 DOM 元素**。

### 2. 背景图统一替换为工作区图片

工作区提供的绫波丽图片已拷入 `assets/` 作为背景（文件名与代码引用同步调整）：

| 素材 | 来源（工作区） | 尺寸 | 用途 |
|---|---|---|---|
| `assets/bg.jpg` | `7710621810895169423_02.jpg` | 3840×2160 | 全局主背景 |
| `assets/3.jpg` | `7710621810895169423_03.jpg` | 3840×2160 | 工作页（插件 / 自动化）背景 |
| `assets/5.jpg` | 「绫波零：WILLE作战控制台.png」（用户提供） | 1817×866 | 新会话页顶部 HUD 横幅（§20，等比 82%，aspect-ratio 已按新图调整为 1817/866） |

- 原 `3.png` / `5.png` 已删除，`skin.css` 与 `lib/client.js` 中的 `url(...)` / 预热地址同步改为 `3.jpg` / `5.jpg`。
- §20 横幅盒布局（`width` / `max-width` / `clip-path`）保持不变；`aspect-ratio` 已按新图比例调整为 `1817 / 866`，背景渲染用 `background-size: cover` + 居中，整图不拉伸、不变形。
- 其余未使用的原始素材（`7662769423358821093_01.jpg`、`7662769423358821093_02.jpg`、`7710621810895169423_01.jpg` 等）不属于插件内容，已移出仓库并归档到项目外本地备份目录。

### 3. 主题配色改为绫波丽

整体为冷蓝、浅灰、白，低饱和、干净清冷，无高饱和艳色。详见下方「三、CSS 色值改动清单」。

---

## 二、文件级改动清单

| 文件 | 改动内容 |
|---|---|
| `package.json` | `name` → `dsh-ayanami-skin`；`description` → 绫波丽；`keywords` 的 `mari` → `ayanami`；`repository` / `homepage` / `bugs` URL 同步改名。`dsh.bundle.patch`、`dsh.client`、`exports`、`files` 结构不变。 |
| `cordis.patch.yml` | 激活清单 `id: ayanami-skin`、`name: dsh-ayanami-skin`（市场加载依据，仅改名）。 |
| `lib/index.js` | `PACKAGE_ID`、`ASSET_PREFIX`（`/ayanami-skin`）改名；静态路由、`index-inject` 注入逻辑不变；MIME 注释改为中性表述（路由仍支持 webm/mp4）。 |
| `lib/client.js` | 标识符改名；**移除全部开机视频逻辑**，改为直接顺序入场；标题条硬编码色值、遮罩回退色同步为冷蓝；预热地址改为 `3.jpg` / `5.jpg`。侧栏镜像、页面分流、`::backdrop` 遮罩等逻辑不变。 |
| `skin.css` | 变量前缀 `--mari-*` → `--ayanami-*`、`--u8-*` → `--u0-*`；作用域 `data-dsh-skin="ayanami"`；`@keyframes` 改名；**全部配色**转冷蓝低饱和；展示文案替换；**移除开机视频相关 CSS**；背景引用改 `3.jpg` / `5.jpg`。选择器、布局、入场动画、伪元素结构不变。 |
| `README.md` | 全文主题文案改为绫波丽，移除开机动画章节，更新文件结构与背景说明。 |
| `assets/*` | **已用工作区绫波丽图片替换**（见上表）；删除 `boot.webm` / `boot.mp4` / `3.png` / `5.png`。 |
| `screenshots.json` | 路径不变（截图图可按需替换）。 |

---

## 三、CSS 色值改动清单

### 转换规则（统一、确定性）

对原配色做 HSL 色相压缩，**只动色相与饱和度，明度与透明度完全保留**：

- **色相**：所有彩色（粉 / 玫红 / 洋红 / 紫 / 橙 / 琥珀 / 青等）统一映射到冷蓝色相带 **210°–216°**。
- **饱和度**：`新饱和度 = clamp(原饱和度 × 0.5, 5%, 26%)`，实现「低饱和、干净清冷、无艳色」。
- **中性色**（纯白 / 纯黑 / 灰，饱和度 < 5%）**保持不变**，保证白底、灰字不偏色。
- 原「霓虹光晕」因饱和度大幅下降，自然变为柔和冷蓝描边，不再花哨。

### 关键色值映射（锚点）

| 用途 | 原 mari 值 | 新 ayanami 值 |
|---|---|---|
| 主描边 / 选中态 `--ayanami-neon` | `#FF5C93`（玫红） | `#98ADC3`（冷蓝） |
| 强调 / 警示 `--ayanami-neon-hot` | `#FF3B5C`（亮红） | `#849DB6` |
| 次级文字 / 弱描边 `--ayanami-neon-soft` | `#FFB3CE`（淡粉） | `#CFD9E3`（淡蓝） |
| HUD 角标 `--ayanami-amber` | `#FFA24D`（橙） | `#8FA6BD`（冰蓝） |
| 状态点 `--ayanami-cyan` | `#7FE3CF`（薄荷） | `#9DAEC5` |
| 背景兜底 `--ayanami-bg-fallback` | `#F1C9D8`（浅粉） | `#D4DDE6`（浅灰蓝） |
| 深色主题底 | `#14070D`（深梅） | `#0A0D11`（近黑冷） |
| 主文字 `--dsw-alias-label-primary`（浅） | `#3A1024` | `#1B252F`（深冷蓝灰） |
| 主文字（深） | `#FFE8F1` | `#F1F3F6`（近白冷） |
| 品牌主色 `--dsw-alias-brand-primary`（浅） | 高饱和粉 | `#53708E`（低饱和蓝） |
| 描边线 `--ayanami-line` | `rgba(255,92,147,.34)` | `rgba(152,173,195,.34)` |
| 标题条符号 `--ayanami-caption-symbol` | `rgba(90,26,50,.94)` | `rgba(43,58,73,.94)` |

> 全文件数百个颜色字面量均按上述规则统一转换；`skin.css` 内已无任何高饱和暖色残留（脚本核验为 0）。

### JS 侧同步色值（`lib/client.js`，原生标题条读不到 CSS 变量，需各写一份）

| 位置 | 原值 | 新值 |
|---|---|---|
| 标题条终态（浅）bg / sym | `[249,180,205]` / `[58,16,36]` | `[204,214,225]` / `[27,37,47]` |
| 标题条终态（深）bg / sym | `[26,10,18]` / `[255,232,241]` | `[14,18,22]` / `[241,243,246]` |
| `::backdrop` 回退底色 | `rgba(255,250,253,.86)` | `rgba(252,253,253,.86)` |

> 开机视频兜底色随开机动画一并移除。以上 JS 值与 `skin.css` 对应令牌已逐一对齐，改一处时记得同步另一处。

### 展示文案替换（`skin.css` `content:`）

| 原文案 | 新文案 |
|---|---|
| `PROJECT LINK // UNIT 08` | `PROJECT LINK // UNIT 00` |
| `UNIT-08 · MAKINAMI MARI` | `UNIT-00 · AYANAMI REI` |
| `08`（单元号角标） | `00` |
| `MARI'S MESSAGE` | `AYANAMI'S MESSAGE` |
| `「回線已接続，随时可以出发。」` | `「回線已接続，零号机随时可以出发。」` |

---

## 四、未改动（刻意保持原样）

- 所有选择器、`data-*` 属性依赖、`::before`/`::after` 用法、顺序入场 `@keyframes` 时序。
- 页面分流、侧栏折叠镜像、`::backdrop` 遮罩、插件配置面 containment 等交互逻辑。
- 不新增常驻 DOM、不碰 React 树、不注册插槽的硬约束（开机动画移除后，本插件**不再创建任何元素**）。
- 文件目录结构与 `package.json` 的 `dsh` 规范字段。

## 五、验证结果

- `lib/index.js`、`lib/client.js`：`node --check` 语法通过。
- `package.json`：JSON 解析通过，`dsh.bundle.patch` / `dsh.client` 结构完整。
- `skin.css`：花括号平衡；全部 `var(--ayanami-*)` / `var(--u0-*)` 引用均有定义；无 `mari` / `u8` / `真希波` / `MAKINAMI` / `boot-video` / `3.png` / `5.png` 残留；无高饱和暖色残留。
- `assets/`：`bg.jpg` / `3.jpg` 为 3840×2160，`5.jpg` 为 1817×866（WILLE 作战控制台图）；`boot.webm` / `boot.mp4` / `3.png` / `5.png` 已删除。

## 六、使用说明

1. 直接将本目录作为插件安装：`npx @deepseek-ai/dsh plugin --profile web add ./dsh-ayanami-skin`。
2. 背景图已替换为工作区绫波丽图片，无需再替换；如需换图，覆盖 `assets/` 下同名文件即可。
3. 开场动画已移除，加载后直接进入顺序入场；系统开启「减少动态效果」时跳过入场动画。
4. 临时关闭皮肤：URL 追加 `?noskin=1`。
