# 站点改版计划（2026-12-07 记录，已实施）

> 状态：**已实施（2026-12-07，提交 `12a51a2`）**，另加了「全站去 Mac」与国内下载入口。`docs/` 不参与 Cloudflare Pages 构建
> （`scripts/build-cloudflare.sh` 只拷贝根目录 `*.html`、`help/`、`zh/`、
> `assets/`、`reports/`、`deploy/.well-known/`、`deploy/_headers`、
> `deploy/_redirects`），所以这份文件不会上线。
>
> 背景：1.1.8 正在 App Store 审核；ASC 的隐私政策网址与技术支持网址仍为
> `https://dublane.pages.dev/privacy`、`https://dublane.pages.dev/#support`，
> 计划 1.1.9 再换 `dublane.com`。站点主域已是 `dublane.com`。

## 一、首屏文案去「Mac」限定

现状：

| 页面 | 现在 |
|---|---|
| `zh/index.html:34` | `在 Mac 上翻译视频，重新配音。` |
| `index.html:34` | `Translate and re-voice video on your Mac.` |

建议：

- 中文：`翻译视频，重新配音。`
- 英文：`Translate video. Re-voice it.`

平台信息保留在下方（「下载 macOS 版」按钮、`dl-meta` 的 `macOS 13+`、
下载区三张卡），以后加 Windows 只动下载区。

同源的 Mac 限定，建议一起处理：

| 位置 | 现在 | 建议 |
|---|---|---|
| `zh/index.html:138` / `index.html:139` | `素材不离开你的 Mac` / `Your media stays on your Mac` | `素材不离开你的设备` / `Your media stays on your device` |
| 两页页脚 | `Dublane for macOS` | `Dublane` |
| `reports/*` 顶栏副标题 | `macOS dubbing editor` | `video dubbing editor` |

`<title>` 与 meta description 里的 macOS **暂不改**：现在确实只有 macOS 版，
保留可继续吃到相关搜索词，等 Windows 发版再改。

## 二、Logo 点击回首页

现状：

| 页面 | Logo 指向 | 结果 |
|---|---|---|
| 首页、定价、隐私、条款、退款、AUP、thanks、404 | `./` + `data-home-link` | ✅ 回首页（跟随语言偏好） |
| `help/`、`help/en/`、`help/cases/*` | `./`、`../`、`../../` | ❌ 回 `/help/` 自身 |
| `reports/`（中英） | `../`、`../../` | ❌ 回 `/reports/` 自身 |

改法：brand 链接指向站点根，按目录深度给相对路径，并挂
`data-home-link` + `data-home-en` / `data-home-zh`，让 `assets/lang.js`
继续按已选语言改写。涉及 10 个 help 页 + 14 个 reports 页。

## 三、子页面顶栏加「首页」

| 页面 | 现状 |
|---|---|
| 定价、法务 6 页、reports | 已有 Home / 首页 |
| `help/` 全系列 | 没有；导航为：快速开始 · 使用案例 · 常见问题 · 定价 · 隐私政策 |

改法：help 页导航第一位加 `首页`（英文页 `Home`），带 `data-home-link`。
顺带把 help 导航里的「定价」从英文 `../pricing.html` 改成中文定价页（见第四条）。

## 四、中文定价页（`zh/pricing.html`）

现状：只有 `pricing.html`（英文），中文用户在定价页会看到
「此页目前只有英文版」提示（`data-zh-note`）。

计划：

**新增 `zh/pricing.html`**
- 完整翻译：Hero（免费 5 次、一次性买断、不自动续费）、三张卡
  （免费 / +30 次 CN¥9.90 / 无限次 CN¥29.90）、包含项对照表、AIGC 说明
- 头部：品牌 → 中文首页；导航 `首页 · 定价 · 使用指南 · 支持`；
  语言切换 中文 / EN → `../pricing.html`
- 资源路径用 `../assets/…`
- `<html lang="zh-CN">`、中文 title/description
- canonical `https://dublane.com/zh/pricing`
- hreflang：`zh-CN` ↔ `en` ↔ `x-default`
- 不再显示「只有英文版」提示

**同步改 `pricing.html`**
- 语言切换「中文」→ `zh/pricing.html`
- `data-zh-note` 文案从「此页目前只有英文版 · 返回中文首页」改成
  「有中文版 · 查看中文定价 →」
- 补 canonical + hreflang（该页目前没有 canonical）

**中文语境下的定价链接**

| 文件 | 现在 | 改为 |
|---|---|---|
| `zh/index.html`（首屏 CTA、价格条、下载区） | `../pricing.html` | `pricing.html` |
| `help/index.html`、`help/cases/*` | `../pricing.html`、`../../pricing.html` | 对应深度 + `zh/pricing.html` |
| `reports/*` 中文页 | `../pricing.html` 等 | 对应深度 + `zh/pricing.html` |
| 英文页（terms / refund / privacy / aup / thanks / reports/en） | 保持英文定价 | 不变 |

**构建**
- `scripts/build-cloudflare.sh` 的 sitemap 加
  `<url><loc>https://…/zh/pricing</loc><priority>0.8</priority></url>`
- `cp -R zh/` 已覆盖新页面；`/zh/pricing.html` 会 308 到 `/zh/pricing`

## 与 ASC 审核的关系

改站点**不会触发重新审核**；1.1.8 包内链接指向 `pages.dev`，相关路径全部保留，
不会失效。四项改动的风险：前三条极低，中文定价页「低但有表面」（唯一同时涉及
价格与支付渠道说明的页面）。

必须守住的护栏：

1. `id="support"` 锚点与客服邮箱 `xmediaframework@163.com` 不变
2. `/privacy` 正文不改，只允许动头部导航与 logo 链接
3. 价格数字一字不差：CN¥9.90 / US$1.90、CN¥29.90 / US$4.99，中英一致
4. 不新增「站外更便宜 / 绕过 App Store」之类表述，保持现有中性说法
   （同一款 app，DMG 版走支付宝微信、App Store 版走 Apple 内购）

## 建议分两批

**第一批（随时可发，零顾虑）**
- 第一条：首屏 H1 去 Mac 化 + 三处 Mac 限定文案
- 第二条：Logo 回首页
- 第三条：help 加「首页」

**第二批（1.1.8 过审后再发）**
- 第四条：`zh/pricing.html` + 全站中文定价链接 + sitemap

## 待确认

- 首屏文案是否采用「翻译视频，重新配音。」/「Translate video. Re-voice it.」
- 三处 Mac 限定现在就改，还是等 Windows 版本
- 是否按两批发布
