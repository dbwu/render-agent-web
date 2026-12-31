import type { Brief, Command, Film, Media, Project, RenderGateway, Shot } from './domain'
import { attempts, current, isApproved, latest } from './domain'
import { splitPrompt } from './trace'

const library = [
  { title:'驶入隧道', seconds:3, check:'车身颜色一致，车辆沿山路平稳驶入隧道。',
    prompt:'暮色山路，曜石蓝 SUV 沿公路驶入隧道。后侧方广角跟拍，远处山脊与落日晚霞交叠，红色尾灯亮起。' },
  { title:'驶出隧道', seconds:4, check:'前 1 秒车标清晰可见，运镜平稳连贯。',
    prompt:'曜石蓝 SUV 驶出隧道，低机位左前方跟拍。暖色灯带掠过车身，前 1 秒保持车标清晰可见，镜头平稳移动，一镜到底。' },
  { title:'棚拍定格', seconds:5, check:'同款车型与车漆，棚拍背景干净，收尾稳定。',
    prompt:'同款曜石蓝 SUV 静置于浅灰摄影棚，后侧方三分之四视角，柔和轮廓光勾勒车身曲线，缓慢推近后定格。' }
]
const profile='TEXT@1'
const storageKey='renderlab-mock-v1'
const sample=(): Brief=>({
  name:'曜石蓝 SUV 汽车广告',mode:'full',
  full:'12 秒汽车广告，电影级写实风格，主角是一辆曜石蓝 SUV。\n\n'+library.map((s,i)=>'镜头'+(i+1)+'（'+s.seconds+'秒）：'+s.prompt).join('\n\n'),
  prompts:library.map(s=>s.prompt)
})
const media=(name:string,ref:string,cover=name):Media=>({ref,url:'./media/'+name+'.mp4',poster:'./media/'+cover+'.jpg'})
export function create(input:Brief,seed=false):Project {
  const full=input.full.trim()
  const extracted=splitPrompt(full)
  if(!input.name.trim() || (input.mode==='full'?!full:input.prompts.some(s=>!s.trim()))) throw new Error('请补全任务名称和提示词')
  const shots=library.map((s,i):Shot=>{
    const id='A'+(i+1)
    const text=extracted.length===4 && extracted[i+1]?.trim()
    const prompt=input.mode==='shots'? input.prompts[i].trim() :
      text ? (full===sample().full ? s.prompt : (extracted[0].trim()+' '+text).trim()) :
        full+' '+s.prompt
    return {...s,id,art:media(id.toLowerCase(),id).poster,prompt,originalPlan:prompt,current:0,versions:[]}
  })
  return {id:seed?'AD-12':'AD-'+Date.now().toString(36).toUpperCase(),name:input.name.trim(),
    input,revision:1,seq:1,updated:Date.now(),shots,output:{fps:24,width:1920,height:1080},
    exports:[],readyFilm:false,events:[{time:Date.now(),text:'已创建 3 镜计划，等待确认生成',action:'plan',seq:1,
      data:{mode:input.mode,shots:shots.map(s=>({id:s.id,seconds:s.seconds,prompt:s.prompt}))}}]}
}
function render(s:Shot,prompt:string) {
  const version=s.versions.length+1
  const base=current(s)
  const src=s.id==='A2'&&version>1?'a2b':s.id.toLowerCase()
  s.versions.push({version,prompt:prompt.trim(),feedback:'',verdict:'pending',media:media(src,s.id+'@'+version),
    ...(base?{basedOn:base.version,cause:base.feedback}:{})})
  s.current=version
}
function seedTask(){
  const p=create(sample(),true)
  advance(p,{type:'generate',prompts:p.shots.map(s=>s.prompt)})
  for(const id of ['A1','A3']) advance(p,{type:'approve',id,version:1})
  return p
}
function compose(p:Project):Film {
  const {width,height,fps}=p.output
  let cursor=0
  const shots=p.shots.map(s=>{
    const take=current(s)!, frames=s.seconds*fps
    const range=[cursor,cursor+=frames]
    return {id:s.id,range,source:{asset:take.media.ref,range:[0,frames]},prompt:take.prompt,profile}
  })
  return {
    media:media(p.shots[1].current>1?'film-b':'film','FILM@'+(p.exports.length+1),'a1'),
    manifest:{project_id:'CAR',task_id:p.id,revision:p.revision,plan_ref:p.id+'-PLAN@1',
      full_prompt:shots.map(x=>x.prompt).join('\n'),output:{fps,frames:cursor,size_px:[width,height]},shots}
  }
}
export const deliveryKey=(p:Project)=>'DEL-'+p.id+'-'+p.exports.length

