# 越南语汉字词与外来语标注器
Vietnamese Hán-Việt & Loanword Annotator · v0.1.0 开发版

纯 LLM 模式，无需本地词典。原文不变，整词下方显示汉越词汉字或外来语原词。灰色虚线表示词边界，黄色虚线表示实验性候选；文字继承页面颜色。

## 安装
下载 main 分支 ZIP，解压，在 Chrome / Edge 扩展管理中启用开发者模式，加载包含 manifest.json 的文件夹，刷新网页。无需构建或导入词典。

## 使用
默认手动审核：点击标注整页或选区，把网页面板的提示词发送给聊天模型，粘贴完整 JSON。API 模式需要在引擎 / API 设置保存渠道、模型和密钥，测试连接，并切换审核方式。网页原文按批处理，模型输出必须匹配原文中的词语及出现序号。拒绝非法及重叠标注。

支持独立汉越词/外来语开关、整词下方 ruby、外来语上下位置、灰/黄虚线三态、字号深浅、悬停/轻点、复制模式、撤销重做、恢复原文、右键菜单、浮球、页面会话缓存恢复。可选在明确启动整页标注后自动处理新增文字。

## 架构
- core.js：越南语提示词、分批、原文边界及 JSON 校验
- background.js：API、密钥、设置及右键菜单
- content.js / content.css：网页运行时
- popup / options：设置 UI
- vendor：复用韩语项目模型目录和服务商适配逻辑；popup.css、popup-layout.js 也直接复用
- dictionary.js：未来词典占位，无实际词典功能

## 限制和隐私
API 模式将待处理文字发送给配置的服务商。默认只在明确启动时发送；手动审核不发 API 请求。密钥默认仅保存在受信扩展会话存储，选择持久化时存于本机扩展存储（未加密）。已知候选仍是模型判断，不等于词典验证；可开启所有模型结果黄色标记。目前缓存仅页面会话内，按 DOM 文本节点处理，不跨 HTML 节点合并词语，不支持 iframe、流式 API、持久缓存、完整能力自动发现或 EPUB/SRT。服务商兼容性和真实网页还需验收。当前 UI 为中文。

## 测试
node --test tests/core.test.cjs

## 许可证
GPL-3.0-only。复用 [Korean-Hanja-Loanword-Annotator](https://github.com/aetherion-nox/Korean-Hanja-Loanword-Annotator) 的 CSS、布局及 API 模块，保留原许可证。
