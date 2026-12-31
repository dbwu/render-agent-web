import { type Candidate, type Project } from './domain'
import { mediaFacts } from './mediaFacts'
import { attemptRecords, inspect, strategyFor, type ModuleId } from './trace'
import type { ReplayStep } from './scenarios'
import { recordedAttempts, type CallFrame } from './calls'

export const moduleNames = ['渲染任务管理','渲染规划','镜头渲染策略','渲染任务编排','模型网关','媒体资产管理','视频合成','渲染交付管理']
export const stages:Record<ModuleId,string[]>={
  1:['识别来源','校验文本与规格','分配任务编号','登记输入版本'],
  2:['识别分镜标记','提取跨镜约束','换算帧区间','生成镜头要求单'],
  3:['读取单镜要求','匹配模型能力','确定生成或复用','组装请求参数'],
  4:['解析镜头依赖','并行派发与复用','汇总人工审核','检查合成条件'],
  5:['校验请求参数','提交并记录编号','轮询或查单','返回候选'],
  6:['接收媒体文件','核对文件规格','登记版本与来源','关联审核结果'],
  7:['冻结选段清单','校验帧区间','顺序拼接','检查成片规格'],
  8:['核对发布版本','发送交付通知','跟踪业务回执','确认交付结果']
}
export const stagesFor=(id:ModuleId,step?:ReplayStep | CallFrame)=>id===3 && step?.state==='rejected'
  ?['定位反馈帧','核对原镜头要求','修订机位与曝光','等待确认重做']:stages[id]