function handle(p:Project,c:Exclude<Command,{type:'plan'}>):string{
  if(c.type==='rename'){
    if(!c.name.trim())throw new Error('名称不能为空')
    p.name=c.name.trim()
    return '修改任务名称'
  }
  if(c.type==='generate'){
    if(attempts(p) || p.shots.some((_,i)=>!c.prompts[i]?.trim())) throw new Error('计划有误或已生成')
    p.shots.forEach((s,i)=>{s.prompt=c.prompts[i].trim();render(s,s.prompt)})
    p.batch={generated:p.shots.map(s=>current(s)!.media.ref),reused:[]}
    return '按已确认的计划生成 3 个候选，等待人工审核'
  }
  if(c.type==='compose'){
    if(!p.shots.every(isApproved)||latest(p)) throw new Error('请先完成镜头审核，或查看已合成的版本')
    p.exports.push(compose(p))
    p.readyFilm=true
    return '已合成 '+latest(p)?.media.ref+'，共 288 帧，待确认交付'
  }
  if(c.type==='deliver'){
    const f=latest(p)
    if(!f || f.media.ref!==c.ref || f.delivery) throw new Error('请检查当前交付版本')
    f.delivery=deliveryKey(p)
    return '模拟接收方确认可访问成片与清单，回执 '+f.delivery
  }
  const s=p.shots.find(s=>s.id===c.id)
  const v=s?.versions.find(i=>i.version===c.version)
  if(!s||!v) throw new Error('未找到指定候选')
  if(c.type==='approve'){
    if(isApproved(s)&&s.current===c.version)throw new Error('该版本已选用')
    const old=current(s)
    if(old && old!==v && old.verdict==='approved') old.verdict='pending'
    v.verdict='approved'
    s.current=c.version
    p.readyFilm=false
    return '审核通过，已选用 '+v.media.ref
  }
  if(s.current!==c.version) throw new Error('候选已更新，请重新选择')
  if(c.type==='reject'){
    if(!c.feedback?.trim()) throw new Error('请填写修改意见')
    v.verdict='rejected'
    v.feedback=c.feedback.trim()
    p.readyFilm=false
    return '退回 '+v.media.ref+' · '+v.feedback
  }
  if(c.type==='regenerate'&&c.prompt.trim()){
    if(c.feedback.trim()) v.feedback=c.feedback.trim()
    render(s,c.prompt)
    p.batch={generated:[current(s)!.media.ref],reused:p.shots.filter(isApproved).map(s=>current(s)!.media.ref)}
    p.readyFilm=false
    return s.id+' 已重做为 V'+s.current+'，其余镜头保持不变'
  }
  throw new Error('需要有效的修改内容')
}
export function advance(p:Project,c:Exclude<Command,{type:'plan'}>) {
  const text=handle(p,c)
  p.seq++
  p.updated=Date.now()
  const data:Record<string,unknown>={...c}
  if(c.type==='regenerate'||c.type==='generate') data.batch=p.batch
  data.shots=p.shots.map(s=>({id:s.id,asset:current(s)?.media.ref,review:current(s)?.verdict}))
  data.video_ref=latest(p)?.media.ref??null
  data.delivery_id=latest(p)?.delivery??null
  p.events.push({time:p.updated,text,seq:p.seq,action:c.type,data})
}
function read(): Project[]{
  const raw=localStorage.getItem(storageKey)
  if(raw) return JSON.parse(raw)
  const first=[seedTask()]
  localStorage.setItem(storageKey,JSON.stringify(first))
  return first
}
export const revisionExample='曜石蓝 SUV 平稳驶出隧道。前 1 秒采用正前方低机位跟拍，车标居中清晰，控制高光，避免反射遮挡前标。随后平滑移向侧方，保持车身比例和行驶方向一致。'

