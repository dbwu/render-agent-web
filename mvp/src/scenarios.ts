import { latest, type Project } from './domain'
import { advance, create, deliveryKey, mock, revisionExample } from './mock'
import type { ModuleId } from './trace'

export type Scenario = 'normal' | 'redo' | 'recovery'
export type ReplayStep = {
  module: ModuleId
  title: string
  note: string
  project: Project
  state: 'accepted' | 'planned' | 'prepared' | 'queued' | 'unknown' | 'located'
    | 'generated' | 'review' | 'rejected' | 'regenerated' | 'selected' | 'composed'
    | 'sent' | 'ack_lost' | 'resent' | 'delivered'
  seconds: number
  sends: number
  deliveryId?: string
}

// Each run owns its project. The storage-backed creation flow is never invoked.
export function scenarioSteps(kind: Scenario): ReplayStep[] {
  const p = create(mock.sample(), true)
  const steps: ReplayStep[] = []
  const start = Date.UTC(2026, 11, 31, 2)
  let seconds = 0
  let sends = 0
  let recorded = 0

  function save(module: ModuleId, state: ReplayStep['state'], elapsed: number, title: string, note: string) {
    seconds += elapsed
    if (state === 'sent' || state === 'resent') sends++
    const deliveryId = sends ? deliveryKey(p) : undefined
    p.updated = start + seconds * 1000
    // Retain command details for inspect() and add a trace for transport-only transitions.
    if (p.events.length === recorded) {
      p.events.push({ seq: ++p.seq, time: p.updated, text: title, data: { module, state, note,
        ...(deliveryId && { delivery_id: deliveryId, sends }) } })
    }
    while (recorded < p.events.length) p.events[recorded++].time = p.updated
    steps.push({ module, state, title, note, project: structuredClone(p), seconds, sends, deliveryId })
  }

  // Keep the sample shot slots available to the inspector but reveal the plan event only at ②.
  const plan = p.events.pop()!
  p.seq = 0
  save(1, 'accepted', 0, '受理整片 Prompt', '场记提交了完整的 12 秒广告文案，按纯文本任务 AD-12 受理。')
  p.events.push({ ...plan, seq: ++p.seq })
  save(2, 'planned', 1, '沿用三镜分镜', '原文已标明 3、4、5 秒的切点，按 24 fps 排成连续的 288 帧。')
  save(3, 'prepared', 1, '装配生成请求', '每镜生成一个候选，A2 首秒车标清晰度作为审核条件，保持连续跟拍。')
  save(4, 'queued', 1, '调度三个镜头', '三镜都不依赖前镜尾帧，计划确认后可并行派发。')

  if (kind === 'recovery') {
    save(5, 'unknown', 5, 'A2 提交超时', 'A2 未收到受理响应，无法判定是否已执行，暂停重提以免重复生成。')
    save(5, 'located', 3, '查到原任务', '按原请求编号查到 A2 正在生成，继续跟踪原任务，累计仍为三次提交。')
  }
  advance(p, { type: 'generate', prompts: p.shots.map(s => s.prompt) })
  save(5, 'generated', 24, '收齐三个候选', '三份返回结果均匹配原镜头请求，交给资产模块归档，等待选片。')
  for (const id of ['A1', 'A3']) advance(p, { type: 'approve', id, version: 1 })
  save(6, 'review', 4, '归档候选供审核', '三镜归档后，审核员已选用 A1、A3，A2 还需核对驶出隧道时前 24 帧的车标。')

  if (kind === 'redo') {
    const feedback = '车标被眩光遮挡，希望前 1 秒能看清车标。'
    advance(p, { type: 'reject', id: 'A2', version: 1, feedback })
    p.events.at(-1)!.data!.proposed_prompt = revisionExample
    save(3, 'rejected', 3, '退回 A2 并修订 Prompt', '眩光遮挡车标，仅调整首秒机位和高光控制，保留原切点与 4 秒时长。')
    advance(p, { type: 'regenerate', id: 'A2', version: 1, prompt: revisionExample, feedback })
    save(4, 'regenerated', 19, '仅重做 A2', '只提交修改过的 A2，复用 A1、A3 的已审选段，新候选 A2@2 需重新审核。')
  }
  const version = kind === 'redo' ? 2 : 1
  advance(p, { type: 'approve', id: 'A2', version })
  save(4, 'selected', 3, '锁定三个选段', 'A2@' + version + ' 首秒车标通过人工复核，三镜齐备，按原时间线提交合成。')
  advance(p, { type: 'compose' })
  save(7, 'composed', 6, '合成 12 秒成片', '三个选段连续覆盖 288 帧，输出 FILM@1 和对应清单，等待确认交付。')
  save(8, 'sent', 1, '发送交付通知', '成片与清单已经确认，发出交付通知后仍需等待接收方回执。')
  if (kind === 'recovery') {
    save(8, 'ack_lost', 5, '交付回执丢失', '等待超时，按原交付编号核查仍未找到回执，任务保持待确认。')
    save(8, 'resent', 2, '重发同一通知', '沿用原交付编号供接收方去重，仅重发通知，无需重新生成或合成。')
  }
  advance(p, { type: 'deliver', ref: latest(p)!.media.ref })
  save(8, 'delivered', 1, '核对回执并结单', '接收方确认成片与清单可访问，回执匹配当前交付编号，通知编排模块结单。')
  return steps
}
