import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { message } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReviewSettings as ReviewSettingsView, ReviewMode } from '../../api/types'
import { renderWithProviders } from '../../test/utils'
import ReviewSettings from './ReviewSettings'

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response
const fail = (status: number, body: unknown) =>
  ({ ok: false, status, json: async () => body }) as Response

// 每个用例重置的可变后端状态与请求记录。
let settings: ReviewSettingsView
let putStatus: number
let calls: { method: string; body?: unknown }[]

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  if (url === '/api/v1/review/settings') {
    if (method === 'PUT') {
      const body = JSON.parse(String(init?.body)) as { mode: ReviewMode }
      calls.push({ method, body })
      if (putStatus !== 200) {
        return fail(putStatus, { code: 'internal_error', message: '审核设置写入失败' })
      }
      settings = { ...settings, mode: body.mode }
      return ok(settings)
    }
    calls.push({ method })
    return ok(settings)
  }
  return fail(404, { code: 'not_found', message: `未模拟的路径：${url}` })
})

beforeEach(() => {
  settings = { mode: 'manual', exempt_tools: ['file_read', 'file_write'] }
  putStatus = 200
  calls = []
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  // 关闭 antd 的全局消息，避免其延时卸载排到 jsdom 环境销毁之后。
  message.destroy()
  vi.unstubAllGlobals()
})

describe('ReviewSettings', () => {
  it('展示当前模式说明与免审核工具', async () => {
    renderWithProviders(<ReviewSettings />)
    expect(await screen.findByText(/重要操作由你确认/)).toBeVisible()
    expect(await screen.findByText('file_read')).toBeVisible()
    expect(await screen.findByText('file_write')).toBeVisible()
  })

  it('切换到自动审批后提交新模式并更新说明', async () => {
    renderWithProviders(<ReviewSettings />)
    await screen.findByText(/重要操作由你确认/)
    await userEvent.click(screen.getByText('自动审批'))
    await waitFor(() =>
      expect(calls).toEqual([{ method: 'GET' }, { method: 'PUT', body: { mode: 'machine' } }]),
    )
    expect(await screen.findByText(/由 AI 审核，必要时再询问你/)).toBeVisible()
  })

  it('切换到完全访问后提交 allow_all 并展示风险说明', async () => {
    renderWithProviders(<ReviewSettings />)
    await screen.findByText(/重要操作由你确认/)
    await userEvent.click(screen.getByText('完全访问'))
    await waitFor(() =>
      expect(calls).toEqual([{ method: 'GET' }, { method: 'PUT', body: { mode: 'allow_all' } }]),
    )
    expect(await screen.findByText(/不经审批，直接在本机运行/)).toBeVisible()
  })

  it('更新失败时提示错误并保留原模式', async () => {
    putStatus = 500
    renderWithProviders(<ReviewSettings />)
    await screen.findByText(/重要操作由你确认/)
    await userEvent.click(screen.getByText('自动审批'))
    expect(await screen.findByText('审核设置写入失败')).toBeInTheDocument()
    expect(screen.getByText(/重要操作由你确认/)).toBeVisible()
  })
})
