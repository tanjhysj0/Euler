import { Alert, Button, Empty, Input, message, Modal, Select, Space, Typography } from 'antd'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { APIError } from '../../api/client'
import {
  useApprovalDecision,
  useCancelRun,
  useMessages,
  useModelProfiles,
  useReviewSettings,
  useRunSnapshot,
  useStartRun,
  useUpdateReviewSettings,
  useUpdateSessionModel,
  useUpdateSessionWorkspace,
} from '../../api/queries'
import type { ConnectionStatus } from '../../stores/run'
import type { ReviewMode, RunStatus, SessionView } from '../../api/types'
import { useRunStore } from '../../stores/run'
import MessageList from './MessageList'
import PartsTimeline from './PartsTimeline'
import RunTimeline from './RunTimeline'
import { isTerminalStatus, useRunEvents } from './useRunEvents'
import DirectoryPicker, { FolderIcon } from '../workspace/DirectoryPicker'

interface ChatPanelProps {
  session: SessionView
}

// ModelOption 是输入区模型选择器的一项：值为「配置ID:模型名」，
// 便于切换时同时定位模型配置与具体模型。
interface ModelOption {
  value: string
  label: string
  profileName: string
}

const modelValueSeparator = ':'

// reviewModeOptions 是输入区审核方式选择器的选项。
const reviewModeOptions: { value: ReviewMode; label: string }[] = [
  { value: 'manual', label: '人工审核' },
  { value: 'machine', label: '机器审核' },
]

// workspaceLabel 取目录的最后一级作为按钮文案，根目录直接显示 /。
function workspaceLabel(path: string): string {
  const parts = path.split('/').filter((part) => part !== '')
  return parts.length === 0 ? '/' : parts[parts.length - 1]
}

const runStatusLabels: Record<RunStatus, string> = {
  queued: '排队中',
  running: '运行中',
  waiting_approval: '等待审批',
  succeeded: '已完成',
  failed: '失败',
  cancelled: '已取消',
  interrupted: '已中断',
}

const connectionLabels: Record<ConnectionStatus, string> = {
  connecting: '连接中',
  connected: '已连接',
  reconnecting: '重连中',
}

