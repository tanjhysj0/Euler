import { expect, test } from '@playwright/test'

// 真实模型冒烟：验证 Web → 后端 → 真实模型 → 工具执行 → 文件树的完整链路。
// 覆盖 mock E2E 无法验证的部分（真实流式响应、真实工具调用）。
const BASE_URL = process.env.EULER_SMOKE_BASE_URL ?? 'https://api.deepseek.com/v1'
const MODEL = process.env.EULER_SMOKE_MODEL ?? 'deepseek-v4-flash'
const API_KEY = process.env.OPENAI_API_KEY ?? ''
// 配置名由 Base URL 主机自动生成。
const PROFILE_NAME = `自定义 · ${new URL(BASE_URL).host}`

test('真实模型完成一轮任务并生成文件', async ({ page }) => {
  test.skip(!API_KEY, '缺少 OPENAI_API_KEY，跳过真实模型冒烟')
  test.setTimeout(180_000)
  await page.goto('/settings')
  await page.getByRole('button', { name: '新建模型配置' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /自定义模型/ }).click()
  await dialog.getByLabel('Base URL').fill(BASE_URL)
  await dialog.getByLabel('API Key').fill(API_KEY)
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/model-profiles/models') && response.ok(),
    ),
    page.locator('#model').click(),
  ])
  await page.locator('#model').fill(MODEL)
  await page.locator('#model').press('Enter')
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByText(PROFILE_NAME)).toBeVisible()

  await page.goto('/')
  await page.getByRole('button', { name: '新建会话' }).click()
  await expect(page.getByPlaceholder('输入消息')).toBeVisible()

  await page
    .getByPlaceholder('输入消息')
    .fill('在当前工作区根目录创建 smoke.txt，内容写 hello，完成后告诉我')
  await page.getByPlaceholder('输入消息').press('Enter')

  const done = page.getByText('已完成', { exact: true })
  const failed = page.getByText('失败', { exact: true })
  await Promise.race([
    done.waitFor({ timeout: 150_000 }),
    failed.waitFor({ timeout: 150_000 }),
  ])
  if (await failed.isVisible()) {
    const text = (await page.locator('body').innerText()).slice(-800)
    throw new Error(`真实模型运行失败：${text}`)
  }
  await expect(page.getByRole('treeitem', { name: 'smoke.txt' })).toBeVisible()
})
