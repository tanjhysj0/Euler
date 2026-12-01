# 模型服务商接入地址

本表按「品牌 - 方案 - Base URL」记录各服务商的接入地址，并分别列出
OpenAI 兼容协议与 Anthropic 兼容协议，便于后续选择协议或排查调用问题。

Euler 的 agent 当前使用 OpenAI Chat Completions 协议，只消费 OpenAI 列；
Anthropic 列作为接入资料保留，后续支持 Anthropic 客户端时可直接使用。

约定：

- `—` 表示官方文档未提供对应协议的地址，或该服务商没有该方案。
- 同一服务商的按量计费与订阅套餐通常使用不同的 API Key，不能混用。
- 表中地址不带 `/chat/completions` 或 `/v1/messages`，由客户端自行拼接。

| 品牌 | 方案 | OpenAI Base URL | Anthropic Base URL | 备注 |
| --- | --- | --- | --- | --- |
| DeepSeek | 按量计费 | `https://api.deepseek.com` | `https://api.deepseek.com/anthropic` | 无 Coding Plan；OpenAI 入口支持 `GET /models` |
| 火山引擎 | 按量计费 | `https://ark.cn-beijing.volces.com/api/v3` | `https://ark.cn-beijing.volces.com/api/compatible` | 使用按量计费 Key |
| 火山引擎 | Coding Plan | `https://ark.cn-beijing.volces.com/api/coding/v3` | `https://ark.cn-beijing.volces.com/api/coding` | 必须使用套餐专属 Key；用按量地址会额外计费 |
| MiniMax 国内 | 按量计费 | `https://api.minimax.cn/v1` | `https://api.minimax.cn/anthropic` | OpenAI 入口支持 `GET /models` |
| MiniMax 国内 | Coding Plan | `https://api.minimaxi.com/v1` | `https://api.minimaxi.com/anthropic` | 编程工具接入文档给出的地址 |
| MiniMax 海外 | 按量计费 / Coding Plan | `https://api.minimax.io/v1` | `https://api.minimax.io/anthropic` | 两种方案共用地址，Key 类型不同 |
| 智谱 BigModel | 按量计费 | `https://open.bigmodel.cn/api/paas/v4` | `https://open.bigmodel.cn/api/anthropic` | 标准模型 API Key |
| 智谱 BigModel | Coding Plan | `https://open.bigmodel.cn/api/coding/paas/v4` | `https://open.bigmodel.cn/api/anthropic` | 套餐专属 Key，与标准 Key 不互通 |
| 阿里云百炼 | 按量计费 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `https://dashscope.aliyuncs.com/apps/anthropic` | 按量计费 Key |
| 阿里云百炼 | Coding Plan | `https://coding.dashscope.aliyuncs.com/v1` | `https://coding.dashscope.aliyuncs.com/apps/anthropic` | 套餐专属 Key，与按量 Key 不互通 |
| Xiaomi MiMo | 按量计费 | `https://api.xiaomimimo.com/v1` | `https://api.xiaomimimo.com/anthropic` | 按量计费 Key |
| Xiaomi MiMo | Coding Plan（Token Plan） | `https://token-plan-cn.xiaomimimo.com/v1` | `https://token-plan-cn.xiaomimimo.com/anthropic` | 中国集群；新加坡/欧洲集群地址不同 |
| 硅基流动 | 按量计费 | `https://api.siliconflow.cn/v1` | `https://api.siliconflow.cn/` | 国内站；海外站为 `api.siliconflow.com` |
| Z.ai | 按量计费 | `https://api.z.ai/api/paas/v4` | `https://api.z.ai/api/anthropic` | 标准 API Key |
| Z.ai | Coding Plan | `https://api.z.ai/api/coding/paas/v4` | `https://api.z.ai/api/anthropic` | 套餐专属 Key，与标准 Key 不互通 |
| OpenRouter | 按量计费 | `https://openrouter.ai/api/v1` | `https://openrouter.ai/api` | Anthropic 客户端会自行拼接 `/v1/messages` |
| Kimi 国内 | 按量计费 | `https://api.moonshot.cn/v1` | `https://api.moonshot.cn/anthropic` | OpenAI 入口支持 `GET /models` |
| Kimi 国内 | Coding Plan（Kimi Code） | `https://api.kimi.com/coding/v1` | `https://api.kimi.com/coding/` | 固定模型 ID `kimi-for-coding` |
| Kimi 海外 | 按量计费 | `https://api.moonshot.ai/v1` | `https://api.moonshot.ai/anthropic` | OpenAI 入口支持 `GET /models` |
| Kimi 海外 | Coding Plan（Kimi Code） | `https://api.kimi.ai/coding/v1` | `https://api.kimi.ai/coding/` | 固定模型 ID `kimi-for-coding` |
| BytePlus | 按量计费 | `https://ark.ap-southeast.bytepluses.com/api/v3` | — | 官方按量文档未提供 Anthropic 入口 |
| BytePlus | Coding Plan | `https://ark.ap-southeast.bytepluses.com/api/coding/v3` | `https://ark.ap-southeast.bytepluses.com/api/coding` | 必须使用套餐专属 Key；按量地址不抵扣套餐 |
| 腾讯云 | 按量计费（混元） | `https://api.hunyuan.cloud.tencent.com/v1` | `https://api.hunyuan.cloud.tencent.com/anthropic` | 混元平台按量 Key |
| 腾讯云 | 按量计费（TokenHub） | `https://tokenhub.tencentmaas.com/v1` | — | TokenHub 预付费/后付费 Key |
| 腾讯云 | Coding Plan（TokenHub） | `https://api.lkeap.cloud.tencent.com/coding/v3` | `https://api.lkeap.cloud.tencent.com/coding/anthropic` | 套餐专属 `sk-sp-` Key，与按量 Key 不互通 |
| 模力方舟 | 按量计费 | `https://api.moark.com/v1` | `https://moark.com/anthropic` | 国内站；海外站为 `api.moark.ai` |
| PPIO | 按量计费 | `https://api.ppio.com/openai` | `https://api.ppio.com/anthropic` | 企业 Token Plan 也复用该地址 |
| 小马算力 | 按量计费 | `https://api.tokenpony.cn/v1` | `https://api-claude.tokenpony.cn` | Anthropic 地址仅第三方教程提及，官方文档未明确 |

