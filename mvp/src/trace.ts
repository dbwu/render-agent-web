import { attempts, current, isApproved, latest, total, type Project, type Shot, type Candidate } from './domain'

export type ModuleId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
export const splitPrompt=(text:string)=>text.trim().split(/(?:镜头\s*[123一二三]|第[一二三123]镜)\s*(?:[（(]?\s*\d+\s*秒[）)]?)?\s*[:：，,]?\s*/u)
export function requestFor(p:Project,s:Shot,prompt:string,profile:string) {
  return {profile,prompt,duration_seconds:s.seconds,fps:p.output.fps,size_px:[p.output.width,p.output.height]}
}
export function inspect(p:Project,index:number,profile:string,planEdits?:string[]) {
  const {input,output:{fps,width,height}}=p
  const whole=input.mode==='full'
  const parts=whole?splitPrompt(input.full):[]
  const explicit=parts.length===4&&parts.slice(1).every(s=>s.trim())
  const rawText=whole?input.full:input.prompts.join('\n')
  const origin=!whole?'逐镜原文':explicit?'整片原文分镜':'样片分镜草案'
  const subject=rawText.includes('曜石蓝')&&/SUV/i.test(rawText)?'曜石蓝 SUV':'以输入原文为准'
  const style=rawText.includes('写实')?'写实汽车广告':'汽车广告样片'
  const calls=attempts(p)
  const film=latest(p)
  const batch=p.batch
  const inBatch=batch?.generated.length??(calls===0?0:calls===p.shots.length?calls:null)
  const reuse=batch?.reused.length??(calls<=p.shots.length?0:null)
  const planRef=p.id+'-PLAN@'+p.revision
  const declared=[...input.full.matchAll(/(?:镜头\s*[123一二三]|第[一二三123]镜)\s*[（(]?\s*(\d+(?:\.\d+)?)\s*秒/gu)]
  const problems:string[]=[]
  const expected=whole?input.full.trim().match(/^(?:时长|全长|总长)?\s*(\d+(?:\.\d+)?)\s*秒/):null
  if(expected&&Number(expected[1])!==total(p)) problems.push('原文为 '+expected[1]+' 秒，样片固定 '+total(p)+' 秒')
  let cursor=0
  const rows=p.shots.map((s,i)=>{
    const take=current(s)
    const length=s.seconds*fps
    const range=[cursor,cursor+length]
    cursor+=length
    const planned=take?s.prompt:(planEdits?.[i]??s.prompt).trim()
    if(!planned) problems.push(s.id+' 缺少镜头提示词')
    if(whole&&explicit&&declared.length===p.shots.length&&Number(declared[i][1])!==s.seconds){
      problems.push(s.id+' 原文为 '+declared[i][1]+' 秒，样片固定 '+s.seconds+' 秒')
    }
    const raw=whole?(explicit?parts[i+1].trim():input.full):input.prompts[i]
    const request=requestFor(p,s,take?.prompt??planned,profile)
    const approved=isApproved(s)
    const asset=take?.media.ref
    const reused=!!asset&&!!batch?.reused.includes(asset)
    const generated=!!asset&&!!batch?.generated.includes(asset)
    const action=take?.verdict==='rejected'||!planned?'hold':reused||(approved&&batch&&!generated)?'reuse':'generate'
    const operation=action==='hold'?'暂停派发':!take?'计划生成':reused?'复用已审':generated?(take.version>1?'局部重做':'首次生成'):
        (!batch?'历史候选':approved?'选用已有':'已有候选')
    const status=!take?'未生成':approved?'已通过':take.verdict==='rejected'?'已退回':'待审核'
    const selection=approved?{asset:asset!,range:[0,length]}:null
    const requirement={id:s.id,range,duration_seconds:s.seconds,prompt:planned,review:s.check,
      review_window:s.id==='A2'?{local:[0,fps],timeline:[range[0],range[0]+fps]}:null}
    const strategy={id:s.id,action,review:s.check,plan_ref:planRef,
      request:action==='generate'?request:null,
      reuse:action==='reuse'?selection:null,hold_reason:action==='hold'?take?.feedback||'缺少提示词':null}
    return {id:s.id,seconds:s.seconds,title:s.title,raw,planned,request,range,length,action,operation,status,calls:s.versions.length,strategy,
      approved,selection,asset,requirement,take,check:s.check}
  })
  const valid=problems.length===0
  const canCompose=rows.every(r=>r.approved)&&!film
  const pending=rows.filter(r=>!r.approved)
  const held=pending.filter(r=>r.action==='hold')
  const reason=film?.delivery?'已收到 '+film.delivery+' 对应的业务回执，交付完成。':
    film?'已合成 '+film.media.ref+'，等待确认交付。':
    canCompose?'所有镜头已审核通过，可按选段清单合成。':
    !calls?'尚未提交生成。请在创作视图确认分镜和样片规格。':
    held.length?held.map(r=>r.id).join('、')+' 已退回，等待修改或重新选片，暂不合成。':
    pending.map(r=>r.id).join('、')+' 等待人工审核，全部通过后才能合成。'
  const timeline=rows.map(r=>r.requirement)
  const picked=rows.flatMap(r=>r.selection?[{id:r.id,range:r.range,source:r.selection,prompt:r.request.prompt}]:[])
  const source=whole?{full_prompt:input.full}:{shots:input.prompts.map((prompt,i)=>({id:p.shots[i].id,prompt}))}
  const constraints=['相邻镜头沿用同款车和车漆','A1 → A2 保持行驶方向','A3 允许切换至摄影棚']
  const planning={
    input:{...source,output:{fps,size_px:[width,height]}},
    decision:{origin,subject,style,sample_constraints:constraints,issues:problems,language_model_calls:0,
      source_map:rows.map((r,i)=>({id:r.id,input_text:r.raw,initial:p.shots[i].originalPlan??null,planned:r.planned}))},
    output:{plan_ref:planRef,frames:cursor,shots:timeline}
  }
  const jobRows=rows.map(r=>({shot_id:r.id,operation:r.operation,review:r.status,calls:r.calls,asset:r.asset??null}))
  const orchestration={
    input:{plan_ref:planRef,timeline:rows.map(r=>({id:r.id,range:r.range})),strategies:rows.map(r=>r.strategy),candidates:jobRows},
    decision:{reason,can_compose:canCompose,latest_batch:batch??null},
    output:{selected:picked,manifest:film?.manifest??null,film:film?.media.ref??null,delivery_id:film?.delivery??null,
      calls,compositions:p.exports.length,simulated_fee:0}
  }
  return {rows,row:rows[index],calls,inBatch,reuse,canCompose,reason,planRef,origin,subject,style,explicit,whole,
    valid,problems,constraints,frames:cursor,film,planning,orchestration,passed:picked.length}
}

export function strategyFor(p:Project,trace:ReturnType<typeof inspect>,index:number,version?:Candidate) {
  const r=trace.rows[index]
  const s=p.shots[index]
  const active=version??r.take
  const history=active?.version!==r.take?.version
  const base=active?.basedOn ? s.versions.find(v=>v.version===active.basedOn) : undefined
  const request=active?requestFor(p,s,active.prompt,r.request.profile):r.request
  const action=history?'history':r.action
  const policy=history?'历史请求，仅供查看':action==='hold'?'暂停派发':action==='reuse'?'复用审核选段':
    active?'已执行生成':'计划生成'
  const promptRule=!r.planned?'待补全':request.prompt===r.planned?'沿用规划文字':base?.prompt===request.prompt?'沿用上一候选文字':'人工调整后提交'
  const reasoning=[
    '演示只提供 '+request.profile+' 文生视频模式。输入不绑定参考图、白模或前镜尾帧。',
    '按样片预设生成 '+s.seconds+' 秒连续画面，每次只取 1 个候选。审核时间窗不另拆镜。',
    history?'预览旧版不改变当前选段。':action==='hold'?'尚未满足派发条件，不自动重试。':
      action==='reuse'?'本镜沿用已审候选和源区间，不重复提交。':
      active?'本次请求已经返回候选，是否选用由人工决定。':'确认计划、预算及授权后才可交给执行模块。'
  ]
  return {
    input:{plan_ref:trace.planRef,shot:r.requirement,based_on:base?.media.ref,feedback:active?.cause},
    decision:{action,policy,promptRule,reasoning},
    output:{shot_id:s.id,to_orchestrator:history?null:r.strategy,request,request_state:active?'recorded':r.planned?'preview':'incomplete',
      candidate:active?.media.ref,review:s.check,verdict:active?.verdict,review_feedback:active?.feedback||undefined}
  }
}

export function attemptRecords(p:Project,profile:string) {
  return p.shots.flatMap(s=>s.versions.map(v=>{
    const event=p.events.find(e=>
      (e.action==='generate'&&v.version===1) ||
      (e.action==='regenerate'&&e.data?.id===s.id&&(e.data.batch as Project['batch'])?.generated.includes(v.media.ref)))
    return {shot_id:s.id,version:v.version,based_on:v.basedOn??null,seq:event?.seq??null,
      request:requestFor(p,s,v.prompt,profile),response:{asset:v.media.ref,frames:s.seconds*p.output.fps,simulation:true},
      review:v.verdict,feedback:v.feedback,change_reason:v.cause,current:s.current===v.version}
  })).sort((a,b)=>(a.seq??0)-(b.seq??0))
}
