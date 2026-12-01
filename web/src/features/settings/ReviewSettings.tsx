import { Alert, Segmented, Space, Tag, Typography, message } from 'antd'
import { APIError } from '../../api/client'
import { useReviewSettings, useUpdateReviewSettings } from '../../api/queries'
import type { ReviewMode } from '../../api/types'

// modeDescriptions 说明每种审核模式的交互方式与降级行为。
const modeDescriptions: Record<ReviewMode, string> = {
  manual: '敏感工具调用会暂停，等待你在对话中点击「批准」或「拒绝」后再继续执行。',
  machine:
    '由独立的审核 Agent 判断调用是否安全，无需人工介入；审核 Agent 不可用时会自动降级为人工审核。',
}

const modeOptions = [
  { label: '人工审核', value: 'manual' },
  { label: '机器审核', value: 'machine' },
]

// ReviewSettings 设置页的安全审核区块：切换人工/机器审核，并展示免审核范围。
export default function ReviewSettings() {
  const settingsQuery = useReviewSettings()
  const updateSettings = useUpdateReviewSettings()
  const settings = settingsQuery.data
  const mode = settings?.mode ?? 'manual'

  async function changeMode(value: string | number) {
    const next = value as ReviewMode
    if (next === mode) {
      return
    }
    try {
      await updateSettings.mutateAsync(next)
      message.success('审核方式已更新')
    } catch (err) {
      message.error(err instanceof APIError ? err.message : '更新审核方式失败')
    }
  }

  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={4} style={{ margin: 0 }}>
          安全审核
        </Typography.Title>
        <Typography.Text type="secondary">
          模型调用工具时的审核方式；工作目录内文件的增删改查始终免审核。
        </Typography.Text>
      </div>
      {settingsQuery.isError ? (
        <Alert type="error" showIcon title="读取审核设置失败" />
      ) : (
        <>
          <Segmented<string>
            options={modeOptions}
            value={mode}
            disabled={settingsQuery.isPending || updateSettings.isPending}
            onChange={(value) => void changeMode(value)}
          />
          <Alert type="info" showIcon title={modeDescriptions[mode]} />
          <Space size={4} wrap>
            <Typography.Text type="secondary">免审核工具：</Typography.Text>
            {(settings?.exempt_tools ?? []).map((tool) => (
              <Tag key={tool}>{tool}</Tag>
            ))}
          </Space>
        </>
      )}
    </Space>
  )
}
