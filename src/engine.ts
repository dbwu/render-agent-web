import {timeline,type Project} from './projects'

export const modules = ['任务与授权','渲染规划','镜头渲染策略','渲染任务编排','模型网关','媒体资产管理','预演与视频合成','渲染交付管理']
export const modes = {repair:'局部修复',normal:'正常生成',recover:'异常恢复'}
export type Mode=keyof typeof modes
export const phases={review:'待审核',repair:'待修复',ready:'待交付',lost:'回执超时',done:'已交付'}
export interface Call {
  seq:number; module:number; parent:number|null; title:string
  input:string; process:string; basis:string; output:string
  status:'完成'|'待复核'|'超时'; version:number
}
type Decision={version:number; approved:boolean; note:string; checklist:string[]; reviewer:string}
export interface Run {
  mode:Mode; phase:keyof typeof phases; version:number
  calls:Call[]; decisions:Decision[]; checks:string[]; note:string
}
export function faulty(r:Run, v=r.version){return r.mode==='repair'&&v===1}
export const pad=(n:number)=>String(n).padStart(2,'0')
export function candidate(p:Project,v:number){return p.id+' / V'+pad(v)}
export function generationCount(r:Run){return r.calls.filter(c=>c.module===5).length}
export function deliveryId(p:Project,r:Run){return p.id+'-'+r.mode+'-V'+pad(r.version)}
function add(r:Run,module:number,parent:number|null,title:string,input:string,process:string,basis:string,output:string,status:Call['status']='完成'){
  const seq=r.calls.length+1
  r.calls.push({seq,module,parent,title,input,process,basis,output,status,version:r.version})
  return seq
}
function makeShot(p:Project,r:Run,i:number,parent:number,repair=false){
  const s=timeline(p)[i]
  const source=s.material+(repair?'。修订要求 · '+p.issue.remedy:'')
  const ref=s.id+'@'+r.version
  const range='['+s.begin+', '+s.end+')'
  if(s.source==='clip')return add(r,6,parent,'复用 '+s.id+' · '+s.name,source,'校验授权、选段与目标帧范围。','已核准的素材可直接剪辑。',ref+' → '+range)
  const geometry=s.source==='geometry'
  const exec=add(r,geometry?7:5,parent,(geometry?'白模预演 ':'生成 ')+s.id+' · '+s.name,source+' · '+s.seconds+' 秒 · '+p.fps+' fps',
    geometry?'载入简化几何，采样相机轨迹并检查净空。':'核对时长和画幅，模拟提交请求并取得结果。',repair?p.issue.remedy:p.why,ref+' · '+(s.end-s.begin)+' 帧')
  return add(r,6,exec,'登记 '+s.id+' 素材',ref,'绑定素材版本、来源和时间区间。','保留每次制作结果供复核。',ref+' → '+range)
}
function compose(p:Project,r:Run,parent:number){
  const updated=p.issue.cause==='export'?-1:p.issue.shot
  const refs=p.shots.map((s,i)=>s.id+'@'+(i===updated?r.version:1))
  const name=candidate(p,r.version)
  const operation=add(r,7,parent,p.shots.length===1?'整理单镜输出':'合成选段',refs.join('  +  '),
    r.version>1&&p.issue.cause==='export'?p.issue.remedy:'按时间线导出 '+p.size.join(' × ')+' 画面，保留素材映射。',p.strategy,name+' · '+timeline(p).at(-1)!.end+' 帧')
  add(r,6,operation,'提取质检证据',name+' · F'+p.issue.focus.join(' / F'),'按当前版本提取核对帧，关联原始要求。'+(faulty(r)?p.issue.evidence:''),
    p.checks.join(' · '),faulty(r)?'疑似'+p.issue.name+'，等待人工确认。':'未发现预设偏差，等待人工签署。','待复核')
  r.phase='review'
}
export function start(p:Project,mode:Mode):Run{
  const r:Run={mode,phase:'review',version:1,calls:[],checks:[],decisions:[],note:''}
  const plan=timeline(p)
  const id=add(r,1,null,'接收制作要求',p.owner+' · '+p.prompt,'保留原文，核对本次任务的用途、制作权限和交付目标。','只读取本次输入及项目约定。',p.id+' · '+p.size.join(' × ')+' · '+p.fps+' fps')
  const scene=add(r,2,id,'划分镜头与要求',p.prompt,'识别各镜头的时段、素材来源和衔接条件。',p.checks.join(' · '),plan.map(s=>s.id+' '+s.name+' ['+s.begin+', '+s.end+')').join('  /  '))
  const route=add(r,3,scene,'选择制作策略',plan.map(s=>s.id+' · '+s.material).join(' / '),'比对输入、许可与制作能力，剔除不适用的步骤。',p.why,p.strategy)
  const job=add(r,4,route,'建立执行计划',p.strategy,'绑定每个镜头的来源，完成后统一输出并送审。','只有需要模型的镜头才创建生成请求。',p.shots.map(s=>s.id+' · '+({clip:'复用',model:'生成',geometry:'预演'})[s.source]).join('  /  '))
  p.shots.forEach((_,i)=>makeShot(p,r,i,job))
  compose(p,r,job)
  return r
}
export function decide(p:Project,r:Run,version:number,approved:boolean){
  if(r.phase!=='review'||version!==r.version)return false
  if(approved&&(faulty(r)||!p.checks.every(c=>r.checks.includes(c))))return false
  if(!approved&&!r.note.trim())return false
  const note=r.note.trim()
  r.decisions.push({approved,version,note,checklist:[...r.checks],reviewer:p.reviewer})
  const result=add(r,1,r.calls.length,approved?'签署通过':'退回修复',candidate(p,version)+' · '+p.reviewer,note||'所有检查项通过。','审核决定仅绑定本次候选。',approved?'允许交付':'冻结当前版本')
  if(!approved)add(r,4,result,'确定修复范围',note,p.issue.remedy,'复用 '+p.issue.keep,'等待授权执行 V'+pad(version+1))
  r.phase=approved?'ready':'repair'
  r.note=''
  r.checks=[]
  return true
}
export function advance(p:Project,r:Run){
  if(r.phase==='repair'){
    const parent=r.calls.length
    r.version++
    if(p.issue.cause!=='export'){
      const change=add(r,3,parent,'修订镜头方案',p.shots[p.issue.shot].id,p.issue.remedy,'保留 '+p.issue.keep,'策略修订 V'+pad(r.version))
      const job=add(r,4,change,'调度局部重做',p.shots[p.issue.shot].id,'只重新执行本次修订影响的步骤。',p.issue.remedy,'候选 V'+pad(r.version))
      makeShot(p,r,p.issue.shot,job,true)
      compose(p,r,job)
    }else compose(p,r,parent)
  }else if(r.phase==='ready'||r.phase==='lost'){
    const retry=r.phase==='lost', fail=!retry&&r.mode==='recover'
    add(r,8,r.calls.length,retry?'按原编号重发通知':'发送交付通知',deliveryId(p,r)+' · '+candidate(p,r.version),
      retry?'仅重新发送通知，复用原交付编号和成片。':'核对批准版本和交付清单，模拟发送给'+p.owner+'。',
      '每个版本单独确认，未收到回执时不重复制作。',fail?'未收到业务回执。':p.owner+' 已确认接收。',fail?'超时':'完成')
    r.phase=fail?'lost':'done'
  }
}
