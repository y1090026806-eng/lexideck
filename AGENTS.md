# AGENTS.md — 试题工坊（原 LexiDeck）工程宪法

本文件是项目蓝图（用户提供的 `lexideck.md`，亦以 `LEXIDECK_BLUEPRINT.md` 指代）第 2 节工程红线的仓库内同步版本，对在本仓库工作的所有人与自动化 Agent 具有强制约束力。架构事实以蓝图为准；若本文件与蓝图冲突，以蓝图为准并立即修正本文件。

## 1. 项目定位

试题工坊（原代号 LexiDeck）是面向一线中学英语教师的 Local-First（本地优先）讲评与长期学情记忆工作台：

- 零服务器运维、零强制 API 费用，断网教室可用。
- 双轨 AI 录入：免费粘贴轨（默认）+ BYOK OpenAI 兼容 API 直连（可选）。
- 长期记忆与统计：按班级沉淀卡壳词、熟题错题、长难句与批注，讲新练习时自动提示旧词/旧考点复现。
- 音文分离：音频等大文件存入 `media_assets`，题目数据只存 `audioAssetId`，严禁把音频 Base64 写入题目 JSON。

## 2. 锁定技术栈

- 构建与框架：Vite 5+、React 18+、TypeScript（`strict: true`、`noUncheckedIndexedAccess: true`）
- 样式与图标：Tailwind CSS 3+、`lucide-react`（全部本地打包，**严禁引入任何外部在线字体 CDN 或图标 CDN**）
- 状态与校验：`zustand`（轻量 UI 状态）、`zod`（一切外部输入、AI 输出、导入数据必须过 Zod 校验）
- 本地存储与文件：`dexie`（IndexedDB）、`jszip`（整库备份，Task 09 启用）、`pdfjs-dist`（纯前端 PDF 解析，Task 08 启用）
- 测试：`vitest` + `fake-indexeddb` + `@testing-library/react`

依赖如需新增，必须先确认蓝图任务确实需要；不得引入在线 CDN 资源、远程字体或运行时外部服务依赖（BYOK 用户自填端点除外）。

