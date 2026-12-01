import { Select } from 'antd'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ReviewMode } from '../../api/types'

interface ReviewModeSelectProps {
  value: ReviewMode
  loading?: boolean
  disabled?: boolean
  onChange: (mode: ReviewMode) => void
}

interface ReviewModeMeta {
  value: ReviewMode
  title: string
  description: string
  // danger 为 true 时用告警色展示，提示该模式不做任何审核。
  danger?: boolean
  icon: ReactNode
}

// 图标使用内联 SVG，避免为三个图标引入图标库依赖。
function ManualIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 11V6a2 2 0 0 0-4 0v5" />
      <path d="M14 10V4a2 2 0 0 0-4 0v6" />
      <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </svg>
  )
}

function AutoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

function AllowAllIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  )
}

const reviewModes: ReviewModeMeta[] = [
  {
    value: 'manual',
    title: '手动审批',
    description: '重要操作由你确认',
    icon: <ManualIcon />,
  },
  {
    value: 'machine',
    title: '自动审批',
    description: '由 AI 审核，必要时再询问你',
    icon: <AutoIcon />,
  },
  {
    value: 'allow_all',
    title: '完全访问',
    description: '不经审批，直接在本机运行',
    danger: true,
    icon: <AllowAllIcon />,
  },
]

const reviewModeMeta = new Map(reviewModes.map((mode) => [mode.value, mode]))

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  )
}

// ReviewModeSelect 是输入区的审核方式选择器：下拉面板带标题、说明与图标，
// 完全访问模式用告警色标注，避免误选。
export default function ReviewModeSelect({
  value,
  loading,
  disabled,
  onChange,
}: ReviewModeSelectProps) {
  const navigate = useNavigate()
  return (
    <Select<ReviewMode>
      className="composer-review"
      size="small"
      variant="borderless"
      aria-label="审核方式"
      value={value}
      loading={loading}
      disabled={disabled}
      popupMatchSelectWidth={false}
      options={reviewModes.map((mode) => ({ value: mode.value, label: mode.title }))}
      labelRender={(option) => {
        const meta = reviewModeMeta.get(option.value as ReviewMode)
        return (
          <span className={meta?.danger ? 'review-mode-label danger' : 'review-mode-label'}>
            {meta?.title ?? option.value}
          </span>
        )
      }}
      optionRender={(option) => {
        const meta = reviewModeMeta.get(option.value as ReviewMode)
        if (!meta) {
          return option.label
        }
        return (
          <div className={meta.danger ? 'review-mode-option danger' : 'review-mode-option'}>
            <span className="review-mode-option-icon">{meta.icon}</span>
            <span className="review-mode-option-text">
              <strong>{meta.title}</strong>
              <small>{meta.description}</small>
            </span>
            {option.value === value && (
              <span className="review-mode-check" aria-label="已选中">
                <CheckIcon />
              </span>
            )}
          </div>
        )
      }}
      popupRender={(menu) => (
        <div className="review-mode-popup">
          <div className="review-mode-popup-head">
            <span>如何批准 Agent 的操作?</span>
            <button
              type="button"
              className="review-mode-more"
              onClick={() => navigate('/settings')}
            >
              了解更多
            </button>
          </div>
          {menu}
        </div>
      )}
      onChange={onChange}
    />
  )
}
