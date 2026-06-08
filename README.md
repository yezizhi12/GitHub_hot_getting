# GitHub 热门项目 Notion 自动草稿

这个项目只做一件事：每次运行时抓取 GitHub Trending 周榜，生成《本周 GitHub 热门项目推荐》，并写入 Notion 数据库作为草稿。

目标 Notion 数据库：

```text
3647db4dc72f80d4a4f7fcd09f52853d
```

## 当前流程

```text
抓取 GitHub Trending 周榜
-> 选取 5 个项目
-> 生成本地 Markdown 留档
-> 写入 Notion 草稿
```

为了稳定，当前默认不生成图片，也不上传图片。这样失败点最少：不依赖 OpenAI 图片接口，不依赖外链图片，不处理 Notion 文件上传。

如果需要带图版本，可以启用 GPT Image 2 生图流程：

```text
抓取 GitHub Trending 周榜
-> 生成封面图和项目图到 assets/images/
-> 生成本地 Markdown 留档
-> 上传图片到 Notion
-> 写入 Notion 草稿
```

## Notion 字段

脚本按下面字段写入：

| 字段名 | 类型 |
|---|---|
| 标题 | Title |
| 发布周 | Date |
| 状态 | Select |
| 主题 | Multi-select |
| 项目数 | Number |
| 来源 | URL |
| 适合人群 | Multi-select |
| 发布渠道 | Multi-select |

`封面图` 字段可以保留在数据库里，但当前不会写入。

## 配置

复制配置：

```bash
cp .env.example .env
```

`.env` 里至少需要：

```env
NOTION_TOKEN=ntn_xxx
NOTION_DATABASE_ID=3647db4dc72f80d4a4f7fcd09f52853d
NOTION_VERSION=2026-03-11
NOTION_IMAGE_MODE=none
```

不要把 `NOTION_TOKEN` 发到聊天里。只放在本地 `.env`。

## 启用图片

带图流程依赖本地 `gpt-image-2` skill：

```text
/Users/yee/Documents/image2生图/.codex/skills/gpt-image-2
```

`.env` 里增加：

```env
NOTION_IMAGE_MODE=upload

IMAGE2_SKILL_DIR=/Users/yee/Documents/image2生图/.codex/skills/gpt-image-2
ENABLE_GARDEN_IMAGEGEN=1
OPENAI_API_KEY=sk_xxx
OPENAI_IMAGE_MODEL=gpt-image-2
REPORT_IMAGE_SIZE=1536x1024
REPORT_IMAGE_QUALITY=high
REPORT_IMAGE_REUSE_FIXED_NAMES=false
```

说明：

| 配置 | 作用 |
|---|---|
| `NOTION_IMAGE_MODE=upload` | 把本地图片上传到 Notion，而不是使用外链 |
| `ENABLE_GARDEN_IMAGEGEN=1` | 启用本地生图脚本 |
| `OPENAI_API_KEY` | 图片模型 API Key，只放本地 `.env` |
| `REPORT_IMAGE_SIZE` | 图片尺寸；如果模型或网关不支持，删除这一行让接口用默认尺寸 |
| `REPORT_IMAGE_QUALITY` | 图片质量，默认 `high` |
| `REPORT_IMAGE_REUSE_FIXED_NAMES` | 默认每次生成带时间戳的新图片；设为 `true` 才复用固定文件名 |

图片来源字段在 `scripts/projects-data.mjs` 或 `output/report-data.json` 中：

```js
{
  imagePath: "assets/images/2026-W21-dify.png",
  imagePrompt: "A visual AI app builder interface..."
}
```

每次运行 `npm run fetch:trending` 会给本期报告生成新的 `imageRunId`，图片会写入带时间戳的新文件名。这样完整带图流程会自然生成新图片，不会复用上一轮图片。

如果图片已经存在，脚本默认跳过，避免重复扣费。需要重生当前这份 `output/report-data.json` 指向的图片时加 `--force`。

## 一步运行

```bash
npm run report
```

成功后会在终端输出 Notion 草稿页面地址。

## GitHub Actions 自动运行