## 3. 必须存在的脚本

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "build": "vite build"
  }
}
```

## 4. 不可违反的 6 条防屎山红线

1. **单文件代码行数红线**：生产 `.ts` / `.tsx` 文件上限 **≤ 450 行**（合理聚拢，不再为压行数把简单逻辑拆成十几个碎文件）；**测试文件取消行数上限**。
2. **数据访问与网络请求收口**：React UI 组件严禁直接调用 `Dexie` 实例或 `fetch`，必须全部通过 `src/core/storage/` 和 `src/core/services/`。
3. **题型插件化硬隔离**：所有题型组件放在 `src/blocks/<block-type>/` 下并通过 `src/core/registry/` 注册；主讲评台严禁写 `if/else` 或 `switch` 硬编码题型渲染。
4. **全局基础设施唯一单例**：
   - 点词查义全局仅允许使用 `src/shared/word-engine/`，严禁任何题型私自实现弹窗或独立词典。
   - 正文批注全局仅允许使用 `src/shared/annotation/`，必须锚定到 `blockId + paragraphId + 字符偏移量`，**严禁使用 `position: fixed` 全屏 Canvas 作为正文批注层**。
5. **严禁 Mock 假功能**：未配置 API Key 时必须明确提示配置或引导使用免费粘贴轨；严禁用 `setTimeout` 伪造“正在解析试卷”进度条或返回假解析结果。
6. **数据版本向前兼容**：所有持久化对象必须携带 `schemaVersion`，任何结构变更必须同步更新 `src/core/schema/migrations.ts` 并补充迁移单测。

## 5. 四层目录与依赖方向

```text
src/
├── core/       # 内核层：纯 TypeScript，不依赖 React；schema / storage / registry / services
├── shared/     # 共享课堂引擎：word-engine / annotation / spotlight / audio-player / sentence-stripper
├── blocks/     # 题型积木：互相零依赖，经 core/registry 注册
├── pages/      # 页面壳层：仅布局组装与路由
└── app/        # 入口、全局 UI Store、路由、Print CSS
```

允许的依赖方向：`app → pages → blocks/shared → core`。`core/` 不得反向依赖 React 组件或 `pages/`；`blocks/` 之间不得互相导入；`shared/` 不得导入具体题型。

`src/core/schema/` 是唯一类型事实来源。不要在 UI 或存储层私自复制、改写或放宽 Schema 类型。

## 6. Schema 与迁移纪律

- `CURRENT_SCHEMA_VERSION` 定义在 `src/core/schema/common.ts`。
- `Material`、`ClassProfile`、`MemoryEvent`、`MediaAsset` 均携带 `schemaVersion`。
- `media_assets` 与用于 seed 幂等标记的 `meta` 表是 Task 02 的附加存储（不改变蓝图四张业务表的契约）；`meta` 标记同样带 `schemaVersion`。
- 结构变更时必须：提升版本号 → 在 `MIGRATIONS` 中补充 `from → to` 迁移步骤 → 添加迁移单测 → 保证旧数据可升级。
- 迁移函数必须纯函数式、不可变，不得静默丢弃字段；不支持降级或未知未来版本。
- 一切 AI 输出、粘贴 JSON、`.zip` 导入数据、用户批量输入在进入业务层前必须经过 Zod 校验或修复后校验。

## 7. 每个 Task 的强制验收闭环

每完成一个 Task，必须依次运行以下 3 条命令且全部退出码为 `0`：

```bash
npm run typecheck && npm run test && npm run build
```

验收要求：

- 不得通过 `skip`、`todo`、注释测试、降低断言强度来“通过”验收。
- 不得将类型检查改为 `any`、`@ts-ignore`、`@ts-expect-error` 来掩盖错误（确需抑制时必须有书面理由，且不得用于核心契约）。
- 新增/修改的核心逻辑必须有对应单测；测试失败必须修复根因。
- 每完成一个 Task，汇报：完成内容、文件清单、3 条验收命令的真实结果、已知限制与下一 Task。
- 当前 Task 未通过闭环前，不进入下一 Task。
- 调试期只跑定向测试；最终交付前再运行**唯一一次** `npm run typecheck && npm run test && npm run build`（见第 10 节）。

## 8. 任务顺序（蓝图第 7 节）

- v0.1：Task 01 脚手架/Schema → Task 02 存储适配层与种子 → Task 03 查词引擎与离线词库 → Task 04 注册中心与聚光灯/翻页笔 → Task 05 核心 4 大题型 → Task 06 免费轨导入台/资料库/讲评台
- v0.2：Task 07 听力 → Task 08 BYOK 与 PDF → Task 09 学情统计/旧词复现/备份
- v0.3：Task 10 剩余题型与批注 → Task 11 A4 复盘讲义与早读微测

具体交付物与接口契约以蓝图第 4–8 节为准。

## 9. UI/UX 与课堂约束

- 课堂默认“纯净上课态”：隐藏导入、统计、编辑、配置控件；仅保留蓝图 6.3 规定的极简顶栏。
- 备课态才展开快校、得分率粘贴、音频标界与旧词复现侧栏。
- 点词查义必须走三级优先级：`material.contextVocab` → `core-dict.json` → 诚实回退提示。
- 聚光灯必须基于段落锚点与透明度暗化实现；正文批注必须锚定 `blockId + paragraphId + 字符偏移`，滚屏不漂移。
- 所有外部输入、AI 输出、导入数据必须经过 Zod；所有持久化数据必须经过存储适配层。
- 禁止伪造进度、假解析结果、假统计；未配置 API Key 时明确提示配置或引导免费轨道。
- 题型插件基准：`src/core/registry/block-plugin.ts` 中 `BlockPlugin<T>` 的 `getStepTargets` / `TeachView` / `QuickEditView` / `PrintView` 契约，以及 SpotlightParagraph 的 `opacity-35` 暗化与锚点 `<mark>` 渲染，是 Task 04 验收确认的当前事实标准（早期蓝图 §5.3 伪代码如与此冲突，以该契约为准）。

## 10. 轻量高效单兵模式（自 Task 08 起生效）

1. **单 Agent 直接闭环**：严禁派生独立审计子 Agent、严禁多轮复核交接、严禁编写临时对抗探针脚本、严禁做全仓 SHA256 哈希比对或全仓文件行数大盘点。
2. **放宽行数红线**：生产 `.ts` / `.tsx` 文件上限 **≤ 450 行**（合理聚拢，不再为压行数把简单逻辑拆成十几个碎文件）；**测试文件取消行数上限**。
3. **精准核心测试**：每个 Task 新增测试严格控制在 **2–3 个测试文件（总计 10–25 个高价值用例）**，只测核心纯逻辑与 1 条主链路；调试期只跑定向测试（`npx vitest run <新模块路径>`），最终交付前再运行**唯一一次** `npm run typecheck && npm run test && npm run build`；不得通过 skip/todo/注释测试或降低断言强度来“通过”验收。
4. **上下文节食**：**禁止读取或搜索** `core-dict.json`、`dict-chunks/`、`dist/`、`package-lock.json` 以及与当前任务无关的 `src/blocks/` 目录。
5. **精简汇报**：最终汇报控制在 20 行以内（仅列变更文件、三条验收命令结果、关键限制），不要写长篇审计报告。
6. **保留核心质量底线**：零 `any`、零 `@ts-ignore`、零外链 CDN、零 Mock 假进度条、UI 不直连 Dexie、`src/core/schema/` 与 `src/core/storage/` 保持冻结。
