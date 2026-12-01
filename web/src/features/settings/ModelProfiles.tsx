import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd'
import { useRef, useState } from 'react'
import { APIError } from '../../api/client'
import {
  useCreateModelProfile,
  useDeleteModelProfile,
  useListAvailableModels,
  useModelProfiles,
  useUpdateModelProfile,
} from '../../api/queries'
import type { ModelProfile } from '../../api/types'

interface ProfileFormValues {
  // provider 是内置服务商标识，编辑已有配置时按 Base URL 反查回填。
  provider: string
  variant?: string
  base_url: string
  // 一条配置可包含多个模型，新建与编辑都使用多选。
  model: string[]
  api_key?: string
}

// ProviderVariant 表示同一服务商下的不同接入方式，
// 例如按量计费与 Coding Plan 使用不同的 Base URL。
interface ProviderVariant {
  key: string
  label: string
  baseUrl: string
}

interface ProviderPreset {
  key: string
  label: string
  // initial 用于服务商卡片上的文字图标。
  initial: string
  variants: ProviderVariant[]
}

const customProviderKey = 'custom'

const customProvider: ProviderPreset = {
  key: customProviderKey,
  label: '自定义模型',
  initial: '自',
  variants: [],
}

// providerPresets 内置常见服务商。所有变体均取各官网明确标注的
// OpenAI 兼容协议（Chat Completions）地址，不使用 Anthropic 端点；
// 按量计费与 Coding Plan 的地址和 API Key 通常不互通，因此分开列出。
// 内置地址由品牌与接入方式决定，不接受手工修改。
const providerPresets: ProviderPreset[] = [
  {
    key: 'deepseek',
    label: 'DeepSeek',
    initial: 'D',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.deepseek.com' },
    ],
  },
  {
    key: 'volcengine',
    label: '火山引擎',
    initial: '火',
    variants: [
      {
        key: 'standard',
        label: '按量计费',
        baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://ark.cn-beijing.volces.com/api/coding/v3',
      },
    ],
  },
  {
    key: 'minimax-cn',
    label: 'MiniMax 国内',
    initial: 'M',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.minimax.cn/v1' },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://api.minimaxi.com/v1',
      },
    ],
  },
  {
    key: 'minimax-global',
    label: 'MiniMax 海外',
    initial: 'M',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.minimax.io/v1' },
    ],
  },
  {
    key: 'bigmodel',
    label: '智谱 BigModel',
    initial: '智',
    variants: [
      {
        key: 'standard',
        label: '按量计费',
        baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4',
      },
    ],
  },
  {
    key: 'aliyun',
    label: '阿里云',
    initial: '阿',
    variants: [
      {
        key: 'standard',
        label: '按量计费',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://coding.dashscope.aliyuncs.com/v1',
      },
    ],
  },
  {
    key: 'xiaomi',
    label: 'Xiaomi MiMo',
    initial: 'M',
    variants: [
      {
        key: 'standard',
        label: '按量计费',
        baseUrl: 'https://api.xiaomimimo.com/v1',
      },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://token-plan-cn.xiaomimimo.com/v1',
      },
    ],
  },
  {
    key: 'siliconflow',
    label: '硅基流动',
    initial: '硅',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.siliconflow.cn/v1' },
    ],
  },
  {
    key: 'zai',
    label: 'Z.ai',
    initial: 'Z',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.z.ai/api/paas/v4' },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://api.z.ai/api/coding/paas/v4',
      },
    ],
  },
  {
    key: 'openrouter',
    label: 'OpenRouter',
    initial: 'O',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://openrouter.ai/api/v1' },
    ],
  },
  {
    key: 'kimi-cn',
    label: 'Kimi 国内',
    initial: 'K',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.moonshot.cn/v1' },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://api.kimi.com/coding/v1',
      },
    ],
  },
  {
    key: 'kimi-global',
    label: 'Kimi 海外',
    initial: 'K',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.moonshot.ai/v1' },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://api.kimi.ai/coding/v1',
      },
    ],
  },
  {
    key: 'byteplus',
    label: 'BytePlus',
    initial: 'B',
    variants: [
      {
        key: 'standard',
        label: '按量计费',
        baseUrl: 'https://ark.ap-southeast.bytepluses.com/api/v3',
      },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://ark.ap-southeast.bytepluses.com/api/coding/v3',
      },
    ],
  },
  {
    key: 'tencent',
    label: '腾讯云',
    initial: '腾',
    variants: [
      {
        key: 'standard',
        label: '按量计费',
        baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1',
      },
      {
        key: 'coding',
        label: 'Coding Plan',
        baseUrl: 'https://api.lkeap.cloud.tencent.com/coding/v3',
      },
    ],
  },
  {
    key: 'moark',
    label: '模力方舟',
    initial: '模',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.moark.com/v1' },
    ],
  },
  {
    key: 'ppio',
    label: 'PPIO',
    initial: 'P',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.ppio.com/openai' },
    ],
  },
  {
    key: 'tokenpony',
    label: '小马算力',
    initial: '小',
    variants: [
      { key: 'standard', label: '按量计费', baseUrl: 'https://api.tokenpony.cn/v1' },
    ],
  },
]