## 无独立 Coding Plan 地址的服务商

DeepSeek、硅基流动、OpenRouter、模力方舟目前只有按量计费；
PPIO 的企业 Token Plan 是预付费折扣产品，复用同一 API 地址；
小马算力官方文档未给出独立 Coding Plan 的专属地址。

## 官方文档

- DeepSeek：<https://api-docs.deepseek.com/zh-cn/>
- 火山方舟兼容 OpenAI SDK：<https://www.volcengine.com/docs/82379/1399008>
- 火山方舟 Claude Code：<https://ark.volcengine.com/region:cn-beijing/docs/ai-tools-claude-code>
- 火山方舟 Coding Plan 其他工具：<https://www.volcengine.com/docs/82379/2277827>
- MiniMax 文本生成：<https://platform.minimaxi.com/docs/guides/text-generation>
- MiniMax AI 编程工具接入：<https://platform.minimaxi.com/docs/guides/text-ai-coding-tools>
- MiniMax Token Plan：<https://platform.minimaxi.com/docs/token-plan/other-tools>
- 智谱 GLM Coding Plan：<https://docs.bigmodel.cn/cn/coding-plan/quick-start>
- 阿里云 Base URL 总览：<https://help.aliyun.com/zh/model-studio/base-url>
- 阿里云 Coding Plan：<https://help.aliyun.com/zh/model-studio/coding-plan>
- 阿里云 Anthropic 兼容：<https://help.aliyun.com/zh/model-studio/anthropic-api-messages>
- Xiaomi MiMo 首次调用：<https://mimo.mi.com/docs/zh-CN/quick-start/first-api-call>
- Xiaomi MiMo Token Plan：<https://mimo.mi.com/docs/zh-CN/tokenplan/subscription>
- 硅基流动文本生成：<https://docs.siliconflow.cn/docs/userguide/capabilities/text-generation>
- 硅基流动 Anthropic 兼容公告：<https://siliconflow.cn/news/j7c0rdbh8kax974epg75il8m>
- Z.ai GLM Coding Plan：<https://docs.z.ai/devpack/quick-start.md>
- OpenRouter 快速开始：<https://openrouter.ai/docs/quickstart>
- OpenRouter Claude Code：<https://openrouter.ai/docs/guides/coding-agents/claude-code-integration>
- Kimi API 概述：<https://platform.kimi.com/docs/api/overview>
- Kimi Code 会员权益：<https://www.kimi.com/zh-cn/help/kimi-code/membership-guide>
- BytePlus 第三方工具：<https://docs.byteplus.com/zh-CN/docs/ModelArk/2188959>
- 腾讯混元 OpenAI 兼容：<https://cloud.tencent.com/document/product/1729/111007>
- 腾讯混元 Anthropic 兼容：<https://cloud.tencent.com/document/product/1729/127293>
- 腾讯云 TokenHub Coding Plan：<https://cloud.tencent.com/document/product/1772/128947>
- 腾讯云 TokenHub 混元调用：<https://cloud.tencent.com/document/product/1823/132252>
- 模力方舟 Claude Code：<https://moark.com/docs/integrations/Development-Tools/claude_code>
- PPIO Anthropic SDK 兼容：<https://resource.ppio.com/docs/model/llm-anthropic-compatibility>
- 小马算力快速开始：<https://docs.tokenpony.cn/>