export function diagnose(p:Project,index:number,profile:string,take?:Candidate,step?:ReplayStep | CallFrame,edits?:string[],inspectedVersion=0){
  const t=inspect(p,index,profile,edits)
  const film=t.film, state=step?.state
  const frame=step&&'jobs' in step?step:undefined
  const available=(id:ModuleId)=>frame?frame.statuses[id]!=='未执行':!step||id<=Math.max(...p.events.map(e=>Number(e.data?.module)||0),
    step.module,t.calls?5:1, t.passed?6:1,film?7:1)
  const inflight=state==='unknown'||state==='located'
  const submitted=attemptRecords(p,profile)
  const recovered=p.events.some(e=>e.data?.state==='located')
  const requestId=(id:string,v:number)=>'REQ-'+p.id+'-'+id+'-'+v
  const records=inflight?t.rows.map(r=>({shot_id:r.id,version:1,based_on:null,seq:null,request:r.request,
    response:null,review:undefined,feedback:'',change_reason:undefined,current:false})):submitted
  const attempts=frame?recordedAttempts(frame):records.map(a=>{
    const unknown=a.shot_id==='A2'&&state==='unknown'
    const lookup=a.shot_id==='A2'&&recovered
    const request_id=requestId(a.shot_id,a.version)
    const job_id=unknown?null:'JOB-'+p.id+'-'+a.shot_id+'-'+a.version
    const status=unknown?'受理未知':a.response?'生成成功':'生成中'
    const events=['提交请求',...(unknown||lookup?['受理超时']:[]),...(lookup?['原编号查单命中']:[]),
      ...(job_id?['跟踪原任务']:[]),...(a.response?['取回结果']:[])]
    return {...a,request_id,job_id,status,events,lookup_count:Number(lookup),submission_count:1,
      elapsed_seconds:a.response?(a.version>1?19:step?(recovered?32:24):24):step!.seconds-3,simulated_fee:0}
  })
  const latestJob=attempts.filter(a=>a.shot_id===t.row.id).at(-1)
  const outstanding=(id:string)=>frame?.jobs.find(j=>j.shot_id===id&&!p.shots.some(s=>s.id===id&&s.versions.some(v=>v.version===j.version)))
  const attempt=inspectedVersion?attempts.find(a=>a.shot_id===t.row.id&&a.version===inspectedVersion):outstanding(t.row.id)?latestJob:attempts.find(a=>a.shot_id===t.row.id&&a.version===(take?.version??1))
  const deliveryId=step?.deliveryId??film?.delivery
  const awaiting=!!deliveryId&&!film?.delivery
  const receiver='场记 Agent'
  const identity={project_id:'CAR',task_id:p.id,revision:p.revision}
  const envelope={schema_version:1,...identity,delivery_id:deliveryId}
  const notifications=p.exports.flatMap(f=>{
    const id=f.delivery??(f===film?deliveryId:undefined)
    if(!id)return []
    return Array.from({length:f===film&&step?step.sends:1},(_,i)=>({
      ...envelope,type:'render.result',delivery_id:id,receiver,send_no:i+1,video_ref:f.media.ref,
      manifest_ref:f.media.ref+'/manifest',prompt_ref:f.media.ref+'/prompt'
    }))
  })
  const acknowledgement=film?.delivery?{...envelope,type:'render.ack',sender:receiver,accepted:true}:null
  const deliveryStatus=film?.delivery?'已交付':awaiting?'等待回执':film?'待确认发布':'等待合成'
  const reason=frame&&frame.jobs.some(j=>outstanding(j.shot_id))&&!inflight?'已发出 '+attempts.length+' 次生成请求，等待镜头返回或归档。':state==='redispatch'?'已确认修订方案，等待网关受理。':inflight?(state==='unknown'?'A2 受理未知，冻结重复提交。':'已查到原任务，等待三个镜头返回。'):
    awaiting?'通知已发出，等待同一交付编号的业务回执。':state==='queued'?'已确认计划，三个镜头均可独立派发。':t.reason
  if(frame){
    t.calls=attempts.length
    t.inBatch=((p.batch?.generated.length??0)+frame.jobs.filter(j=>outstanding(j.shot_id)===j).length)
    t.rows.forEach((r,i)=>{
      const job=outstanding(r.id)
      r.calls=attempts.filter(a=>a.shot_id===r.id).length
      if(job){
        r.operation=job.version>1?'局部重做':'首次生成'
        r.status=job.response?'待归档':job.status
        r.request=job.request
        r.action='generate'
        r.strategy={...r.strategy,action:'generate',request:job.request,hold_reason:null}
      }else if(state==='redispatch'&&r.id===frame.shot){
        r.operation='局部重做'
        r.status='已排队'
      }else if(!r.calls&&available(4)){
        r.operation='等待派发'
        r.status='已排队'
      }
      Object.assign(t.orchestration.input.candidates[i],{operation:r.operation,review:r.status,calls:r.calls})
    })
    t.orchestration.input.strategies=t.rows.filter(r=>frame.prepared.includes(r.id)).map(r=>r.strategy)
  }else if(inflight||state==='queued'){
    t.inBatch=attempts.length
    t.calls=attempts.length
    t.rows.forEach((r,i)=>{
      r.operation=inflight?'首次生成':'等待派发'
      r.status=attempts[i]?.status??'已排队'
      r.calls=Number(inflight)
      Object.assign(t.orchestration.input.candidates[i],{operation:r.operation,review:r.status,calls:r.calls})
    })
  }
  t.reason=t.orchestration.decision.reason=reason
  const orchestration={input:t.orchestration.input,decision:t.orchestration.decision,output:{...t.orchestration.output,
    calls:t.calls,delivery_id:deliveryId??null,delivery_status:deliveryStatus,notifications:notifications.length,
    requests:attempts.map(a=>({id:a.shot_id,request_id:a.request_id,status:a.status}))}}
  const strategyAt=(i:number,v?:Candidate)=>{
    const s=strategyFor(p,t,i,v)
    const pending=outstanding(t.rows[i].id)
    if((pending&&!v)||(!frame&&inflight)){
      if(pending){
        s.output.request=pending.request
        s.output.candidate=undefined
        s.output.verdict=undefined
        s.output.review_feedback=undefined
        s.decision.promptRule=pending.version>1?'人工调整后提交':'沿用规划文字'
      }
      s.output.request_state='submitted'
      s.decision.policy='跟踪已提交请求'
      s.decision.reasoning[2]='请求已发出，等待网关返回，不重复派发。'
    }
    const proposal=frame?(frame.proposal?.shot===t.rows[i].id&&!pending?frame.proposal.prompt:undefined):state==='rejected'&&t.rows[i].id==='A2'?String(p.events.at(-1)?.data?.proposed_prompt??''):undefined
    return {...s,output:{...s.output,proposed_prompt:proposal}}
  }
  const strategy=strategyAt(index,outstanding(t.row.id)&&(!inspectedVersion||inspectedVersion!==take?.version)?undefined:take)
  const assets=p.shots.flatMap(s=>s.versions.map(v=>({
    ref:v.media.ref,request_id:requestId(s.id,v.version),parent:v.basedOn?s.id+'@'+v.basedOn:null,
    metadata:mediaFacts(v.media.url),url:v.media.url,verdict:v.verdict,feedback:v.feedback,current:v.version===s.current,
    selected:t.rows.some(r=>r.selection?.asset===v.media.ref),
    used_by:p.exports.filter(f=>f.manifest.shots.some(x=>x.source.asset===v.media.ref)).map(f=>f.media.ref)
  })))
  const files=p.exports.map(f=>({ref:f.media.ref,metadata:mediaFacts(f.media.url),sources:f.manifest.shots.map(s=>s.source.asset),
    current:f===film,delivery_id:f.delivery??(f===film?deliveryId:null)}))
  const selected=assets.find(a=>a.ref===take?.media.ref)
  const cuts=film?.manifest.shots??t.orchestration.output.selected
  const finalFile=files.find(f=>f.current)
  const {fps,width,height}=p.output
  const ready=cuts.length===p.shots.length&&cuts.every((c,i)=>{
    const meta=assets.find(a=>a.ref===c.source.asset&&a.selected)?.metadata
    return meta&&meta.fps===fps&&meta.width===width&&meta.height===height&&c.source.range[0]>=0&&c.source.range[1]<=meta.frames&&
      c.range[0]===(cuts[i-1]?.range[1]??0)&&c.range[1]-c.range[0]===c.source.range[1]-c.source.range[0]
  })&&cuts.at(-1)?.range[1]===t.frames
  const facts=finalFile?.metadata
  const checked=facts?facts.frames===t.frames&&facts.width===width&&facts.height===height&&facts.fps===fps&&facts.audioTracks===0:null
  const args=ready?['ffmpeg',...cuts.flatMap(c=>['-i',assets.find(a=>a.ref===c.source.asset)!.metadata!.file]),
    '-filter_complex',cuts.map((c,i)=>'['+i+':v]trim=start_frame='+c.source.range[0]+':end_frame='+c.source.range[1]+',setpts=PTS-STARTPTS[v'+i+'];').join('')+
    cuts.map((_,i)=>'[v'+i+']').join('')+'concat=n='+cuts.length+':v=1:a=0[out]','-map','[out]','-c:v','libx264','-r',String(fps),'-an','output.mp4']:null
  const input={source:step&&frame?.scene!=='workspace'?'场记 Agent':p.id==='DRAFT'?'用户草稿':'工作台',name:p.name,
    ...(t.whole?{full_prompt:p.input.full}:{shots:p.input.prompts.map(prompt=>({prompt}))})}
  const task={...identity,mode:p.input.mode,...t.planning.input}
  const config={profile,input:'text',outputs_per_request:1,media_inputs:0,provider:'Mock Video'}
  const modules={
    1:{input,decision:{idempotency_key:[identity.project_id,p.id,p.revision].join('/'),output_defaults:p.output,
      authorized:!!attempts.length||state==='queued',validation:'文本非空，纯文本样例'},output:task},
    2:t.planning,3:strategy,4:orchestration,
    5:{input:{config,request:attempt?.request??t.row.strategy.request,request_id:attempt?.request_id??null},
      decision:{on_timeout:'lookup_by_request_id',events:attempt?.events??[]},output:{attempt:attempt??null,submissions:attempts.length}},
    6:{input:attempts.map(a=>({request_id:a.request_id,result:a.response})),decision:{selection:'人工审核通过且为当前版本',selected:selected??null},output:{assets,files}},
    7:{input:{cuts,output:p.output},decision:{ready,ffmpeg_example:args,checked},output:{file:finalFile??null,manifest:film?.manifest??null}},
    8:{input:{receiver,film:film?.media.ref??null,manifest:film?.manifest??null},decision:{dedupe:'delivery_id',ack_match:['sender','project_id','task_id','revision','delivery_id'],state:awaiting?'awaiting_ack':film?.delivery?'delivered':film?'waiting_approval':'waiting_film'},
      output:{notifications,acknowledgement}}
  }
  const detail=(id:ModuleId)=>available(id)?{...modules[id],process:stagesFor(id,step)}:{state:'not_reached'}
  const transfers=[
    [1,'① → ②','任务与输出规格',p.id+' · V'+p.revision,task],
    [2,'② → ③','镜头要求单',t.rows.length+' 个镜头',t.planning.output],
    [2,'② → ④','整片时间线',t.frames+' 帧',orchestration.input.timeline],
    [3,'③ → ④','逐镜方案',t.rows.map(r=>r.id+' '+r.action).join(' · '),orchestration.input.strategies],
    [4,'④ → ⑤','实际生成请求',attempts.length+' 次',attempts.map(a=>({request_id:a.request_id,request:a.request}))],
    [5,'⑤ → ⑥','模型返回',assets.length+' 个候选',modules[6].input],
    [6,'⑥ → ④','归档与审核',t.passed+' 镜通过',assets],
    [6,'④ → ③','退回与修订',assets.filter(a=>a.verdict==='rejected').map(a=>a.ref).join('、')||'无退回',assets.filter(a=>a.verdict==='rejected')],
    [4,'④ → ⑦','合成选段',ready?'已锁定':'等待选齐',ready?cuts:null],
    [7,'⑦ → ⑥','成片归档',finalFile?.ref,finalFile],
    [7,'⑦ → ⑧','成片及清单',film?.media.ref,film?.manifest],
    [8,'⑧ → 场记','结果通知',notifications.length+' 次',notifications],
    [8,'⑧ → ④','业务回执',film?.delivery??'暂无回执',acknowledgement]
  ].map(([id,from,name,brief,body])=>({from:String(from),name:String(name),brief:available(id as ModuleId)?String(brief??'等待产物'):'尚未到达',
    body:available(id as ModuleId)?body??null:null}))
  return {trace:t,attempt,attempts,notifications,acknowledgement,deliveryId,deliveryStatus,inflight,awaiting,assets,files,selected,ready,checked,detail,
    orchestration,strategy,strategyAt,available,modules,transfers}
}