function findProvider(key?: string): ProviderPreset | undefined {
  if (!key) {
    return undefined
  }
  if (key === customProviderKey) {
    return customProvider
  }
  return providerPresets.find((item) => item.key === key)
}

// findVariant 返回当前服务商下选中的接入方式，未指定时回退到第一个。
function findVariant(
  provider?: ProviderPreset,
  key?: string,
): ProviderVariant | undefined {
  if (!provider || provider.variants.length === 0) {
    return undefined
  }
  return provider.variants.find((item) => item.key === key) ?? provider.variants[0]
}

// buildProfileName 依据品牌与接入方式生成配置名。
function buildProfileName(provider: ProviderPreset, variant?: ProviderVariant): string {
  if (provider.variants.length > 1 && variant) {
    return `${provider.label} · ${variant.label}`
  }
  return provider.label
}

// resolveProfileName 生成最终展示名：内置服务商使用品牌与接入方式，
// 自定义服务商使用 Base URL 的主机名，便于区分不同端点。
function resolveProfileName(
  provider?: ProviderPreset,
  variant?: ProviderVariant,
  baseURL = '',
): string {
  if (provider && provider.key !== customProviderKey) {
    return buildProfileName(provider, variant)
  }
  try {
    const host = new URL(baseURL.trim()).host
    return host ? `自定义 · ${host}` : '自定义模型'
  } catch {
    return '自定义模型'
  }
}

// uniqueProfileName 在重名时追加序号，避免列表与会话下拉出现同名配置。
function uniqueProfileName(base: string, existing: string[]): string {
  if (!existing.includes(base)) {
    return base
  }
  let index = 2
  while (existing.includes(`${base} ${index}`)) {
    index += 1
  }
  return `${base} ${index}`
}

