# QueryLab

**查询敏感数据，一个字节都不用上传。**

[![CI](https://github.com/While1729/querylab/actions/workflows/ci.yml/badge.svg)](https://github.com/While1729/querylab/actions/workflows/ci.yml) · [MIT License](LICENSE)
[在线体验](https://while1729.github.io/querylab/) · [English README](README.md) · [GitHub 仓库](https://github.com/While1729/querylab)

QueryLab 是一个纯浏览器端的 SQL 工作台 + 图表画板：把 `.csv` / `.tsv` / `.json` / `.ndjson` / `.sqlite` 文件拖进网页，就能用真正的 SQLite SQL 查询、画柱状/折线/散点/饼图、导出 CSV / JSON / Markdown。**没有后端、没有账号、没有统计脚本、运行时不访问任何第三方 CDN**——打包出来就是一个纯静态文件夹，可以直接扔到 GitHub Pages 免费给全世界用。

![QueryLab 首页](docs/screenshots/landing.png)

## 它解决什么问题

你手里有一份带用户手机号、订单金额、成绩单或者内部指标的文件：

- 丢进在线 CSV 工具？等于把文件上传给别人，不敢。
- 本地装 Python + pandas / DuckDB / SQLite？为了看一眼数据折腾半小时环境，不值。
- 写给同事用？总不能要求每个人都装一遍环境。

QueryLab 的答案是：**把数据库塞进浏览器**。SQLite 被编译成 WebAssembly（`sql.js`），在独立的 Web Worker 里运行；文件用浏览器的 File API 读进内存，解析、建表、SQL 计算、画图、导出全部在本机完成。关掉标签页，内存里的数据库就没了，什么都没留下。

## 30 秒上手

```bash
npm install
npm run dev
```

或者直接构建静态站点：

```bash
npm run build      # 产物在 dist/，只有静态文件
npm run preview    # 本地预览构建结果
```

打开页面后可以：

1. **导入自己的文件**：把 CSV / TSV / JSON / SQLite 拖到窗口任意位置，或点击 *Import a file*；支持一次导入多个文件。
2. **先玩示例数据**：内置 3 套开箱即用的示例，点击即加载，不需要准备任何文件：

   | 示例 | 表与行数 | 自带查询 |
   | --- | --- | --- |
   | E-commerce Orders（电商订单） | `orders` 240 行、`products` 12 行 | 月度营收趋势、按地区营收、渠道占比、畅销商品排行 |
   | GitHub OSS Metrics（开源指标） | `repos` 24 行、`weekly_activity` 288 行 | 每周 Star 增长、Top 10 仓库、语言分布、各仓库 PR 合并率 |
   | Student Scores（学生成绩） | `students` 48 行、`scores` 240 行 | 各科平均分、班级均分、等级分布、学习时长与成绩散点图 |

3. **写 SQL**：`Ctrl/⌘ + Enter` 运行，支持一次执行多条语句；出错会在编辑器里标红对应行并显示行号。
4. **切表格 / 切图表**：结果区一键切到柱状图、折线图、散点图或环形饼图，X/Y 轴自由选列；系统会按列类型推荐一个合适的初始图。
5. **导出**：当前结果一键下载为 CSV（带 UTF-8 BOM，Excel 直接打开不乱码）、JSON 或 Markdown 报表（包含 SQL 与元信息）。

## 隐私边界：什么会离开你的电脑？

**只有页面本身的静态资源请求（HTML / JS / CSS / WASM），没有别的。**

| 内容 | 存放位置 | 是否离开浏览器 |
| --- | --- | --- |
| 导入的 CSV / JSON / SQLite 文件 | Web Worker 内存里的 SQLite 数据库 | 否 |
| SQL 语句与查询结果 | Worker 内存 → 页面渲染 | 否 |
| 查询历史（最近 60 条）与收藏（最多 50 条） | 当前浏览器的 `localStorage` | 否 |
| 分析埋点、遥测、第三方字体、CDN 脚本 | 不存在 | 无 |

数据流示意：

```mermaid
flowchart LR
  A["本地文件 CSV / TSV / JSON / SQLite"] -->|"File API 读取"| B["页面主线程（UI）"]
  B -->|"原始字节 postMessage"| C["Web Worker"]
  C -->|"解析、类型推断、建表"| D[("内存 SQLite · sql.js WASM")]
  D -->|"查询结果集"| C
  C -->|"结构化结果"| B
  B --> E["分页表格 / SVG 图表 / CSV·JSON·Markdown 导出"]
  B -.->|"只存 SQL 文本，不存数据"| F[("localStorage 历史与收藏")]
```

想自己验证？按 F12 打开开发者工具 → Network 面板，清空记录，然后导入一个大文件并运行几条 SQL：除了页面加载时的静态文件（`sql-wasm.wasm` 也来自同源 `dist/`），不会出现任何上传请求。断网后页面照样能算。

> 部署在 GitHub Pages 时，GitHub 会像任何静态网站主机一样看到对 HTML/JS/WASM 的普通请求——你的文件内容不在这些请求里。

## 为什么选 sql.js（SQLite WASM）而不是 DuckDB-WASM？

这是有意的工程取舍，不是"没做完"：

- **单个 WASM 文件、离线稳妥**：`sql.js` 只依赖一份约 0.7 MB 的 `sql-wasm.wasm`，构建时从 `node_modules` 复制到 `public/`，部署时随站点同源分发。不需要配置 COOP/COEP 跨源隔离，不依赖 CDN，也不存在多线程 Worker 在某些静态托管上加载失败的问题。
- **SQL 方言够用且可预期**：CTE、窗口函数、`JOIN`、视图、索引、触发器都是 SQLite 3 的原生能力；浏览器里跑的和你本地 `sqlite3` 看到的结果一致。当然，如果你要分析十亿行 Parquet 做 OLAP，DuckDB 更合适——那也不是 QueryLab 的目标场景。
- **测试能在 Node 里直接跑**：同一套 `SqlEngine` 既被浏览器 Worker 使用，也被 Vitest 直接调用，不必 mock 浏览器环境就能测多语句事务回滚、SQLite 文件导入导出和 BLOB 规整化。
- **主线程不卡**：解析、建表、执行、截断全部放在 `db.worker.ts` 里，UI 线程只负责渲染。

## 功能清单

### 导入与类型推断

- 拖拽到窗口任意位置（有全屏拖放提示层）或点击选择文件；支持一次选多个文件导入同一个工作区。
- 支持格式：`.csv`、`.tsv`、`.tab`、`.json`、`.ndjson`、`.jsonl`、`.sqlite`、`.sqlite3`、`.db`；单文件上限 100 MB，空文件会给出明确报错。
- **CSV/TSV**：RFC 4180 引号转义、字段内换行、UTF-8 BOM、CRLF/LF、自动识别分号分隔、短行补空、多余字段自动生成列名、重复/空白表头自动去重。
- **JSON**：对象数组（跨行合并键）、对象套数组（拆成多张表）、单个对象、基本类型数组、混合数组、以及自动回退到 NDJSON。
- **SQLite 数据库**：直接按二进制反序列化，保留表、数据、视图、索引和触发器；不是只支持导出 SQL 文本。
- **列类型推断**：逐列扫描，识别 `INTEGER` / `REAL` / `BOOLEAN` / `DATE` / `DATETIME` / `TEXT`。像 `00742` 这种前导零编号、超出 JS 安全整数范围的大整数会保守地保留为 `TEXT`；不存在的日期（如 2 月 30 日）不会被误判为日期；有类型的列里空值变成 `NULL`，纯文本列保留空字符串。
- **Schema Explorer**：展示每张表的表名、行数、列名和类型；可以一键预览前 100 行、删除单张表或重置整个工作区。移动端自动收进侧滑抽屉。

### SQL 编辑器

- 基于 CodeMirror 6：SQLite 语法高亮、**按当前 Schema 补全表名和列名**、括号匹配与自动闭合、行号、当前行高亮、自动换行。
- `Ctrl/⌘ + Enter` 运行整个脚本；多条语句依次执行，每条返回行的语句都有独立结果标签页和独立耗时。
- **错误行定位**：语法错误、表名/列名不存在等错误会定位到具体行，编辑器里给那一行加红色底纹并自动滚动到可见位置，错误卡片同时显示行号。
- **写操作批量原子性**：多语句脚本里如果包含写入且中途失败，整个批次回滚，不会留下半截修改。
- **历史与收藏**：自动记录最近 60 次运行（SQL、成功/失败、耗时、行数）；最多收藏 50 条常用 SQL。历史只保存在本机 `localStorage`，点击即可载入编辑器（不会自动执行），也可一键清空。

### 结果、图表与导出

- **分页表格**：每页 50 / 100 / 250 行可选，表头吸顶、列类型圆点提示、数字右对齐、`NULL` 单独标记；单条语句最多返回 50,000 行，超出会截断并明确提示。
- **四种图表**，全部是手写响应式 SVG，不引图表库：
  - 柱状图：适合分类对比；
  - 折线图：X 轴为时间/有序维度时自动推荐；
  - 散点图：X、Y 都是数值时自动推荐；
  - 环形饼图：适合占比，自动合并重复标签、过滤非正值，超出切片数上限时把小切片合并为"Other"。
  - X/Y 轴可自由换列；被过滤的行数、合并的切片会在图表下方说明；鼠标悬停任意图形可看数值提示。
- **三种导出**：
  - **CSV**：RFC 4180 转义、CRLF 换行、默认带 UTF-8 BOM；
  - **JSON**：对象数组，保留 `null`，重复列名自动加后缀去重；
  - **Markdown 报告**：标题、生成时间、SQL 代码块、对齐的 Markdown 表格、截断说明，单元格内容会安全转义。

### 界面与可访问性

- 首页直接给出产品 Demo 预览和 3 个示例入口；工作台顶部可切换示例、重置、打开历史抽屉。
- 桌面端左侧固定 Schema 栏，窄屏自动变成抽屉；手机宽度（390px）下首页、工作台、图表均可正常使用。
- 引擎启动有加载态，加载失败有带"重试"按钮的错误页；导入/导出/复制等操作有 Toast 提示。

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl + Enter` / `⌘ + Enter` | 运行编辑器里的 SQL |
| `Tab` | 在编辑器内缩进（先按 `Esc` 再按 `Tab` 可跳出编辑器） |
| `Escape` | 关闭历史抽屉，或收起自动补全弹窗 |

## 部署到 GitHub Pages

仓库自带 `.github/workflows/ci.yml`，推送到 `main` 后会自动完成：安装依赖 → 类型检查 → Vitest 单测 → 生产构建 → Playwright E2E → 部署 `dist/` 到 GitHub Pages。

操作步骤：

1. 在 GitHub 新建仓库，把本项目推到 `main` 分支。
2. 进入仓库 **Settings → Pages → Build and deployment**，把 **Source** 选为 **GitHub Actions**。
3. 再次推送 `main`，或在 **Actions** 页手动运行 workflow。`verify` 任务全绿后，`deploy` 任务会把站点发布到 `https://<用户名>.github.io/<仓库名>/`。

**不需要改 base 路径**：`vite.config.ts` 里 `base` 默认是 `'./'`（相对路径），所以同一份 `dist/` 放在项目子路径、自定义域名根目录或任意静态目录都能直接用。E2E 测试里专门有一个用例把生产包挂在 `/querylab/` 子路径下验证 Worker 和 WASM 能正常加载。当然也可以用 `VITE_BASE=/你的路径/ npm run build` 强制指定绝对路径。

不用 GitHub Pages 的话，把 `dist/` 整个目录丢给 Netlify、Cloudflare Pages、Vercel 或者任何静态服务器都可以。

## 本地开发与验证

环境要求：**Node.js ≥ 20.19**、npm。

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器 |
| `npm run build` | 复制 WASM 并构建静态站点到 `dist/` |
| `npm run preview` | 预览 `dist/` |
| `npm run typecheck` | `tsc --noEmit` 类型检查 |
| `npm test` | 运行 Vitest 单测 |
| `npm run test:e2e` | 先构建再跑 Playwright E2E |
| `npm run verify` | 类型检查 + 单测 + E2E 一条龙 |
| `node scripts/capture-screenshots.mjs` | 重新生成 `docs/screenshots/` 里的截图（必要时自动启动预览服务器） |

当前验证覆盖：

- **类型检查**：`tsc --noEmit` 通过。
- **Vitest 单测（7 个文件 / 63 项）**：CSV/TSV 解析与边界（BOM、CRLF、引号内换行、未闭合引号、空文件、重复表头等）、JSON/NDJSON 解析、类型推断、多语句拆分与错误行定位、SQL 引擎（多语句、5 万行截断、失败批量回滚、SQLite 导入导出、BLOB 处理、Unicode 标识符）、CSV/JSON/Markdown 导出格式、图表数据预处理与坐标轴刻度、3 套示例数据及全部预设查询。
- **Playwright E2E（9 个场景，真实 Chromium + 生产构建）**：首页与示例入口；电商示例跑预设、切 4 种图表、换 X/Y 轴、导出三种格式；多语句执行、`Ctrl+Enter`、错误行高亮、历史与收藏；导入 CSV + JSON（含带逗号的引号字段、转义引号、`NULL`、UTF-8 姓名）并翻页 240 行；导入二进制 SQLite；切换示例不残留旧表；窗口级拖拽上传；移动端视口与侧边栏抽屉；`/querylab/` 子路径部署。

## 目录结构

```
querylab/
├─ .github/workflows/ci.yml     # CI：类型检查、单测、构建、E2E、Pages 部署
├─ docs/screenshots/            # README 截图
├─ e2e/                         # Playwright 用例、fixtures、子路径静态服务器
├─ public/                      # favicon.svg 与复制进来的 sql-wasm.wasm
├─ scripts/
│  ├─ copy-wasm.mjs             # 把 sql.js 的 WASM 复制到 public/ 和 dist/
│  └─ capture-screenshots.mjs   # 自动截图脚本
├─ src/
│  ├─ components/               # 首页、顶栏、侧栏、SQL 编辑器、结果面板、图表等
│  ├─ data/samples.ts           # 3 套示例数据与预设 SQL
│  ├─ hooks/                    # 响应式宽度 Hook
│  ├─ lib/                      # 解析、类型推断、SQL 引擎/客户端、图表数据、导出、历史
│  │  └─ __tests__/             # Vitest 单测
│  ├─ worker/db.worker.ts       # SQLite WASM Worker 与 RPC
│  └─ App.tsx                   # 应用状态与调度
├─ index.html
├─ LICENSE                      # MIT
├─ README.md                    # 英文说明
├─ README_zh.md                 # 本文件
└─ vite.config.ts / tailwind.config.js / playwright.config.ts / …
```

## 常见问题（FAQ）

**导入的数据会被保存到磁盘吗？**
不会。导入的文件只存在于当前标签页的内存里，刷新或关闭页面就消失。持久化到 `localStorage` 的只有 SQL 文本形式的历史记录和收藏（最多 60 + 50 条），在历史抽屉里点 *Clear* 即可清除。

**为什么不直接做成 PWA，离线打开？**
目前没有注册 Service Worker。页面首次从服务器加载后就不再发请求，断网继续用没问题；但如果你希望"断网也能从桌面图标打开页面"，需要自行加一层 Service Worker 预缓存 `dist/`（欢迎 PR）。

**100 MB 文件上限和 5 万行结果上限在哪改？**
文件上限在 `src/App.tsx` 的 `MAX_FILE_BYTES`；单条语句结果行数上限在 `src/lib/sqlEngine.ts` 的 `DEFAULT_MAX_ROWS`。注意浏览器内存有限，上限调太大可能把标签页撑崩。

**支持中文列名和中文数据吗？**
支持。SQLite 标识符用双引号包裹，单测覆盖了带空格和 Unicode 的表名/列名；CSV 导出默认带 UTF-8 BOM，Excel 打开中文不乱码。

**它和 DB Browser for SQLite / Datasette 有什么区别？**
DB Browser 是桌面软件，Datasette 需要 Python 后端和服务器；QueryLab 是纯静态网页，零安装、零后端，打开浏览器就能用，适合分享给不懂命令行的同事，也适合直接部署成公开工具站。

**SQL 方言有什么限制？**
就是 SQLite 3（`sql.js` 1.17）。不支持 PostgreSQL 的 `ILIKE`、`generate_series` 等扩展语法；SQLite 的 `strftime`、窗口函数、CTE 都能用。

## 截图

| 工作台 · 表格视图 | 工作台 · 图表视图 |
| --- | --- |
| ![表格视图](docs/screenshots/workbench-table.png) | ![图表视图](docs/screenshots/workbench-chart.png) |

| 历史与收藏 | 移动端 |
| --- | --- |
| ![历史抽屉](docs/screenshots/history-drawer.png) | ![移动端首页](docs/screenshots/landing-mobile.png) |

## 技术栈

React 19 · TypeScript 5.9 · Vite 7 · Tailwind CSS 3.4 · sql.js 1.17（SQLite WebAssembly，本地打包）· CodeMirror 6 · lucide-react · 手写 SVG 图表 · Vitest · Playwright · GitHub Actions。

## 参与贡献

欢迎提 Issue 和 PR。提交前请跑一遍 `npm run verify`；新增解析、引擎、导出或图表逻辑时请同步补 Vitest 单测。如果改动影响界面外观，请用 `node scripts/capture-screenshots.mjs` 更新截图。

## 许可证

[MIT](LICENSE) © 2026 QueryLab contributors