如果你希望电脑关闭时也能自动跑，建议把“无图版周报”迁到 GitHub Actions。执行方式会变成：

```text
GitHub 定时触发
-> GitHub 云端临时机器执行 npm run report
-> 写入 Notion 草稿
-> 保留运行日志和输出产物
```

本项目已经提供工作流文件：

```text
.github/workflows/github-weekly-report.yml
```

默认计划时间：

```text
每周一 09:00（Asia/Shanghai）
```

注意：GitHub Actions 的 cron 用 UTC 表达，所以工作流里实际写的是周一 `01:00 UTC`。

### 需要配置的 GitHub Secrets

至少需要：

```text
NOTION_TOKEN
NOTION_DATABASE_ID
```

建议同时配置：

```text
NOTION_VERSION
NOTION_TITLE_PROPERTY
NOTION_STATUS_PROPERTY
NOTION_STATUS_VALUE
NOTION_WEEK_PROPERTY
NOTION_TOPICS_PROPERTY
NOTION_PROJECT_COUNT_PROPERTY
NOTION_SOURCE_PROPERTY
NOTION_AUDIENCE_PROPERTY
NOTION_CHANNEL_PROPERTY
NOTION_COVER_PROPERTY
REPORT_GITHUB_TOKEN
```

说明：

| Secret | 用途 |
|---|---|
| `NOTION_TOKEN` | Notion Integration token |
| `NOTION_DATABASE_ID` | 目标数据库 ID |
| `NOTION_VERSION` | Notion API 版本，不填时默认 `2026-03-11` |
| `NOTION_*_PROPERTY` | 当你的数据库字段名和默认值不同的时候覆盖 |
| `REPORT_GITHUB_TOKEN` | 可选。用于降低 GitHub API 403 限流概率 |

### 效果

- 电脑关机也能运行
- 可以在 GitHub 仓库 `Actions` 页面看每次成功/失败
- 运行后会保留 `output/report-data.json` 和 `output/weekly-report.md` 作为 artifact
- 当前工作流固定使用 `NOTION_IMAGE_MODE=none`，先保证无图版稳定

### 边界

- 这套 GitHub Actions 方案默认只覆盖无图版 `npm run report`
- 本地 `gpt-image-2` skill 生图流程不能直接照搬到 GitHub Actions
- 如果要做带图版，需要单独设计云端图片生成链路

## 带图运行

```bash
npm run report:with-images
```

这个命令会先生成缺失图片，再上传到 Notion。建议第一次先拆开跑，降低排错成本：

```bash
npm run fetch:trending
npm run images
npm run generate
npm run upload:notion
```

## 单步调试

如果要定位问题，可以拆开跑：

```bash
npm run fetch:trending
npm run images
npm run generate
npm run upload:notion
```

对应作用：

| 命令 | 作用 |
|---|---|
| `npm run fetch:trending` | 抓取 GitHub Trending，并写入 `output/report-data.json` |
| `npm run images` | 根据周报内容生成封面图和项目图 |
| `npm run generate` | 生成本地稿件 `output/weekly-report.md` |
| `npm run upload:notion` | 把当前稿件写入 Notion |

图片脚本支持：

```bash
node scripts/generate-report-images.mjs --dry-run
node scripts/generate-report-images.mjs --force
node scripts/generate-report-images.mjs --cover-only
node scripts/generate-report-images.mjs --projects-only
```

## 常见坑

- Notion 数据库没有分享给 Integration，会报 `object_not_found`。
- 字段名或字段类型不一致，会报 `validation_error`。
- `状态` 是 Select，就必须传 Select。
- `主题`、`适合人群`、`发布渠道` 当前按 Multi-select 写入。
- 当前默认无图，避免 Notion 图片加载失败。
- 图片接口不支持 `REPORT_IMAGE_SIZE` 时，删除该配置再跑。
- Notion 不接受本地路径作为图片地址，必须用 `NOTION_IMAGE_MODE=upload` 上传，或改成公网 HTTPS 图片。
- 自动化时要让图片生成阶段可重试；不要在生图失败后继续发布正式稿。
