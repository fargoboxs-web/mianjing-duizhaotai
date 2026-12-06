# 面经对照台

> 投之前，先看懂这家公司和这个岗位。
> 知乎黑客松 S3 · 湾区共创季 · **AI × 知识与探索** 赛道参赛作品

输入「公司 + 岗位」，或直接粘贴一段职位描述（JD），面经对照台会把知乎上的面经和公司评价整理成一页报告：

1. **解析结果**：识别出的公司、岗位类别和关键词
2. **正反对照表**：正面 / 需要留意两栏，每条标注 **事实**（流程、题目、时间等可核对的陈述）或 **观点**（个人感受与判断），并链接到原帖
3. **调研简报**：每句话带 `[序号]` 出处
4. **面试题清单**：每道题都能点回原帖
5. **来源不足提示**：来源太少、题目只来自一篇面经、没有岗位专属面经时，直接告诉你，不硬凑结论

**体验地址：https://mianjing-duizhaotai.vercel.app** （无需登录，点示例即可；每个示例有独立链接，如 `/?preset=bytedance-pm`）

| 正反对照表 | 带出处的简报 |
| --- | --- |
| ![](docs/screens/01-compare.png) | ![](docs/screens/02-brief.png) |
| **手机端 · 来源不足提示** | **面试题清单** |
| ![](docs/screens/03-mobile-thin.png) | ![](docs/screens/04-questions.png) |

## 数据模式

| 模式 | 触发条件 | 说明 |
| --- | --- | --- |
| 示例数据（demo） | 未配置 `ZHIHU_ACCESS_SECRET`，或 `DATA_MODE=demo` | 内置 4 组示例：字节跳动·产品经理实习、腾讯·数据分析、小红书·运营、美团·算法。每组由人工检索真实知乎公开页面整理，要点为**转述**（不是原文引用），链接都是真实页面。页面顶部显示「示例数据」横幅。 |
| 实时（live） | 配置了 `ZHIHU_ACCESS_SECRET` | 服务端调用知乎开放平台「知乎搜索」检索面经和工作体验，规则分类正反与事实/观点，抽取面试题；可选调用「知乎直答」生成简报。 |

### 实时模式需要的凭证

依据官方 zhihu-cli Skill（`references/http-api.md`、`references/cli.md`）：

- 环境变量：**`ZHIHU_ACCESS_SECRET`**
- 获取：登录 [知乎开放平台个人中心](https://developer.zhihu.com/profile)，点击「申请新 Access Secret」。Access Secret 是不透明字符串，没有固定前缀或长度。
- 鉴权方式：`Authorization: Bearer <Access Secret>` + `X-Request-Timestamp: <秒级 Unix 时间戳>`
- 用到的接口：
  - 知乎搜索 `GET https://developer.zhihu.com/api/v1/content/zhihu_search?Query=...&Count=10`（Count 最大 10；返回 `Data.Items[]`：`Title`、`ContentType`、`ContentID`、`ContentText`、`Url`、`VoteUpCount`、`CommentCount`、`AuthorName`、`EditTime`、`AuthorityLevel` 等）
  - 知乎直答 `POST https://developer.zhihu.com/v1/chat/completions`（OpenAI 兼容，`model` 取 `zhida-fast-1p5` / `zhida-thinking-1p5` / `zhida-agent`，`messages`，`stream`）
- 凭证只在服务端（Vercel Function）使用，不会下发到前端、不写日志、不进仓库。

可选环境变量：

| 变量 | 默认 | 作用 |
| --- | --- | --- |
| `DATA_MODE` | 自动 | 设为 `demo` 强制示例模式 |
| `ZHIHU_USE_ZHIDA` | 开 | 设为 `0` 时简报只用模板生成，不调用直答 |
| `ZHIHU_ZHIDA_MODEL` | `zhida-fast-1p5` | 直答模型档位 |
| `LIVE_DAILY_CAP` | 80 | 单实例每日实时查询上限 |
| `ZHIDA_DAILY_CAP` | 30 | 单实例每日直答调用上限 |

### 调用规范

遵守知乎开放平台禁令（禁止批量、高频、无意义调用）：

- 每次新查询只调用 1 次知乎搜索 + 最多 1 次直答（避免并发触发 30001 频率限制）
- 实时调用失败时，若该组合已有示例则回退到示例数据
- 同一「公司|岗位」结果缓存 12 小时
- 每个 IP 10 分钟内最多 6 次实时查询，每实例每日有上限
- 前端按钮在请求中禁用，同一查询不重复发送

官方额度参考（每用户每天）：知乎搜索 5000 次、直答 100 次。

## 技术结构

```
index.html / style.css / app.js   纯静态前端（无框架、移动端适配）
api/research.js                    Vercel Serverless Function：解析 → 示例或实时 → 报告 JSON
lib/parse.js                       公司 / 岗位 / 关键词规则解析
lib/report.js                      正反对照、事实/观点、题目抽取、来源不足判定、模板简报
lib/zhihu.js                       知乎开放平台适配器（知乎搜索、直答）
data/presets.json                  示例数据（真实链接 + 转述要点）
dev-server.js                      本地预览
```

本地运行：`node dev-server.js`，打开 http://localhost:3000 。需要 Node.js 18+，无第三方依赖。

部署：导入 Vercel 即可（无构建步骤）；在 Project Settings → Environment Variables 里添加 `ZHIHU_ACCESS_SECRET` 后重新部署即切换为实时模式。

## 隐私与合规

- 不需要登录，不收集、不存储简历、投递记录或任何个人信息
- 仓库中没有真实简历或投递数据
- 所有内容来自知乎公开讨论，观点属于原答主；示例要点均为转述并附原帖链接
- 仅供求职调研参考，不构成建议

## 许可

MIT