// Draft and playback never use the storage-backed command path.
export function previewPlan(input:Brief) {
  const p=create({...input,name:input.name.trim()||'输入草稿'},true)
  p.id='DRAFT'
  p.events=[]
  return p
}

export function replaySteps() {
  const p=create(sample(),true)
  const steps:{module:2|3|4; title:string; note:string; project:Project}[]=[]
  function save(module:2|3|4,title:string,note:string) {
    steps.push({module,title,note,project:JSON.parse(JSON.stringify(p))})
  }
  function apply(c:Exclude<Command,{type:'plan'}>) {
    advance(p,c)
  }
  save(2,'沿用原文分镜','② 从整片文字提取 3 个镜头。A2 占 96 帧，首秒的 24 帧要看清车标。')
  save(3,'装配 A2 请求','③ 将 A2 的镜头要求转换为单次文生视频请求。首秒展示是审核条件，无需再拆镜。')
  apply({type:'generate',prompts:p.shots.map(s=>s.prompt)})
  for(const id of ['A1','A3']) apply({type:'approve',id,version:1})
  save(4,'等待 A2 审核','④ 派发 3 次生成。A1、A3 已通过，A2 虽已返回候选，仍不能合成。')
  const feedback='车标被眩光遮挡，希望前 1 秒能看清车标。'
  apply({type:'reject',id:'A2',version:1,feedback})
  save(3,'退回并定位原因','审核人退回 A2 V1。② 的切点和主体不变，③ 只需调整机位与高光控制，等待重新生成授权。')
  apply({type:'regenerate',id:'A2',version:1,prompt:revisionExample,feedback})
  save(3,'修改 A2 的生成请求','本次只授权生成 A2 V2。③ 沿用时长与审核要求，调整实际 Prompt。可切换 V1 和 V2 核对差异。')
  save(4,'只重做一个镜头','④ 复用 A1、A3 的已审选段，只新增一次生成。旧审核不能代替 A2 V2 的选片决定。')
  apply({type:'approve',id:'A2',version:2})
  save(4,'锁定三个选段','审核人选用 A2 V2。④ 把三个选段按②的时间线交给⑦，合成前可核对清单。')
  apply({type:'compose'})
  save(4,'合成并等待发布','⑦ 返回 288 帧的 FILM@1。交付要单独确认，合成成功还未取得回执。')
  apply({type:'deliver',ref:latest(p)!.media.ref})
  save(4,'核对交付回执','⑧ 收到与当前交付匹配的模拟回执，④ 完结任务。累计生成 4 次，合成 1 次。')
  return steps
}

export const mock:RenderGateway={
  capabilities:{mock:true,profile,modes:['full','shots'],features:['review','regenerate','compare','compose','deliver']},
  sample,
  preview(p){return media(p.shots[1].current>1?'film-b':'film','模拟预览','a1')},
  async list(){return read()},
  async send(project,c){
    const items=read()
    let next:Project
    if(c.type==='plan'){
      next=create(JSON.parse(JSON.stringify(c.input)))
    }else{
      const p=items.find(x=>x.id===project?.id)
      if(!p||p.seq!==project?.seq) throw new Error('任务已在其他页面更新，请重新打开任务')
      advance(p,c)
      next=p
    }
    localStorage.setItem(storageKey,JSON.stringify([next,...items.filter(x=>x.id!==next.id)]))
    return next
  }
}
