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

## 上下文与分批
与韩语版一致：32K、128K、256K、512K、1M（默认），按 UTF-8 字节估算 Token，计入提示词、预计 JSON 输出和安全余量。越南语纯 LLM 的输出格式不同，采用专用输出估算。API 输出上限默认 16384，手动默认 65536，独立于上下文档位；已保存的 API 输出上限保留。真实模型容量由服务商决定。

## 模型目录与 OpenRouter
复用韩语版 provider-directory 和 provider-config。OpenRouter 在选择渠道时自动加载公开文本模型目录（无须 Key），支持开发商筛选、模型搜索、完整 ID 自填、目录缓存、刷新、实际推理供应商及价格/吞吐量/延迟路由。指定供应商与当前模型绑定；发送时核对供应商并使用其支持的参数。其他渠道支持服务商官方目录、models.dev 公共参考目录及内置建议。目录不是账号访问权限保证；真实服务商连接与浏览器交互仍需测试。

模型选择控件直接复用韩语版原生下拉框、厂商筛选、搜索、自定义模型行及推理供应商搜索渲染函数；不再使用独立多行列表。默认沿用模型厂商筛选；仅指定供应商路由时查询供应商。韩语版 CSS 同步复用。OpenRouter 高级参数按支持能力发送。

## UI parity
Directly reused Korean options.html/options.js/options.css, API profile storage and encryption, native model picker and catalogs, popup.html/popup.css, and toolbar/manual-review markup and CSS. Vietnamese-specific adapter connects settings and rendering. Dictionary-related controls and not-yet-wired streaming/logging/persistent-cache controls remain visible and disabled. Language preferences and shared API translations are retained; Vietnamese-specific popup/toolbar translations remain incomplete. Browser UI acceptance is still required.

## v0.1.1 管线修复
恢复韩语版流式协议读取器及完整请求日志、JSON/ZIP 导出、日志逐组管理。流式模式收到完整文本块即校验，并在该 DOM 文本节点所需块齐全时写回；错误、取消保留之前完成结果，显式拒绝类错误撤销本批预览。非流式正常完成后统一写回，失败保留已完成的批次。新增请求阶段、HTTP 状态和错误展示，失败不自动隐藏工具条。日志默认关闭，开启后保存在本机，包含网页文字及模型回答，密钥遮蔽。实际第三方 API 仍需验收。

浏览器验收脚本 `tests/browser-pipeline.cjs` 使用真实 Chromium 扩展和本地模拟 Chat Completions API，验证第一块结果在流未结束时已写回网页、非流式写回、日志完整记录及配置控件。运行见 Actions 的 browser job，不使用真实服务商密钥。
