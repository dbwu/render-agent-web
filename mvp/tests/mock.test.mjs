import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// Use Vite's own TypeScript loader without starting a network listener.
const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { mock } = await vite.ssrLoadModule('/src/mock.ts')
const { attempts, current, latest, stage, status } = await vite.ssrLoadModule('/src/domain.ts')

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
beforeEach(() => {
  const values = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
    },
  })
})
after(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
  else delete globalThis.localStorage
})

test('首屏展示审核中的汽车广告，不允许合成未通过的镜头', async () => {
  const [p] = await mock.list()
  assert.equal(stage(p), 3)
  assert.equal(status(p), '审核中')
  assert.deepEqual(p.shots.map(s => current(s).verdict), ['approved', 'pending', 'approved'])
  await assert.rejects(mock.send(p, { type: 'compose' }))
  assert.deepEqual(await mock.list(), [p])
})

test('整片文字 → 三镜规划 → 退回 A2 → 选用新版 → 合成并确认交付', async () => {
  const input = mock.sample()
  let p = await mock.send(undefined, { type: 'plan', input })
  assert.equal(stage(p), 2)
  assert.equal(attempts(p), 0)
  assert.deepEqual(p.shots.map(s => [s.id, s.seconds]), [['A1', 3], ['A2', 4], ['A3', 5]])
  p = await mock.send(p, { type: 'generate', prompts: p.shots.map(s => s.prompt) })
  assert.equal(attempts(p), 3)
  for (const id of ['A1', 'A3']) p = await mock.send(p, { type: 'approve', id, version: 1 })
  const [first, second, last] = p.shots
  const feedback = '首秒眩光遮挡前标'
  const prompt = second.prompt + '正面跟拍，避开眩光。'
  p = await mock.send(p, { type: 'reject', id: 'A2', version: 1, feedback })
  await assert.rejects(mock.send(p, { type: 'compose' }))
  p = await mock.send(p, { type: 'regenerate', id: 'A2', version: 1, prompt, feedback })
  assert.equal(attempts(p), 4)
  assert.deepEqual([p.shots[0], p.shots[2]], [first, last])
  const [v1, v2] = p.shots[1].versions
  assert.equal(v1.verdict, 'rejected')
  assert.equal(v1.feedback, feedback)
  assert.equal(v2.verdict, 'pending')
  assert.notEqual(v2.media.url, v1.media.url)
  await assert.rejects(mock.send(p, { type: 'compose' }))
  p = await mock.send(p, { type: 'approve', id: 'A2', version: 2 })
  assert.equal(status(p), '待合成')
  p = await mock.send(p, { type: 'compose' })
  assert.equal(status(p), '待交付')
  const film = latest(p)
  const { output, shots } = film.manifest
  assert.equal(output.frames, 288)
  assert.equal(output.fps, 24)
  assert.deepEqual(shots.map(s => s.range), [[0, 72], [72, 168], [168, 288]])
  assert.deepEqual(shots.map(s => s.source.asset), ['A1@1', 'A2@2', 'A3@1'])
  assert.equal(shots[1].prompt, prompt)
  assert.ok(film.manifest.full_prompt.includes(prompt))
  p = await mock.send(p, { type: 'deliver', ref: film.media.ref })
  assert.equal(status(p), '已交付')
  assert.ok(latest(p).delivery)
  await assert.rejects(mock.send(p, { type: 'deliver', ref: film.media.ref }))
  assert.deepEqual((await mock.list()).find(row => row.id === p.id), p)
})

test('逐镜输入保留原文，拒绝重复生成和过期页面的审核决定', async () => {
  const input = { ...mock.sample(), mode: 'shots', full: '', prompts: ['进入', '出来', '停车'] }
  const plan = await mock.send(undefined, { type: 'plan', input })
  assert.deepEqual(plan.shots.map(s => s.prompt), input.prompts)
  const generate = { type: 'generate', prompts: input.prompts }
  const p = await mock.send(plan, generate)
  await assert.rejects(mock.send(p, generate))
  const next = await mock.send(p, { type: 'reject', id: 'A2', version: 1, feedback: '需要调整' })
  await assert.rejects(mock.send(p, { type: 'approve', id: 'A2', version: 1 }))
  assert.deepEqual((await mock.list())[0], next)
})

test('已交付后重做 A2，旧成片引用不能确认新交付', async () => {
  const [sample] = await mock.list()
  let p = await mock.send(sample, { type: 'approve', id: 'A2', version: 1 })
  p = await mock.send(p, { type: 'compose' })
  const oldRef = latest(p).media.ref
  p = await mock.send(p, { type: 'deliver', ref: oldRef })
  const original = latest(p)
  p = await mock.send(p, { type: 'regenerate', id: 'A2', version: 1, prompt: '车头正面', feedback: '' })
  assert.equal(latest(p), undefined)
  await assert.rejects(mock.send(p, { type: 'reject', id: 'A2', version: 1, feedback: '旧反馈' }))
  p = await mock.send(p, { type: 'approve', id: 'A2', version: 2 })
  p = await mock.send(p, { type: 'compose' })
  const film = latest(p)
  assert.notEqual(film.media.ref, oldRef)
  assert.notEqual(film.media.url, original.media.url)
  await assert.rejects(mock.send(p, { type: 'deliver', ref: oldRef }))
  p = await mock.send(p, { type: 'deliver', ref: film.media.ref })
  assert.notEqual(latest(p).delivery, original.delivery)
  assert.deepEqual(p.exports[0], original)
  assert.equal(attempts(p), 4)
  assert.equal(p.exports.length, 2)
})
