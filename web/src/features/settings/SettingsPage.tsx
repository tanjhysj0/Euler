import { Space } from 'antd'
import ModelProfiles from './ModelProfiles'
import ReviewSettings from './ReviewSettings'

// SettingsPage 汇总安全审核与模型配置两个设置区块。
export default function SettingsPage() {
  return (
    <Space orientation="vertical" size="large" style={{ width: '100%' }}>
      <ReviewSettings />
      <ModelProfiles />
    </Space>
  )
}
