import { current, isApproved, latest, type Candidate, type Project } from './domain'
import { inspect, requestFor, type ModuleId } from './trace'
import { mediaFacts } from './mediaFacts'
import { scenarioSteps, type Scenario } from './scenarios'

export type CallStatus='未执行'|'执行中'|'已完成'|'已复用'|'异常'|'恢复中'|'待审核'|'等待回执'
type Data=Record<string,unknown>
export interface TraceCall {
  index:number
  id:string
  module:ModuleId
  from:ModuleId|string
  to:ModuleId|string
  title:string
  note:string
  state:string
  inputLabel:string
  outputLabel:string
  input:Data
  decision:string
  output:Data
  parent?:number
  status:CallStatus
  seconds:number
  shot?:string
  version?:number
}
interface Job {
  request_id:string
  job_id:string|null
  request:ReturnType<typeof requestFor>
  shot_id:string
  version:number
  based_on:number|null
  seq:number
  started:number
  received?:number
  lookup_count:number
  status:string
  response:{asset:string;frames:number;simulation:true}|null
  events:string[]
}
export interface CallFrame extends TraceCall {
  project:Project
  sends:number
  deliveryId?:string
  jobs:Job[]
  statuses:Record<ModuleId,CallStatus>
  scene:Scenario|'workspace'
  proposal?:{shot:string;prompt:string}
  prepared:string[]
}

const copy=<T>(x:T):T=>JSON.parse(JSON.stringify(x))
export function extractCall(frame:CallFrame):TraceCall {
  const {project,sends,deliveryId,jobs,statuses,scene,proposal,prepared,...call}=frame
  return call
}
export function replayCalls(scene:Scenario,profile:string){
  return buildCalls(scenarioSteps(scene).at(-1)!.project,profile,scene)
}

