import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { scenarioSteps } = await vite.ssrLoadModule('/src/scenarios.ts')
const { replayCalls, extractCall, buildCalls } = await vite.ssrLoadModule('/src/calls.ts')
const { diagnose } = await vite.ssrLoadModule('/src/diagnostics.ts')
const { attempts, current, isApproved, latest } = await vite.ssrLoadModule('/src/domain.ts')
const { revisionExample } = await vite.ssrLoadModule('/src/mock.ts')
const at = (steps, state) => steps.find(s => s.state === state)

for (const kind of ['normal', 'redo', 'recovery']) {
  test(kind + ' · ordered handoffs, selected assets and confirmed delivery', () => {
    const steps = scenarioSteps(kind)
    assert.deepEqual(steps.map(s => [s.module, s.state]), [
      [1, 'accepted'], [2, 'planned'], [3, 'prepared'], [4, 'queued'],
      ...(kind === 'recovery' ? [[5, 'unknown'], [5, 'located']] : []),
      [5, 'generated'], [6, 'review'],
      ...(kind === 'redo' ? [[3, 'rejected'], [4, 'regenerated']] : []),
      [4, 'selected'], [7, 'composed'], [8, 'sent'],
      ...(kind === 'recovery' ? [[8, 'ack_lost'], [8, 'resent']] : []),
      [8, 'delivered'],
    ])
    const final = steps.at(-1)
    const film = latest(final.project)
    assert.equal(attempts(final.project), kind === 'redo' ? 4 : 3)
    assert.equal(final.project.exports.length, 1)
    assert.equal(final.sends, kind === 'recovery' ? 2 : 1)
    assert.equal(film.delivery, 'DEL-AD-12-1')
    assert.equal(film.manifest.output.frames, 288)
    assert.deepEqual(film.manifest.shots.map(s => s.source.asset),
      ['A1@1', kind === 'redo' ? 'A2@2' : 'A2@1', 'A3@1'])
    assert.ok(at(steps, 'generated').project.shots.every(s => current(s).verdict === 'pending'))
    assert.deepEqual(at(steps, 'review').project.shots.map(isApproved), [true, false, true])
    assert.ok(at(steps, 'selected').project.shots.every(isApproved))
    assert.equal(latest(at(steps, 'selected').project), undefined)
    for (const [i, step] of steps.entries()) {
      assert.equal(step.project.id, 'AD-12')
      assert.ok(step.title && step.note)
      assert.ok(!i || step.seconds > steps[i - 1].seconds)
      assert.equal(step.project.updated, steps[0].project.updated + step.seconds * 1000)
      assert.equal(step.deliveryId, step.sends ? film.delivery : undefined)
      if (step !== final) assert.equal(latest(step.project)?.delivery, undefined)
    }
  })
}

test('redo keeps the rejected take, changes only A2 and waits for new approval', () => {
  const steps = scenarioSteps('redo')
  const rejected = at(steps, 'rejected').project
  const regenerated = at(steps, 'regenerated').project
  const old = current(rejected.shots[1])
  const next = current(regenerated.shots[1])
  assert.equal(attempts(rejected), 3)
  assert.equal(old.verdict, 'rejected')
  assert.equal(next.basedOn, old.version)
  assert.equal(next.cause, old.feedback)
  assert.equal(next.prompt, revisionExample)
  assert.equal(next.verdict, 'pending')
  assert.deepEqual(regenerated.shots[1].versions[0], old)
  assert.deepEqual(regenerated.batch, { generated: ['A2@2'], reused: ['A1@1', 'A3@1'] })
  assert.equal(latest(steps.at(-1).project).manifest.shots[1].prompt, revisionExample)
})

test('recovery looks up A2 without a duplicate job, then retries only the notification', () => {
  const steps = scenarioSteps('recovery')
  for (const state of ['unknown', 'located']) assert.equal(attempts(at(steps, state).project), 0)
  const generated = at(steps, 'generated').project
  assert.deepEqual(generated.shots.map(s => s.versions.length), [1, 1, 1])
  assert.deepEqual(steps.filter(s => s.sends).map(s => s.sends), [1, 1, 2, 2])
  const film = latest(at(steps, 'composed').project)
  for (const state of ['sent', 'ack_lost', 'resent']) assert.deepEqual(latest(at(steps, state).project), film)
})

test('replay is deterministic, has isolated snapshots and never accesses creation storage', () => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => assert.fail('storage access') })
  try {
    const steps = scenarioSteps('redo')
    assert.deepEqual(steps, scenarioSteps('redo'))
    const old = at(steps, 'review').project
    current(old.shots[1]).feedback = '测试'
    old.events[0].data.state = '测试'
    const final = steps.at(-1).project
    assert.notEqual(final.shots[1].versions[0].feedback, '测试')
    assert.equal(final.events[0].data.state, 'accepted')
  } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  }
})

function inspectStep(step, i=1) {
  return diagnose(step.project, i, 'TEXT@1', current(step.project.shots[i]), step)
}

test('各阶段仅暴露已经到达的模块，回退无后续产物', () => {
  const steps = scenarioSteps('redo')
  const end = inspectStep(steps.at(-1))
  for(let id=1;id<=8;id++){
    const detail = end.detail(id)
    for(const field of ['input','process','decision','output']) assert.ok(field in detail)
  }
  assert.equal(end.ready,true)
  assert.equal(end.checked,true)
  assert.deepEqual(end.files[0].sources,['A1@1','A2@2','A3@1'])
  assert.equal(end.assets.find(a=>a.ref==='A2@2').parent,'A2@1')
  const rejected = inspectStep(at(steps,'rejected'))
  assert.equal(rejected.strategy.output.proposed_prompt,revisionExample)
  assert.equal(rejected.trace.passed,2)
  assert.equal(rejected.ready,false)
  assert.equal(rejected.available(6),true)
  assert.deepEqual(rejected.detail(7),{state:'not_reached'})
  const start=inspectStep(steps[0])
  assert.deepEqual(start.detail(2),{state:'not_reached'})
  assert.equal(start.transfers.filter(t=>t.body).length,1)
  assert.equal(start.notifications.length,0)
})

