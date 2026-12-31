import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { mock, replaySteps } = await vite.ssrLoadModule('/src/mock.ts')
const { inspect, strategyFor, attemptRecords } = await vite.ssrLoadModule('/src/trace.ts')
const { current, latest } = await vite.ssrLoadModule('/src/domain.ts')
const trace = (p, edits) => inspect(p, 1, mock.capabilities.profile, edits)

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
let writes
beforeEach(() => {
  const values = new Map()
  writes = 0
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => values.get(key) ?? null,
      setItem(key, value) {
        writes++
        values.set(key, String(value))
      },
    },
  })
})
after(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
  else delete globalThis.localStorage
})

test('规划草稿进入逐镜请求，查看草稿不改变任务或发起生成', async () => {
  const p = await mock.send(undefined, { type: 'plan', input: mock.sample() })
  const original = structuredClone(p)
  const prompts = p.shots.map(s => s.prompt)
  prompts[1] = '驶出隧道时保持正面跟拍，前标完整可见。'
  const draft = trace(p, prompts)
  assert.deepEqual(draft.rows.map(r => r.id), ['A1', 'A2', 'A3'])
  assert.deepEqual(draft.rows.map(r => r.range), [[0, 72], [72, 168], [168, 288]])
  assert.deepEqual(draft.rows.map(r => r.request.duration_seconds), [3, 4, 5])
  assert.deepEqual(draft.rows.map(r => r.request.prompt), prompts)
  assert.equal(draft.calls, 0)
  assert.equal(draft.canCompose, false)
  assert.deepEqual(p, original)
  assert.deepEqual((await mock.list())[0], original)

  const generated = await mock.send(p, { type: 'generate', prompts })
  const initial = trace(generated)
  assert.equal(initial.calls, 3)
  assert.deepEqual(initial.rows.map(r => r.request.prompt), generated.shots.map(s => current(s).prompt))
  assert.equal(initial.canCompose, false)
})

test('重做只派发 A2，审核通过后才允许合成，实际选段与调试输出一致', async () => {
  const [first] = await mock.list()
  const feedback = '前标眩光过强'
  const prompt = '正面低机位，降低反光'
  const rejected = await mock.send(first, { type: 'reject', id: 'A2', version: 1, feedback })
  assert.equal(trace(rejected).calls, 3)
  assert.equal(trace(rejected).canCompose, false)
  const next = await mock.send(rejected, { type: 'regenerate', id: 'A2', version: 1, prompt, feedback })
  const batch = trace(next)
  assert.deepEqual(batch.rows.map(r => r.action), ['reuse', 'generate', 'reuse'])
  assert.deepEqual(batch.rows.map(r => r.calls), [1, 2, 1])
  assert.equal(batch.rows[1].request.prompt, prompt)
  assert.equal(batch.calls, 4)
  assert.equal(batch.inBatch, 1)
  assert.equal(batch.reuse, 2)
  assert.equal(batch.canCompose, false)
  assert.ok(batch.reason.trim())

  const approved = await mock.send(next, { type: 'approve', id: 'A2', version: 2 })
  assert.equal(trace(approved).canCompose, true)
  const film = await mock.send(approved, { type: 'compose' })
  const { shots } = latest(film).manifest
  assert.deepEqual(shots.map(s => s.source.asset), ['A1@1', 'A2@2', 'A3@1'])
  assert.deepEqual(shots.map(s => s.range), batch.rows.map(r => r.range))
  assert.deepEqual(shots.map(s => s.prompt), batch.rows.map(r => r.request.prompt))
  assert.equal(trace(film).calls, 4)
})

test('协作回放展示独立历史快照，走完交付不写入工作台', async () => {
  const before = await mock.list()
  const count = writes
  const steps = replaySteps()
  assert.deepEqual([...new Set(steps.map(s => s.module))].sort(), [2, 3, 4])
  assert.ok(steps.every(s => s.title.trim() && s.note.trim()))
  assert.equal(trace(steps[0].project).calls, 0)
  const rejected = steps.find(s => current(s.project.shots[1])?.verdict === 'rejected')
  assert.ok(rejected)
  assert.deepEqual(rejected.project.shots.filter(s => current(s)?.verdict === 'rejected').map(s => s.id), ['A2'])
  assert.equal(trace(rejected.project).canCompose, false)
  const last = steps.at(-1).project
  const film = latest(last)
  assert.ok(film.delivery)
  assert.equal(film.manifest.shots[1].source.asset, 'A2@2')
  assert.equal(trace(last).calls, 4)
  assert.equal(writes, count)
  assert.deepEqual(await mock.list(), before)
})

test('交接使用逐镜方案，已复用、退回或只看历史时不派发旧请求', async () => {
  const frames = replaySteps()
  const rejected = frames.find(s => current(s.project.shots[1])?.verdict === 'rejected').project
  assert.equal(trace(rejected).orchestration.input.strategies[1].request, null)
  const p = frames.at(-1).project
  const t = trace(p)
  const [a, b, c] = t.orchestration.input.strategies
  assert.equal(a.request, null)
  assert.equal(c.reuse.asset, 'A3@1')
  assert.deepEqual(b, strategyFor(p,t,1).output.to_orchestrator)
  assert.equal(strategyFor(p,t,1,p.shots[1].versions[0]).output.to_orchestrator,null)
  assert.deepEqual(t.planning.output.shots[1].review_window.timeline,[72,96])
  assert.deepEqual(attemptRecords(p,'TEXT@1').map(v=>v.response.asset), ['A1@1','A2@1','A3@1','A2@2'])
})

test('未经审核的候选不计入批次复用，非线性重做追溯实际起点', async () => {
  const plan = await mock.send(undefined, {type:'plan',input:mock.sample()})
  let p = await mock.send(plan, {type:'generate',prompts:plan.shots.map(s=>s.prompt)})
  const redo = {type:'regenerate',id:'A2',version:1,prompt:'调整高光',feedback:'反光'}
  p = await mock.send(p,redo)
  assert.equal(trace(p).reuse,0)
  p = await mock.send(p,{type:'approve',id:'A2',version:1})
  p = await mock.send(p,{...redo,prompt:'正面跟拍',feedback:'调整机位'})
  assert.equal(current(p.shots[1]).basedOn,1)
  assert.equal(current(p.shots[1]).version,3)
  assert.equal(current(p.shots[1]).cause,'调整机位')
  assert.equal(p.shots[1].versions[1].cause,'反光')
  delete p.batch
  assert.equal(trace(p).reuse,null)
  assert.equal(trace(p).inBatch,null)
})