// Expand the command log, never the final verdict, to obtain a snapshot at each handoff.
// Transport times and provider activity are simulated. Nothing is written to the task.
export function buildCalls(source:Project,profile:string,scene:CallFrame['scene']='workspace'):CallFrame[]{
  if(!source.events.length)return []
  const p=copy(source)
  p.exports=[]
  p.readyFilm=false
  p.events=[]
  p.seq=0
  p.batch=undefined
  p.name=p.input.name
  for(const s of p.shots){
    s.versions=[]
    s.current=0
    s.prompt=s.originalPlan??s.prompt
  }
  const steps:CallFrame[]=[]
  const jobs:Job[]=[]
  const statuses:CallFrame['statuses']={1:'未执行',2:'未执行',3:'未执行',4:'未执行',5:'未执行',6:'未执行',7:'未执行',8:'未执行'}
  const prepared:string[]=[]
  const origin=scene==='workspace'?'工作台':'场记 Agent'
  const start=source.events[0].time
  let seconds=0,sends=0,deliveryId:string|undefined,proposal:CallFrame['proposal']
  type Entry=Omit<TraceCall,'id'|'index'|'seconds'|'decision'|'status'> & {status?:CallStatus;elapsed?:number}
  function emit(entry:Entry){
    const {elapsed=1,status='已完成',...detail}=entry
    const index=steps.length
    seconds+=elapsed
    const id='C'+String(index+1).padStart(2,'0')
    const call={...detail,id,index,seconds,status,decision:entry.note}
    statuses[entry.module]=status
    p.updated=start+seconds*1000
    p.events.push({time:p.updated,text:entry.title,seq:++p.seq,data:call})
    steps.push(copy({...call,project:p,jobs,statuses,scene,sends,deliveryId,proposal,prepared}))
    return index
  }
  const identity={project_id:'CAR',task_id:p.id,revision:p.revision}
  const planning=inspect(p,1,profile).planning
  const accepted=emit({module:1,from:origin,to:2,state:'accepted',elapsed:0,title:'受理广告任务',
    inputLabel:p.input.mode==='full'?'整片 Prompt':'逐镜 Prompt',outputLabel:p.id+' · V'+p.revision,
    input:planning.input,output:{...identity,...planning.input},note:'检查文字与输出规格，按任务编号和输入版本去重。'})
  const planned=emit({module:2,from:1,to:3,parent:accepted,state:'planned',title:'确定分镜与时间线',
    inputLabel:p.id,outputLabel:p.shots.length+' 镜 · '+planning.output.frames+' 帧',
    input:planning.input,output:planning.output,note:planning.decision.origin+'，按 '+p.output.fps+' fps 固定各镜切点。'})
  let dispatch=planned,selection=planned,composed=planned,archive=planned,feedbackCall:number|undefined
  const assetCall=new Map<string,number>()
  function prepare(i:number,candidate:Candidate,parent:number,feedback?:string){
    const s=p.shots[i],shot=s.id,version=candidate.version
    const redo=version>1
    if(!prepared.includes(shot))prepared.push(shot)
    if(redo)proposal={shot,prompt:candidate.prompt}
    return emit({module:3,from:redo?4:2,to:4,parent,shot,version,state:redo?'rejected':'prepare_'+shot,
      title:redo?'修订 '+shot+' 的生成方案':'装配 '+shot+' 的生成请求',status:redo||i===p.shots.length-1?'已完成':'执行中',
      inputLabel:redo?shot+' 反馈与原要求':shot+' · '+s.seconds+' 秒',outputLabel:shot+' V'+version+' · '+profile,
      input:{requirement:planning.output.shots[i],feedback,base:candidate.basedOn},
      note:redo?(scene==='redo'?'前标被眩光遮挡。改用正面机位并限制高光，保留 4 秒时长和原切点。':'仅替换该镜头的请求文字，保留时间线与已审选段。'):
        '沿用确认后的单镜要求，每次文生视频请求生成一个候选。'+s.check,
      output:{shot_id:shot,version,request:requestFor(p,s,candidate.prompt,profile)}})
  }
  function generate(indices:number[],redo:boolean,feedback?:string){
    const batch=indices.map(i=>{
      const s=p.shots[i],version=s.versions.length+1
      const v=source.shots[i].versions.find(x=>x.version===version)!
      if(!redo)s.prompt=v.prompt
      const parent=prepare(i,v,redo?feedbackCall??assetCall.get(current(s)?.media.ref??'')??selection:planned,feedback)
      return {i,s,v,parent,version,shot:s.id}
    })
    const reuse=p.shots.filter((s,i)=>!indices.includes(i)&&isApproved(s))
    const reused=reuse.map(s=>current(s)!.media.ref)
    p.batch={generated:[],reused:[]}
    if(redo){
      statuses[2]='已复用'
      p.readyFilm=false
      deliveryId=undefined
      sends=0
      for(const s of reuse){
        const ref=current(s)!.media.ref
        p.batch.reused.push(ref)
        emit({module:4,from:3,to:7,parent:batch[0].parent,shot:s.id,version:s.current,status:'已复用',
          state:'reuse_'+s.id,title:'复用 '+ref+' 的已审选段',inputLabel:ref+' 已通过',outputLabel:'沿用 '+ref,
          input:{asset:ref,verdict:'approved'},note:'选段已通过审核，时间线保持不变，跳过模型调用，保留给后续合成。',
          output:{asset:ref,range:[0,s.seconds*p.output.fps],submitted:false}})
      }
    }
    dispatch=emit({module:4,from:3,to:5,parent:batch.at(-1)!.parent,state:redo?'redispatch':'queued',
      shot:redo?batch[0].shot:undefined,status:'执行中',title:redo?'仅派发 '+batch[0].shot:'并行派发三个镜头',
      inputLabel:batch.length+' 份生成方案',outputLabel:batch.length+' 个生成任务',
      input:{strategies:batch.map(b=>steps[b.parent].id),reused},
      note:redo?'原规划与其他已审镜头继续使用，仅派发新候选。':'三镜不依赖前镜尾帧，可并行提交。时间线按网关收到请求的顺序展示。',
      output:{generate:batch.map(b=>b.shot),reused}})
    const pending=batch.map(({i,s,v,version,shot})=>{
      const suffix=p.id+'-'+shot+'-'+version
      const delayed=scene==='recovery'&&shot==='A2'
      const request_id='REQ-'+suffix
      const job:Job={shot_id:shot,version,seq:p.seq+1,request_id,request:requestFor(p,s,v.prompt,profile),based_on:v.basedOn??null,
        job_id:delayed?null:'JOB-'+suffix,status:delayed?'待受理':'生成中',lookup_count:0,started:seconds+1,response:null,events:['提交请求']}
      jobs.push(job)
      const parent=emit({module:5,from:4,to:'模型服务',parent:dispatch,state:'submit_'+shot+'_'+version,shot,version,status:'执行中',
        title:'提交 '+shot+' V'+version,inputLabel:profile+' · '+shot,outputLabel:request_id,
        note:'本次提交占用一次生成额度。保留请求编号，用于后续轮询与查单。',
        input:{request_id,request:job.request},output:{request_id,job_id:job.job_id,status:job.status}})
      return {i,s,v,job,parent,version,shot}
    })
    if(scene==='recovery'){
      const item=pending.find(x=>x.shot==='A2')!
      const job=item.job
      const request_id=job.request_id
      job.status='受理未知'
      job.events.push('受理超时')
      const fault=emit({module:5,from:'模型服务',to:4,parent:item.parent,shot:'A2',version:1,state:'unknown',status:'异常',elapsed:5,
        title:'A2 受理响应超时',inputLabel:request_id,outputLabel:'受理未知 · 暂停重提',
        input:{request_id},note:'未收到受理结果，不能判定生成失败。保留原请求，先核查状态。',output:{request_id,job_id:null,retry:false}})
      job.status='生成中'
      job.lookup_count++
      job.job_id='JOB-'+p.id+'-A2-1'
      job.events.push('原编号查单命中')
      item.parent=emit({module:5,from:4,to:'模型服务',parent:fault,shot:'A2',version:1,state:'located',status:'恢复中',elapsed:3,
        title:'按原请求查到 A2',inputLabel:request_id,outputLabel:job.job_id,
        input:{request_id,operation:'lookup'},note:'查到原任务仍在执行，继续跟踪同一任务。生成请求总数仍为三次。',
        output:{request_id,job_id:job.job_id,submission_count:1}})
    }
    for(const {s,v,job,parent,shot,version} of pending){
      const ref=v.media.ref
      job.response={asset:ref,frames:s.seconds*p.output.fps,simulation:true}
      job.status='生成成功'
      job.received=seconds+(job===pending[0].job?15:1)
      job.events.push('轮询成功','取回结果')
      const received=emit({module:5,from:'模型服务',to:6,parent,shot,version,state:'result_'+shot+'_'+version,
        status:jobs.every(j=>j.response)?'已完成':'执行中',elapsed:job.received-seconds,
        title:'取回 '+ref+' 视频',inputLabel:job.job_id!,outputLabel:ref+' · 待归档',
        input:{job_id:job.job_id,request_id:job.request_id},output:job.response,
        note:'请求与模型任务号匹配，返回视频文件。此时尚未登记为可选资产。'})
      s.versions.push({version,media:v.media,prompt:v.prompt,feedback:'',verdict:'pending',basedOn:v.basedOn,cause:v.cause})
      s.current=version
      p.batch!.generated.push(ref)
      proposal=undefined
      const stored=emit({module:6,from:5,to:4,parent:received,shot,version,state:redo?'regenerated':'archive_'+shot,status:'待审核',
        title:'归档 '+ref+' 并送审',inputLabel:ref+' · 源文件',outputLabel:ref+' · 待审核',
        input:{request_id:job.request_id,media:v.media},output:{asset:ref,metadata:mediaFacts(v.media.url),based_on:v.basedOn,review:'pending'},
        note:'核对视频规格并登记资产来源。新候选须单独审核，旧版本仍可追溯。'})
      assetCall.set(ref,stored)
    }
    feedbackCall=undefined
  }
  function deliver(){
    const f=latest(p)!
    deliveryId=source.exports.find(x=>x.media.ref===f.media.ref)!.delivery
    const envelope={...identity,delivery_id:deliveryId}
    const notification={...envelope,type:'render.result',receiver:'场记 Agent',video_ref:f.media.ref,manifest_ref:f.media.ref+'/manifest'}
    sends=1
    let sent=emit({module:8,from:6,to:'场记 Agent',parent:archive,state:'sent',status:'等待回执',
      title:'发送交付通知',inputLabel:f.media.ref+' 与清单',outputLabel:deliveryId!,
      input:{manifest:f.manifest,approved:true},note:'发布版本已经确认，发送结果通知。业务回执匹配后才能完成交付。',output:{...notification,send_no:sends}})
    if(scene==='recovery'){
      const lost=emit({module:8,from:'场记 Agent',to:4,parent:sent,state:'ack_lost',status:'异常',elapsed:5,
        title:'等待业务回执超时',inputLabel:deliveryId!,outputLabel:'回执未找到',input:envelope,
        note:'查询原交付编号仍无回执，保持待确认状态，禁止重复生成或合成。',output:{ack:null,state:'awaiting_ack'}})
      sends++
      sent=emit({module:8,from:4,to:'场记 Agent',parent:lost,state:'resent',status:'恢复中',elapsed:2,
        title:'沿用交付编号重发通知',inputLabel:deliveryId!,outputLabel:'第 2 次通知',
        input:envelope,note:'沿用同一成片、清单和交付编号，接收方按编号去重。',output:{...notification,send_no:sends}})
    }
    f.delivery=deliveryId
    emit({module:8,from:'场记 Agent',to:4,parent:sent,state:'delivered',title:'确认业务回执',
      inputLabel:'render.ack',outputLabel:'交付完成',input:{...envelope,type:'render.ack',sender:'场记 Agent',accepted:true},
      note:'接收方、项目、任务、版本和交付编号均匹配，通知编排模块结单。',output:{...envelope,state:'delivered'}})
  }
  for(const event of source.events){
    const {action,data}=event
    if(action==='generate')generate(p.shots.map((_,i)=>i),false)
    if(action==='rename'){
      p.name=String(data?.name??source.name)
      emit({module:1,from:'工作台',to:'任务记录',parent:accepted,state:'renamed',title:'修改任务名称',
        inputLabel:p.id,outputLabel:p.name,input:{name:p.name},output:{...identity,name:p.name},note:'仅更新任务名称，保留已有执行结果。'})
    }
    if(action==='approve'||action==='reject'||action==='regenerate'){
      const i=p.shots.findIndex(s=>s.id===data?.id)
      const s=p.shots[i]
      const v=s?.versions.find(x=>x.version===data?.version)
      if(!v)continue
      p.readyFilm=false
      sends=0
      deliveryId=undefined
      const ref=v.media.ref,shot=s.id,version=v.version
      const feedback=String(data?.feedback??'')
      if(feedback)v.feedback=feedback
      if(action==='regenerate'){
        generate([i],true,feedback||v.feedback)
        continue
      }
      if(action==='reject'){
        v.verdict='rejected'
        feedbackCall=emit({module:4,from:'人工审核',to:3,parent:assetCall.get(ref),shot,version,state:'returned',status:'待审核',
          title:'退回 '+ref,inputLabel:ref+' 审核意见',outputLabel:shot+' 修订要求',
          input:{asset:ref,review:s.check,feedback},output:{asset:ref,feedback,selected:false},
          note:feedback+' 暂停合成，交给镜头渲染策略模块。'})
      }else{
        feedbackCall=undefined
        const old=current(s)
        if(old&&old!==v&&old.verdict==='approved')old.verdict='pending'
        s.current=v.version
        v.verdict='approved'
        const ready=p.shots.every(isApproved)
        if(ready)statuses[6]='已完成'
        const approved=emit({module:4,from:'人工审核',to:'选段清单',parent:assetCall.get(ref),shot,version,
          state:'approved_'+ref,status:ready?'执行中':'待审核',title:'审核通过 '+ref,inputLabel:ref+' 审核结果',
          outputLabel:ref+' 已选定',input:{asset:ref,check:s.check,verdict:'approved'},
          note:'仅选用当前确认的版本。'+(ready?'全部镜头已审，可核对合成清单。':'仍有镜头未确认，暂不合成。'),
          output:{asset:ref,range:[0,s.seconds*p.output.fps],approved:p.shots.filter(isApproved).length}})
        if(ready){
          const cuts=inspect(p,i,profile).orchestration.output.selected
          selection=emit({module:4,from:6,to:7,parent:approved,state:'selected',title:'锁定合成清单',
            inputLabel:'全部选段已通过',outputLabel:cuts.map(c=>c.source.asset).join(' + '),
            input:{plan_ref:planning.output.plan_ref,assets:cuts.map(c=>c.source.asset)},output:{cuts},
            note:'逐镜核对已审版本与帧区间，按原切点提交合成。'})
        }
      }
    }
    if(action==='compose'){
      const f=copy(source.exports[p.exports.length])
      delete f.delivery
      p.exports.push(f)
      p.readyFilm=true
      composed=emit({module:7,from:4,to:6,parent:selection,state:'composed',elapsed:6,title:'合成广告成片',
        inputLabel:f.manifest.shots.map(s=>s.source.asset).join(' + '),outputLabel:f.media.ref+' · '+f.manifest.output.frames+' 帧',
        input:{shots:f.manifest.shots,output:p.output},output:{video:f.media,manifest:f.manifest},
        note:'校验源区间及目标帧覆盖，按时间线顺序拼接无声样片。'})
      const facts=mediaFacts(f.media.url)
      archive=emit({module:6,from:7,to:8,parent:composed,state:'film_archived',title:'登记成片与来源',
        inputLabel:f.media.ref,outputLabel:'成片与发布清单',input:{media:f.media,metadata:facts},
        output:{ref:f.media.ref,source:f.manifest.shots.map(x=>x.source.asset),manifest_ref:f.media.ref+'/manifest'},
        note:'核对帧数和视频规格，记录本次成片实际使用的候选版本。'})
    }
    if(action==='deliver')deliver()
  }
  return steps
}

export function recordedAttempts(frame:CallFrame){
  return frame.jobs.map(j=>{
    const shot=frame.project.shots.find(s=>s.id===j.shot_id)!
    const v=shot.versions.find(x=>x.version===j.version)
    return {...j,submission_count:1,simulated_fee:0,elapsed_seconds:(j.received??frame.seconds)-j.started,
      current:j.version===shot.current,review:v?.verdict,feedback:v?.feedback??'',change_reason:v?.cause}
  })
}