test('查单、回执丢失与重发状态不重复生成，不提前确认', () => {
  const steps = scenarioSteps('recovery')
  const [unknown,located,generated,sent,lost,resent,done]=['unknown','located','generated','sent','ack_lost','resent','delivered'].map(k=>inspectStep(at(steps,k)))
  assert.equal(unknown.trace.calls,3)
  assert.equal(unknown.attempt.job_id,null)
  assert.equal(unknown.attempt.request_id,located.attempt.request_id)
  assert.equal(located.attempt.job_id,generated.attempt.job_id)
  assert.equal(located.attempt.lookup_count,1)
  assert.equal(located.assets.length,0)
  assert.equal(generated.assets.length,3)
  for(const stage of [sent,lost,resent]){
    assert.equal(stage.acknowledgement,null)
    assert.equal(stage.modules[8].decision.state,'awaiting_ack')
    assert.equal(stage.orchestration.output.calls,3)
  }
  assert.deepEqual(done.notifications.map(n=>n.delivery_id),[done.deliveryId,done.deliveryId])
  assert.equal(done.acknowledgement.delivery_id,done.deliveryId)
})

for (const [scene, count, sends] of [['normal',3,1],['redo',4,1],['recovery',3,2]]){
  test(scene+' · 每次调用都关联单独的快照和已经发生的上游调用',()=>{
    const frames=replayCalls(scene,'TEXT@1')
    const calls=frames.map(extractCall)
    const seen=new Set()
    assert.equal(new Set(calls.map(c=>c.module)).size,8)
    assert.equal(new Set(calls.map(c=>c.id)).size,frames.length)
    for(const [i,f] of frames.entries()){
      const d=inspectStep(f)
      seen.add(f.module)
      assert.equal(f.index,i)
      assert.equal(f.project.events.length,i+1)
      assert.equal(f.statuses[f.module],f.status)
      assert.ok(f.parent===undefined||f.parent<f.index)
      assert.equal(calls[i].project,undefined)
      assert.equal(d.attempts.length,calls.slice(0,i+1).filter(c=>c.state.startsWith('submit_')).length)
      assert.equal(d.assets.length,calls.slice(0,i+1).filter(c=>c.state.startsWith('archive_')||c.state==='regenerated').length)
      for(let m=1;m<=8;m++) assert.equal(d.available(m),seen.has(m))
      if(f.state!=='delivered')assert.equal(d.acknowledgement,null)
    }
    const final=inspectStep(frames.at(-1))
    assert.equal(final.notifications.length,sends)
    assert.equal(final.attempts.length,count)
    assert.equal(final.files.length,1)
    assert.equal(final.checked,true)
    assert.ok(final.acknowledgement)
  })
}

test('生成结果、资产入库、选用版本和重做分别有据可查',()=>{
  const frames=replayCalls('redo','TEXT@1')
  const before=at(frames,'result_A2_1'),archived=at(frames,'archive_A2')
  assert.equal(inspectStep(before).attempt.response.asset,'A2@1')
  assert.equal(current(before.project.shots[1]),undefined)
  assert.equal(current(archived.project.shots[1]).verdict,'pending')
  assert.equal(at(frames,'returned').project.shots[1].versions[0].verdict,'rejected')
  assert.equal(at(frames,'rejected').output.request.prompt,revisionExample)
  assert.deepEqual(frames.filter(f=>f.status==='已复用').map(f=>f.shot),['A1','A3'])
  const submit=at(frames,'submit_A2_2')
  assert.equal(submit.jobs.length,4)
  assert.equal(inspectStep(submit).attempt.version,2)
  assert.equal(current(submit.project.shots[1]).version,1)
  const second=at(frames,'regenerated')
  assert.equal(current(second.project.shots[1]).version,2)
  assert.equal(inspectStep(second).trace.passed,2)
  assert.deepEqual(inspectStep(frames.at(-1)).files[0].sources,['A1@1','A2@2','A3@1'])
})

test('两组异常都保留原编号和当时状态',()=>{
  const frames=replayCalls('recovery','TEXT@1')
  const error=at(frames,'unknown'),lookup=at(frames,'located')
  assert.deepEqual([error.statuses[5],lookup.statuses[5]],['异常','恢复中'])
  assert.equal(error.jobs[1].job_id,null)
  assert.ok(lookup.jobs[1].job_id)
  assert.equal(lookup.parent,error.index)
  assert.equal(error.jobs[1].request_id,lookup.jobs[1].request_id)
  assert.equal(at(frames,'ack_lost').statuses[8],'异常')
  assert.equal(at(frames,'resent').statuses[8],'恢复中')
  assert.equal(at(frames,'sent').deliveryId,at(frames,'resent').deliveryId)
  assert.equal(inspectStep(at(frames,'resent')).acknowledgement,null)
})

test('创作任务的历史重建不会修改原记录',()=>{
  const p=at(scenarioSteps('redo'),'regenerated').project
  const before=structuredClone(p)
  const frames=buildCalls(p,'TEXT@1')
  assert.equal(frames.at(-1).scene,'workspace')
  assert.equal(frames.at(-1).state,'regenerated')
  assert.deepEqual(p,before)
  assert.equal(frames[0].project.shots[1].current,0)
  assert.deepEqual(frames.at(-1).project.shots,p.shots)
})