function normalizeBaseURL(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

// matchProvider 依据 Base URL 反查内置服务商，
// 编辑已有配置时据此回填品牌与接入方式。
function matchProvider(baseURL: string): {
  provider?: ProviderPreset
  variant?: ProviderVariant
} {
  const target = normalizeBaseURL(baseURL)
  for (const provider of providerPresets) {
    for (const variant of provider.variants) {
      if (normalizeBaseURL(variant.baseUrl) === target) {
        return { provider, variant }
      }
    }
  }
  return {}
}

// ModelProfiles 设置页：模型配置的列表、创建、编辑与删除。
// 创建时先选择服务商（含接入方式），填写 API Key 后再从云端拉取模型列表多选。
export default function ModelProfiles() {
  const profilesQuery = useModelProfiles()
  const createProfile = useCreateModelProfile()
  const updateProfile = useUpdateModelProfile()
  const deleteProfile = useDeleteModelProfile()
  const listModels = useListAvailableModels()
  const [open, setOpen] = useState(false)
  // 新建时先在服务商选择页浏览品牌，选中后进入表单。
  const [step, setStep] = useState<'provider' | 'form'>('provider')
  const [editing, setEditing] = useState<ModelProfile | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [form] = Form.useForm<ProfileFormValues>()
  // 记录上一次拉取模型列表所用的参数，避免每次聚焦都重复请求。
  const fetchedKey = useRef('')
  const providerKey = Form.useWatch('provider', form)
  const selectedModels = Form.useWatch('model', form) ?? []
  const provider = findProvider(providerKey)
  // 仅自定义模型允许手填 Base URL，内置服务商的地址随品牌与接入方式写死。
  const isCustomProvider = providerKey === customProviderKey
  const needsVariantChoice = (provider?.variants.length ?? 0) > 1

  const modelOptions = Array.from(new Set([...models, ...selectedModels])).map(
    (item) => ({ value: item, label: item }),
  )

  function openCreate() {
    setEditing(null)
    setModels([])
    setError(null)
    fetchedKey.current = ''
    form.resetFields()
    setStep('provider')
    setOpen(true)
  }

  function openEdit(profile: ModelProfile) {
    const matched = matchProvider(profile.base_url)
    setEditing(profile)
    setModels(profile.models)
    setError(null)
    fetchedKey.current = ''
    form.resetFields()
    form.setFieldsValue({
      provider: matched.provider?.key ?? customProviderKey,
      variant: matched.variant?.key,
      base_url: profile.base_url,
      model: profile.models,
      api_key: '',
    })
    setStep('form')
    setOpen(true)
  }

  // chooseProvider 在服务商选择页点击品牌后进入表单，
  // 并填充默认接入方式与 Base URL；名称在保存时自动生成。
  function chooseProvider(target: ProviderPreset) {
    const nextVariant = target.variants[0]
    form.setFieldsValue({
      provider: target.key,
      variant: nextVariant?.key,
      base_url: nextVariant?.baseUrl ?? '',
    })
    setModels([])
    setError(null)
    fetchedKey.current = ''
    setStep('form')
  }

  // chooseVariant 切换按量计费与 Coding Plan 时同步更新 Base URL。
  function chooseVariant(key: string) {
    if (!provider) {
      return
    }
    const nextVariant = findVariant(provider, key)
    if (!nextVariant) {
      return
    }
    form.setFieldsValue({ variant: nextVariant.key, base_url: nextVariant.baseUrl })
    setModels([])
    setError(null)
    fetchedKey.current = ''
  }

  // handleFetchModels 在模型选择框获得焦点时拉取远程模型列表。
  // 必填项未就绪时静默返回，避免刚打开表单就报错。
  async function handleFetchModels() {
    const values = form.getFieldsValue()
    if (!values.base_url) {
      return
    }
    if (!editing && !values.api_key) {
      return
    }
    const requestKey = [values.base_url, values.api_key ?? '', editing?.id ?? ''].join(
      '|',
    )
    if (fetchedKey.current === requestKey) {
      return
    }
    fetchedKey.current = requestKey
    setError(null)
    try {
      const result = await listModels.mutateAsync({
        base_url: values.base_url,
        api_key: values.api_key || undefined,
        profile_id: editing?.id,
      })
      setModels(result.models)
      if (result.models.length === 0) {
        fetchedKey.current = ''
        setError('该端点没有返回可用模型')
        return
      }
      // 已选模型若不在新列表中则回退到第一个，避免留下无效选项。
      const current = form.getFieldValue('model') ?? []
      const kept = current.filter((item: string) => result.models.includes(item))
      if (kept.length === 0) {
        form.setFieldValue('model', [result.models[0]])
      }
    } catch (err) {
      // 失败后允许下次聚焦重试；部分端点不提供 /models，可改用手动输入。
      fetchedKey.current = ''
      const reason = err instanceof APIError ? err.message : '获取模型列表失败'
      setError(`${reason}，可直接在输入框中填写模型 ID`)
    }
  }

  async function handleSave(values: ProfileFormValues) {
    setError(null)
    const chosen = values.model
    const currentProvider = findProvider(values.provider)
    const currentVariant = findVariant(currentProvider, values.variant)
    const baseName = resolveProfileName(currentProvider, currentVariant, values.base_url)
    const existingNames = (profilesQuery.data ?? [])
      .filter((profile) => profile.id !== editing?.id)
      .map((profile) => profile.name)
    try {
      if (editing) {
        // 名称自动生成时跟随品牌与接入方式变化；手工改过或历史配置则保持原名。
        const original = matchProvider(editing.base_url)
        const originalName = resolveProfileName(
          original.provider,
          original.variant,
          editing.base_url,
        )
        const name =
          editing.name === originalName
            ? uniqueProfileName(baseName, existingNames)
            : editing.name
        await updateProfile.mutateAsync({
          id: editing.id,
          input: {
            name,
            base_url: values.base_url,
            models: chosen,
            api_key: values.api_key || undefined,
          },
        })
      } else {
        await createProfile.mutateAsync({
          name: uniqueProfileName(baseName, existingNames),
          base_url: values.base_url,
          models: chosen,
          secret_kind: 'keychain',
          secret_ref: '',
          api_key: values.api_key,
        })
      }
      setOpen(false)
      form.resetFields()
    } catch (err) {
      setError(err instanceof APIError ? err.message : '保存模型配置失败')
    }
  }

  async function handleDelete(profile: ModelProfile) {
    try {
      const result = await deleteProfile.mutateAsync(profile.id)
      if (result.rebound_sessions > 0) {
        message.success(
          `已删除 ${profile.name}，${result.rebound_sessions} 个会话已改用默认模型`,
        )
      } else {
        message.success(`已删除 ${profile.name}`)
      }
    } catch (err) {
      message.error(err instanceof APIError ? err.message : '删除模型配置失败')
    }
  }

  const modalTitle = editing
    ? '编辑模型配置'
    : step === 'provider'
      ? '添加模型'
      : `添加模型 · ${provider?.label ?? '自定义模型'}`

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Typography.Title level={4} style={{ margin: 0 }}>
        模型设置
      </Typography.Title>
      <Button type="primary" onClick={openCreate}>
        新建模型配置
      </Button>
      <Table<ModelProfile>
        rowKey="id"
        loading={profilesQuery.isPending}
        dataSource={profilesQuery.data ?? []}
        pagination={false}
        columns={[
          { title: '名称', dataIndex: 'name' },
          { title: 'Base URL', dataIndex: 'base_url', ellipsis: true },
          {
            title: '模型',
            render: (_, profile) => (
              <Space size={4} wrap>
                {profile.models.map((model) => (
                  <Tag key={model}>{model}</Tag>
                ))}
              </Space>
            ),
          },
          {
            title: '操作',
            width: 140,
            render: (_, profile) => (
              <Space size="small">
                <Button type="link" size="small" onClick={() => openEdit(profile)}>
                  编辑
                </Button>
                <Button
                  type="link"
                  size="small"
                  danger
                  loading={
                    deleteProfile.isPending && deleteProfile.variables === profile.id
                  }
                  onClick={() => void handleDelete(profile)}
                >
                  删除
                </Button>
              </Space>
            ),
          },
        ]}
      />
      <Modal
        open={open}
        title={modalTitle}
        width={step === 'provider' ? 660 : 520}
        footer={
          step === 'provider'
            ? null
            : (
                <div className="model-profile-actions">
                  <div>
                    {!editing && (
                      <Button onClick={() => setStep('provider')}>上一步</Button>
                    )}
                  </div>
                  <Space>
                    <Button onClick={() => setOpen(false)}>取消</Button>
                    <Button
                      type="primary"
                      loading={createProfile.isPending || updateProfile.isPending}
                      onClick={() => form.submit()}
                    >
                      保存
                    </Button>
                  </Space>
                </div>
              )
        }
        onCancel={() => setOpen(false)}
      >
        {step === 'provider' ? (
          <div className="provider-picker">
            <button
              type="button"
              className="provider-card"
              onClick={() => chooseProvider(customProvider)}
            >
              <span className="provider-avatar">{customProvider.initial}</span>
              <span className="provider-card-text">
                <strong>{customProvider.label}</strong>
                <small>手动填写 Base URL 与模型</small>
              </span>
              <span className="provider-chevron">›</span>
            </button>
            <div className="provider-grid">
              {providerPresets.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className="provider-card"
                  onClick={() => chooseProvider(item)}
                >
                  <span className="provider-avatar">{item.initial}</span>
                  <span className="provider-card-text">
                    <strong>{item.label}</strong>
                    {item.variants.length > 1 && (
                      <small>{item.variants.map((option) => option.label).join(' / ')}</small>
                    )}
                  </span>
                  <span className="provider-chevron">›</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Form form={form} layout="vertical" onFinish={handleSave}>
            <Form.Item name="provider" hidden>
              <Input />
            </Form.Item>
            {needsVariantChoice && (
              <Form.Item
                name="variant"
                label="接入方式"
                rules={[{ required: true, message: '请选择接入方式' }]}
                extra="按量计费与 Coding Plan 使用不同的 Base URL 和 API Key"
              >
                <Select
                  options={(provider?.variants ?? []).map((option) => ({
                    value: option.key,
                    label: option.label,
                  }))}
                  onChange={chooseVariant}
                />
              </Form.Item>
            )}
            <Form.Item
              name="base_url"
              label="Base URL"
              hidden={!isCustomProvider}
              rules={[{ required: true, message: '请输入 Base URL' }]}
              extra={isCustomProvider ? '填写兼容 OpenAI 的接口地址' : undefined}
            >
              <Input placeholder="https://api.example.com/v1" />
            </Form.Item>
            <Form.Item
              name="api_key"
              label="API Key"
              extra={editing ? '留空则保留原密钥' : '只写入本机钥匙串，不会回显'}
              rules={
                editing ? [] : [{ required: true, message: '请输入 API Key' }]
              }
            >
              <Input.Password placeholder="sk-..." autoComplete="new-password" />
            </Form.Item>
            <Form.Item
              name="model"
              label="模型"
              rules={[{ required: true, message: '请选择或输入模型' }]}
              extra="聚焦可自动获取云端模型列表并多选；端点不支持模型列表时，可直接输入模型 ID 后回车"
            >
              <Select
                showSearch
                mode="tags"
                maxTagCount="responsive"
                optionFilterProp="label"
                loading={listModels.isPending}
                onFocus={() => void handleFetchModels()}
                placeholder={
                  models.length > 0 ? '选择模型' : '聚焦自动获取，或输入模型 ID 后回车'
                }
                notFoundContent={
                  listModels.isPending
                    ? '正在获取模型…'
                    : '未获取到模型，可直接输入模型 ID'
                }
                options={modelOptions}
              />
            </Form.Item>
          </Form>
        )}
        {error && step === 'form' && (
          <Alert type="error" showIcon title={error} style={{ marginTop: 12 }} />
        )}
      </Modal>
    </Space>
  )
}