// ChatPanel 组合消息列表、对话时间线与输入区；权威数据来自 REST 快照，
// SSE 增量只用于 streaming 展示。刷新恢复以最后一条带 run_id 的消息为准，
// 终态 Run 也要恢复快照以展示工具时间线与错误信息。
export default function ChatPanel({ session }: ChatPanelProps) {
  const queryClient = useQueryClient()
  const messagesQuery = useMessages(session.id)
  const messages = messagesQuery.data ?? []
  // 刷新恢复：只按最后一条带 run_id 的消息找回 Run。取最后一条本身即可
  // 避免更早的 cancelled/interrupted 消息覆盖后续 Run 的状态。
  const lastRunMessage = [...messages].reverse().find((message) => message.run_id)
  const restoreRunId = lastRunMessage?.run_id ?? undefined
  const [runId, setRunId] = useState<string | undefined>(restoreRunId)
  // 渲染期比较上一次值来同步 state（React 推荐模式），避免 effect 级联渲染。
  const [prevRestoreRunId, setPrevRestoreRunId] = useState<string | undefined>(restoreRunId)
  if (restoreRunId !== prevRestoreRunId) {
    setPrevRestoreRunId(restoreRunId)
    if (restoreRunId) {
      setRunId(restoreRunId)
    }
  }
  const snapshot = useRunSnapshot(runId).data
  useRunEvents(snapshot)
  const active = snapshot !== undefined && !isTerminalStatus(snapshot.run.status)

  const draft = useRunStore((state) => state.drafts[session.id] ?? '')
  const connection = useRunStore((state) => state.connection)
  const deltas = useRunStore((state) => state.deltas)
  const reasoning = useRunStore((state) => state.reasoning)
  const setDraft = useRunStore((state) => state.setDraft)

  const startRun = useStartRun(session.id)
  const cancelRun = useCancelRun(runId)
  const decide = useApprovalDecision(runId)
  const profilesQuery = useModelProfiles()
  const updateModel = useUpdateSessionModel(session.id)
  const updateWorkspace = useUpdateSessionWorkspace(session.id)
  const reviewSettings = useReviewSettings()
  const updateReviewMode = useUpdateReviewSettings()
  const [sendError, setSendError] = useState<string | null>(null)
  const [stopOpen, setStopOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [showWorkspaceWarning, setShowWorkspaceWarning] = useState(false)

  // 扁平列出所有配置下的所有模型，小字标注所属配置；切换时同时更新
  // 会话的模型配置与具体模型。
  const profiles = profilesQuery.data ?? []
  const modelOptions: ModelOption[] = profiles.flatMap((profile) =>
    profile.models.map((model) => ({
      value: `${profile.id}${modelValueSeparator}${model}`,
      label: model,
      profileName: profile.name,
    })),
  )
  const currentModelValue = `${session.model.id}${modelValueSeparator}${session.model.model}`
  // 配置尚未加载或模型已被移除时补上当前项，保证选择器始终显示模型名。
  if (!modelOptions.some((option) => option.value === currentModelValue)) {
    modelOptions.unshift({
      value: currentModelValue,
      label: session.model.model,
      profileName: session.model.name,
    })
  }

  async function changeModel(value: string) {
    if (value === currentModelValue) {
      return
    }
    const separatorIndex = value.indexOf(modelValueSeparator)
    const profileId = value.slice(0, separatorIndex)
    const model = value.slice(separatorIndex + 1)
    try {
      await updateModel.mutateAsync({ profileId, model })
    } catch (err) {
      message.error(err instanceof APIError ? err.message : '切换模型失败')
    }
  }

  const reviewMode = reviewSettings.data?.mode ?? 'manual'

  async function changeReviewMode(value: ReviewMode) {
    if (value === reviewMode) {
      return
    }
    try {
      await updateReviewMode.mutateAsync(value)
    } catch (err) {
      message.error(err instanceof APIError ? err.message : '切换审核方式失败')
    }
  }

  async function send() {
    const content = draft.trim()
    if (active || startRun.isPending || content === '') {
      return
    }
    setSendError(null)
    try {
      const result = await startRun.mutateAsync(content)
      setDraft(session.id, '')
      setShowWorkspaceWarning(result.workspace_warning)
      setRunId(result.run.id)
    } catch (err) {
      if (err instanceof APIError && err.code === 'active_run_exists') {
        // 本地状态落后于服务端：重取消息重新发现活跃 Run。
        void queryClient.invalidateQueries({ queryKey: ['messages', session.id] })
      }
      setSendError(err instanceof APIError ? err.message : '发送失败')
    }
  }

  async function onDecide(approvalId: string, approved: boolean, reason: string) {
    await decide.mutateAsync({ approvalId, approved, reason })
  }

  // 选择工作目录：目录未变化时直接关闭，否则更新会话并刷新文件树。
  async function chooseWorkspace(path: string) {
    if (path === session.workspace.path) {
      setPickerOpen(false)
      return
    }
    try {
      await updateWorkspace.mutateAsync(path)
      setPickerOpen(false)
    } catch (err) {
      message.error(err instanceof APIError ? err.message : '切换工作目录失败')
    }
  }

  // 停止失败时保留弹窗并提示错误，允许用户重试；成功才关闭。
  async function stopRun() {
    try {
      await cancelRun.mutateAsync()
      setStopOpen(false)
    } catch (err) {
      message.error(err instanceof APIError ? err.message : '停止失败')
    }
  }

  const runStatus = snapshot ? runStatusLabels[snapshot.run.status] : null

  return (
    <div className="chat-panel">
      <div className="run-line">
        {runStatus && snapshot && (
          <span className={`run-status run-status-${snapshot.run.status}`}>
            <i className="run-status-dot" />
            {runStatus}
          </span>
        )}
        {active && connection && (
          <Typography.Text type="secondary" className="connection-text">
            {connectionLabels[connection]}
          </Typography.Text>
        )}
      </div>
      {snapshot?.run.status === 'failed' && (
        <Alert
          type="error"
          showIcon
          title={snapshot.run.error_message ?? snapshot.run.error_code ?? '任务失败'}
        />
      )}
      {sendError && <Alert type="error" showIcon title={sendError} />}
      {showWorkspaceWarning && (
        <Alert
          type="warning"
          showIcon
          title="其他会话正在此目录执行任务，注意并发修改风险"
        />
      )}
      <div className="chat-scroll">
        {messagesQuery.isPending ? (
          <Empty description="加载消息中…" />
        ) : (
          <MessageList
            messages={messages}
            deltas={deltas}
            reasoning={reasoning}
            renderAssistant={(message) => {
              if (!message.run_id) {
                return undefined
              }
              // 进行中的 Run 用 SSE 实时还原；终态消息以落库 parts 为唯一来源。
              if (message.status !== 'streaming') {
                return <PartsTimeline message={message} />
              }
              return (
                <RunTimeline
                  runId={message.run_id}
                  messageId={message.id}
                  fallbackContent={message.content}
                  streaming
                  snapshot={message.run_id === runId ? snapshot : undefined}
                  onDecide={onDecide}
                />
              )
            }}
          />
        )}
      </div>
      <div className="composer">
        <Input.TextArea
          placeholder="输入消息"
          value={draft}
          autoSize={{ minRows: 2, maxRows: 6 }}
          onChange={(event) => setDraft(session.id, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void send()
            }
          }}
        />
        <div className="composer-actions">
          <div className="composer-left">
            <Button
              className="composer-workspace"
              size="small"
              type="text"
              icon={<FolderIcon />}
              title={session.workspace.path}
              aria-label="选择工作目录"
              disabled={active || updateWorkspace.isPending}
              onClick={() => setPickerOpen(true)}
            >
              {workspaceLabel(session.workspace.path)}
            </Button>
            <Select<ReviewMode>
              className="composer-review"
              size="small"
              variant="borderless"
              aria-label="审核方式"
              value={reviewMode}
              options={reviewModeOptions}
              loading={reviewSettings.isPending}
              disabled={active || updateReviewMode.isPending}
              popupMatchSelectWidth={false}
              onChange={(mode: ReviewMode) => void changeReviewMode(mode)}
            />
          </div>
          <div className="composer-right">
            <Select<string, ModelOption>
              className="composer-model"
              size="small"
              variant="borderless"
              aria-label="当前模型"
              value={currentModelValue}
              options={modelOptions}
              loading={profilesQuery.isPending}
              disabled={active || updateModel.isPending}
              popupMatchSelectWidth={false}
              optionRender={(option) => (
                <Space size={6}>
                  <span>{option.data.label}</span>
                  <Typography.Text type="secondary" className="composer-model-profile">
                    {option.data.profileName}
                  </Typography.Text>
                </Space>
              )}
              onChange={(modelValue: string) => void changeModel(modelValue)}
            />
            {active ? (
              <Button danger autoInsertSpace={false} onClick={() => setStopOpen(true)}>
                停止
              </Button>
            ) : (
              <Button
                type="primary"
                autoInsertSpace={false}
                disabled={startRun.isPending || draft.trim() === ''}
                onClick={() => void send()}
              >
                发送
              </Button>
            )}
          </div>
        </div>
      </div>
      <Modal
        open={stopOpen}
        title="停止当前任务"
        okText="确认停止"
        cancelText="取消"
        confirmLoading={cancelRun.isPending}
        onOk={() => {
          void stopRun()
        }}
        onCancel={() => setStopOpen(false)}
      />
      <DirectoryPicker
        open={pickerOpen}
        initialPath=""
        confirmLoading={updateWorkspace.isPending}
        onCancel={() => setPickerOpen(false)}
        onSelect={chooseWorkspace}
      />
    </div>
  )
}
