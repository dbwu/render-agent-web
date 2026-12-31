<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { ArrowRight, ArrowLeft, Braces, Check, CheckCircle2, ChevronDown, ChevronRight, CircleAlert, Clapperboard, Clock3, Download, FileInput, FileOutput, GitBranch, ListVideo, Play, Pause, Inbox, Server, Database, Film, Send, Layers, Activity, ScanLine, ScrollText, SlidersHorizontal, Split, Workflow, X } from 'lucide-vue-next'
import Player from './Player.vue'
import ProcessSteps from './ProcessSteps.vue'
import { asset } from './asset'
import { current, status, type Brief, type Project } from './domain'
import { previewPlan } from './mock'
import type { ModuleId } from './trace'
import { diagnose, moduleNames, stagesFor } from './diagnostics'
import { type Scenario } from './scenarios'
import { buildCalls, replayCalls, extractCall, type CallStatus, type TraceCall } from './calls'
import CallChain from './CallChain.vue'
import CallHistory from './CallHistory.vue'

const props=defineProps<{
  task:Project; selected:number; draft?:Brief; plan?:string[]
  unsent?:string; profile:string
}>()
const emit=defineEmits<{back:[number]}>()
const moduleId=defineModel<ModuleId>('moduleId',{required:true})
const liveModule=ref<ModuleId>(moduleId.value)
const realIndex=ref(props.selected)
const exampleIndex=ref(1)
const scenes=[
  {key:'normal',name:'正常生成',icon:Play},
  {key:'redo',name:'局部重做',icon:GitBranch},
  {key:'recovery',name:'异常恢复',icon:Activity}
] as const
const scenario=ref<Scenario|'workspace'>('workspace')
const auto=ref(false)
const workspace=computed(()=>props.draft?[]:buildCalls(props.task,props.profile))
const recording=computed(()=>scenario.value==='workspace'?workspace.value:replayCalls(scenario.value,props.profile))
const filmMode=ref(moduleId.value>=7)
const play=ref(-1)
const point=computed(()=>recording.value[play.value])
const inReplay=computed(()=>!!point.value)
const frames=computed(()=>point.value?recording.value.slice(0,play.value+1):workspace.value)
const calls=computed(()=>frames.value.map(extractCall))
const timeline=computed(()=>recording.value.map(extractCall))
const moduleCalls=(id:ModuleId)=>calls.value.filter(c=>c.module===id)
const observed=computed(()=>moduleCalls(moduleId.value))
const recent=computed(()=>observed.value.at(-1))
const activeCall=computed(()=>point.value??recent.value??calls.value.at(-1))
const currentIndex=computed(()=>activeCall.value?.index)
const stateFor=(id:ModuleId):CallStatus=>frames.value.at(-1)?.statuses[id]??'未执行'
const endpoint=(actor:TraceCall['from'])=>typeof actor==='string'?actor:moduleNames[actor-1]
const rail=ref<HTMLElement>()
function centerRail(){
  const container=rail.value
  const row=container?.querySelector<HTMLElement>('[aria-current="step"]')
  if(container&&row)container.scrollTop=row.offsetTop-(container.clientHeight-row.offsetHeight)/2
}
const sampleIndex=computed(()=>inReplay.value?exampleIndex.value:realIndex.value)
const isDraft=computed(()=>!inReplay.value&&!!props.draft)
const missing=computed(()=>!props.draft?'':props.draft.mode==='full'?(!props.draft.full.trim()?'缺少整片 Prompt':''):
  props.draft.prompts.map((v,i)=>v.trim()?'':'A'+(i+1)).filter(Boolean).join('、'))
const invalid=computed(()=>isDraft.value&&!!missing.value)
const p=computed(()=>{
  if(point.value)return point.value.project
  if(props.draft&&!missing.value)return previewPlan(props.draft)
  return props.task
})
const d=computed(()=>diagnose(p.value,sampleIndex.value,props.profile,take.value,point.value,inReplay.value?undefined:props.plan,takeNumber.value))
const trace=computed(()=>d.value.trace)
const shot=computed(()=>p.value.shots[sampleIndex.value])
const row=computed(()=>trace.value.row)
const takeNumber=ref(0)
const take=computed(()=>shot.value.versions.find(v=>v.version===takeNumber.value)??current(shot.value))
const watchingOld=computed(()=>take.value?.version!==shot.value.current&&!!take.value)
const strategy=computed(()=>d.value.strategy)
const compareTo=computed(()=>shot.value.versions.find(v=>v.version===take.value?.basedOn))
const otherEdit=computed(()=>!inReplay.value&&!isDraft.value&&props.unsent!==undefined&&props.unsent!==current(p.value.shots[props.selected])?.prompt)
const selection=computed(()=>trace.value.orchestration.output.selected)
const last=computed(()=>trace.value.film)
const full=computed(()=>filmMode.value?last.value:undefined)
const active=computed(()=>d.value.available(moduleId.value))
const inProgress=computed(()=>!!gateway.value&&!infoForJob.value)
const progressLabel=computed(()=>gateway.value?.response?'待归档':gateway.value?.status)
const infoForJob=computed(()=>gateway.value&&d.value.assets.some(a=>a.request_id===gateway.value?.request_id))
const flow=computed(()=>{
  const t=trace.value
  const labels=[
    p.value.id+' · V'+p.value.revision,
    t.rows.length+' 镜 · '+t.frames+' 帧',
    row.value.id+' · '+props.profile,
    t.passed+' / '+t.rows.length+' 镜通过',
    d.value.attempts.length+' 次提交',
    d.value.assets.length+' 个候选',
    last.value?.media.ref??(d.value.ready?'可合成':'等待选片'),
    d.value.deliveryStatus
  ]
  return moduleNames.map((title,i)=>{
    const id=(i+1) as ModuleId
    return {id,title,count:moduleCalls(id).length,state:stateFor(id),icon:[Inbox,ListVideo,SlidersHorizontal,Workflow,Server,Database,Film,Send][i],
      group:['任务接入','规划与决策','','调度与执行','','资产与合成','','结果交付'][i],
      text:d.value.available(id)?labels[i]:'尚未到达'}
  })
})
const here=computed(()=>flow.value[moduleId.value-1])
const stepIndex=(id:ModuleId)=>recording.value.findIndex(x=>x.module===id)
const process=computed(()=>stagesFor(moduleId.value,point.value))
const metrics=computed(()=>[
  ['生成提交',d.value.attempts.length],['已审通过',trace.value.passed+' / '+p.value.shots.length],
  ['整片合成',p.value.exports.length],['交付通知',d.value.notifications.length]
])
const gateway=computed(()=>d.value.attempt)
const info=computed(()=>d.value.selected)
const delivery=computed(()=>d.value.modules[8])
const composition=computed(()=>d.value.modules[7])
const handoff:Record<ModuleId,ModuleId[]>={1:[2],2:[3,4],3:[2,4],4:[3,5,7],5:[4,6],6:[5,4,7],7:[6,8],8:[7,4]}
const checks=[
  '看车身颜色、山路方向和尾灯，确保进入隧道前后的行驶方向一致。',
  '出口明暗反差大，反射可能遮住车标。检查局部前 24 帧，避免眩光覆盖前标。',
  '核对车型、车漆与前两镜一致。背景允许改变，棚拍收尾不应出现明显抖动。'
]
const data=ref(false)
const recordTabs=['执行时间线','模块交接','模型调用','资产关系','完整日志'] as const
const records=ref<typeof recordTabs[number]>('执行时间线')
const attempts=computed(()=>d.value.attempts)
const transfers=computed(()=>calls.value.map(c=>({from:c.id+' · '+endpoint(c.from)+' → '+moduleNames[c.module-1],
  name:c.title,brief:c.outputLabel+' → '+endpoint(c.to),body:c})))
const historyPanel=ref<HTMLElement>()
const historyCount=computed(()=>[timeline.value.length,transfers.value.length,attempts.value.length,d.value.assets.length+d.value.files.length,calls.value.length])
watch([currentIndex,records],()=>nextTick(centerRail))
function showHistory(tab:typeof recordTabs[number]='模块交接'){
  auto.value=false
  records.value=tab
  historyPanel.value?.scrollIntoView({behavior:'smooth',block:'start'})
}
const reader=ref<HTMLDialogElement>()
const vid=ref<InstanceType<typeof Player>>()
const showAll=ref(false)
const activeSource=computed(()=>p.value.input.mode==='full'?p.value.input.full:p.value.input.prompts.map((v,i)=>'A'+(i+1)+'  '+v).join('\n'))
function moduleData(id:ModuleId){
  const history=moduleCalls(id)
  return {...d.value.detail(id),execution_status:stateFor(id),call_ids:history.map(c=>c.id),last_call:history.at(-1)??null}
}
const bundle=computed(()=>({
  simulation:true,context:inReplay.value?scenario.value==='workspace'?'workspace_replay':'sample_replay':isDraft.value?'draft':'workspace',replay_step:point.value?.title,
  task_id:p.value.id,revision:p.value.revision,seq:p.value.seq,profile:props.profile,
  scenario:inReplay.value?scenario.value:undefined,state:point.value?.state,elapsed_seconds:point.value?.seconds,
  calls:calls.value,active_call:activeCall.value?.id,observed_module:moduleId.value,
  modules:Object.fromEntries(flow.value.map(m=>[m.id,{module:m.title,...moduleData(m.id)}])),
  plan_ref:d.value.available(2)?trace.value.planRef:null,planning:d.value.available(2)?trace.value.planning:null,
  strategies:d.value.available(3)?p.value.shots.map((s,i)=>({
    id:s.id,original_plan:s.originalPlan,active_version:s.current||null,
    current_strategy:d.value.strategyAt(i),versions:s.versions.map(v=>d.value.strategyAt(i,v))
  })).filter(s=>!point.value||point.value.prepared.includes(s.id)):[],
  orchestration:d.value.available(4)?d.value.orchestration:null,attempts:attempts.value,history:p.value.events,exports:p.value.exports,
  transfers:transfers.value,assets:d.value.assets,notifications:d.value.notifications,acknowledgement:d.value.acknowledgement,
  selected_inspector:d.value.available(2)?{shot_id:shot.value.id,version:take.value?.version}:null,
  unsent_edit:otherEdit.value?{id:p.value.shots[props.selected].id,prompt:props.unsent}:undefined
}))
function saveFile(content:unknown,name:string){
  const plain=typeof content==='string'
  const url=URL.createObjectURL(new Blob([plain?content:JSON.stringify(content,null,2)],{type:plain?'text/plain;charset=utf-8':'application/json'}))
  const a=document.createElement('a')
  a.download=p.value.id+'-'+name+(plain?'.txt':'.json')
  a.href=url
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function download(){
  auto.value=false
  saveFile(bundle.value,inReplay.value?scenario.value+'-'+(play.value+1):'trace')
}
function moduleTo(id:ModuleId,manual=true){
  if(manual)auto.value=false
  moduleId.value=id
  filmMode.value=id>=7&&!!last.value
  if(filmMode.value)takeNumber.value=0
  if(!inReplay.value)liveModule.value=id
}
function pick(i:number){
  auto.value=false
  filmMode.value=false
  if(inReplay.value)exampleIndex.value=i
  else realIndex.value=i
  takeNumber.value=0
}
function frame(i:number,manual=true){
  if(manual||i===recording.value.length-1)auto.value=false
  records.value='执行时间线'
  takeNumber.value=0
  if(i<0||i>=recording.value.length){
    play.value=-1
    scenario.value='workspace'
    moduleTo(liveModule.value)
  }else{
    play.value=i
    const event=recording.value[i]
    exampleIndex.value=event.shot?event.project.shots.findIndex(s=>s.id===event.shot):1
    moduleTo(event.module,false)
    if(event.state==='film_archived')filmMode.value=true
  }
}
function start(key:Scenario){
  scenario.value=key
  frame(0)
}
function windowTop(){window.scrollTo({top:0,behavior:'smooth'})}
function jump(i:number){
  frame(i)
  window.scrollTo({top:0,behavior:'smooth'})
}
watch([auto,play],([running,i],_,onCleanup)=>{
  if(!running)return
  const timer=window.setTimeout(()=>frame(i+1,false),3000)
  onCleanup(()=>window.clearTimeout(timer))
})
function back(){
  if(inReplay.value)frame(-1)
  else emit('back',realIndex.value)
}
function raw(all=false){
  auto.value=false
  vid.value?.pause()
  data.value=all
  reader.value?.showModal()
  if(reader.value)reader.value.scrollTop=0
}
function keyboard(e:KeyboardEvent){
  if(e.code==='Space' && e.target===document.body && !reader.value?.open && !document.querySelector('.overlay')){
    e.preventDefault()
    vid.value?.toggle()
  }
}
function stateLabel(v?:string){
  return v==='approved'?'已通过':v==='rejected'?'已退回':v==='pending'?'待审核':'未生成'
}
onMounted(()=>{window.addEventListener('keydown',keyboard);centerRail()})
onUnmounted(()=>{
  window.removeEventListener('keydown',keyboard)
  if(play.value>=0)moduleId.value=liveModule.value
})
watch(()=>[sampleIndex.value,moduleId.value,play.value],()=>{showAll.value=false})
</script>
<template>
<div class="debug" :data-module="moduleId">
  <div class="debugHeading">
    <div class="debugName">
      <h1>{{isDraft?draft?.name||'新任务草稿':p.name}}</h1>
      <span class="debugBadge">{{inReplay?scenario==='workspace'?'任务回放':'场景回放':isDraft?'输入草稿':status(p)}}</span>
      <small v-if="!isDraft">{{p.id}} · 输入 V{{p.revision}} · 序号 {{p.seq}}</small>
    </div>
    <div class="dbgActions">
      <div class="scenePicker" aria-label="场景回放">
        <span>场景回放</span>
        <button v-for="s in scenes" :key="s.key" :aria-pressed="inReplay&&scenario===s.key" @click="start(s.key)"><component :is="s.icon"/>{{s.name}}</button>
      </div>
      <button v-if="!invalid" class="btn" @click="download"><Download/>导出调试数据</button>
    </div>
  </div>
  <div v-if="point" class="replay card" :data-state="point.state" :class="{fault:['unknown','ack_lost','rejected'].includes(point.state)}" aria-live="polite">
    <div class="replayBody">
      <div><b>第 {{play+1}} / {{recording.length}} 次调用　{{point.title}}</b><small>{{scenario==='workspace'?'当前任务 · 模拟回放':'独立样例'}}</small></div>
      <p>{{point.note}}</p>
    </div>
    <div class="row">
      <button class="btn" :disabled="play===0" @click="frame(play-1)"><ArrowLeft/>上一步</button>
      <button class="btn primary" @click="play===recording.length-1?frame(0):auto=!auto"><component :is="auto?Pause:Play"/>{{play===recording.length-1?'从头回放':auto?'暂停':'自动播放'}}</button>
      <button class="btn" :disabled="play===recording.length-1" @click="frame(play+1)">下一步<ArrowRight/></button>
      <button class="quiet" @click="frame(-1)"><X/>退出回放</button>
    </div>
    <div class="progressLine">
      <button v-for="(r,i) in recording" :key="r.id" :class="{past:i<=play,active:i===play,error:i<=play&&r.status==='异常'}" :title="r.id+' · '+r.title" :aria-label="'回放步骤 '+(i+1)+' '+r.title" @click="frame(i)"></button>
    </div>
  </div>
  <section v-if="invalid" class="card debugEmpty">
    <CircleAlert/><h2>输入还不完整</h2>
    <p>{{draft?.mode==='full'?missing:missing+' 缺少逐镜 Prompt'}}。当前草稿没有生成请求，未创建任务。</p>
    <button class="btn primary" @click="emit('back',selected)">返回填写 Prompt</button>
  </section>
  <template v-else>
    <div v-if="isDraft||otherEdit||(!inReplay&&!trace.calls&&plan?.some((v,i)=>v!==p.shots[i].prompt))" class="unsubmitted">
      <CircleAlert/>{{isDraft?'输入草稿预览，以下为样片预设的计划。尚未创建任务。':otherEdit?'创作区 '+p.shots[selected].id+' 的修改尚未提交。实际请求仍使用原候选文字。':'当前包含未提交的规划修改。确认生成后才会记录实际请求。'}}
    </div>
    <CallChain v-if="!isDraft" :call="activeCall" @module="moduleTo" @seek="jump"/>
    <div v-if="point&&moduleId!==point.module" class="focusNotice">
      <span>停在 {{point.id}} · {{moduleNames[point.module-1]}}，正在查看{{here.title}}当时的记录。</span>
      <button class="link" @click="frame(play)">返回当前调用<ArrowRight/></button>
    </div>
    <div class="dbgGrid">
      <nav class="card moduleList" aria-label="渲染模块">
        <h2><Layers/>模块导航 <small>08</small></h2>
        <template v-for="m in flow" :key="m.id">
          <span v-if="m.group" class="layerName">{{m.group}}</span>
          <button class="moduleNode" :data-status="m.state" :title="m.text" :class="{queued:m.state==='未执行'}" :aria-pressed="moduleId===m.id" :aria-label="m.title" @click="moduleTo(m.id)">
            <span class="nodeIcon"><component :is="m.icon"/></span>
            <span class="nodeTitle"><b>{{m.title}}</b><small><span class="execState" :data-status="m.state">{{m.state}}</span><span v-if="m.count"> · {{m.count}} 次</span></small></span>
            <span class="nodeNum" :class="{live:activeCall?.module===m.id}">0{{m.id}}</span>
          </button>
        </template>
      </nav>
      <aside class="card traceSide">
        <template v-if="d.available(2)">
        <div class="dbgSub"><h2><Clapperboard/>{{full?'成片预览':'镜头预览'}}</h2>
          <button v-if="last" class="link" @click="filmMode=!filmMode;auto=false">{{full?'查看镜头':'查看整片'}}<ChevronRight/></button>
          <span v-else class="verdict" :class="inProgress?'pending':take?.verdict"><component :is="!inProgress&&take?.verdict==='approved'?CheckCircle2:Clock3"/>{{inProgress?'V'+gateway?.version+' · '+progressLabel:stateLabel(take?.verdict)}}</span>
        </div>
        <div class="dbgFilm" @click="auto=false">
          <Player v-if="full" :key="full.media.ref" ref="vid" :media="full.media" :seconds="trace.frames/p.output.fps" label="整片预览">
            <span class="label">{{full.media.ref}}</span>
          </Player>
          <Player v-else-if="take" :key="p.id+'-'+take.media.ref" ref="vid" :media="take.media" :seconds="shot.seconds" :label="shot.id+' · '+shot.title">
            <span class="label">{{inProgress?'上一版 ':watchingOld?'历史 ':''}}V{{take.version}}</span>
          </Player>
          <div v-else class="still"><img :src="asset(shot.art)" alt="预设样片封面"><small>预设封面 · {{inProgress?progressLabel:'尚未生成'}}</small></div>
        </div>
        <div class="dbgThumbnails">
          <button v-for="(s,i) in p.shots" :key="s.id" :class="{selected:!full&&sampleIndex===i}" @click="pick(i)" :aria-label="'查看 '+s.id" :aria-pressed="!full&&sampleIndex===i">
            <img :src="asset(current(s)?.media.poster||s.art)"><b>{{s.id}} <small>{{s.seconds}}s</small></b>
          </button>
        </div>
        <div class="takeBar" v-if="take&&!full">
          <span>候选版本</span>
          <div><button v-for="v in [...shot.versions].reverse()" :key="v.version" @click="takeNumber=v.version;moduleTo([5,6].includes(moduleId)?moduleId:3)" :class="{picked:take.version===v.version}">V{{v.version}}{{v.version===shot.current?(inProgress?' · 上一版':' · 当前'):''}}</button></div>
        </div>
        <div class="takeMeta" v-if="full">
          <div><span>合成选段</span><b>{{full.manifest.shots.map(x=>x.source.asset).join(' · ')}}</b></div>
          <div><span>视频规格</span><b>{{trace.frames}} 帧 · {{p.output.fps}} fps · 无声</b></div>
          <div><span>交付状态</span><b>{{d.deliveryStatus}}</b></div>
        </div>
        <div class="takeMeta" v-else>
          <div><span>镜头区间</span><b>{{row.range[0]/p.output.fps}} – {{row.range[1]/p.output.fps}}s</b></div>
          <div><span>成片帧区间</span><b>[{{row.range.join(', ')}})</b></div>
          <div><span>累计提交</span><b>{{row.calls}} 次</b></div>
        </div>
        <div class="shotReview" v-if="!full">
          <h3><ScanLine/>审核要点</h3>
          <p>{{shot.check}}</p>
          <button v-if="take&&shot.id==='A2'" class="link" @click="vid?.pause();vid?.seek(18/p.output.fps)">定位第 18 帧 · 成片 3.75s <ChevronRight/></button>
          <p class="feedback" v-if="take?.feedback">反馈　{{take.feedback}}</p>
          <p v-if="inProgress&&take" class="feedback">V{{gateway?.version}} 尚未归档，当前预览上一版 V{{take.version}}。</p>
          <p v-if="watchingOld" class="feedback">正在查看历史版本。④ 仍按当前 V{{shot.current}} 编排。</p>
        </div>
        </template>
        <div v-else class="waitingPlan">
          <h2><Clapperboard/>广告素材</h2>
          <div class="still"><img :src="asset(shot.art)" alt="汽车广告样例封面"><small>预设封面 · 等待规划</small></div>
        </div>
        <div class="runSummary">
          <h3><Activity/>任务统计 <small>模拟费用 ¥0</small></h3>
          <div><div v-for="item in metrics"><small>{{item[0]}}</small><b>{{item[1]}}</b></div></div>
          <button class="link" @click="showHistory()">追踪模块交接 <ArrowRight/></button>
        </div>
        <button class="backCreative" @click="back"><ArrowLeft/>{{inReplay?'返回当前任务':'返回创作视图'}}</button>
      </aside>
      <section class="card traceBody" :key="moduleId">
        <header class="dbgSub">
          <h2><component :is="here.icon"/>{{here.title}}<small>{{!active?'尚未到达':moduleId===2?'整片':[3,5,6].includes(moduleId)?shot.id+(inProgress?' · V'+gateway?.version:take?' · V'+take.version:' · 草案'):'全任务'}}</small></h2>
          <button class="quiet" @click="raw()"><Braces/>输入输出 JSON</button>
        </header>
        <CallHistory v-if="!isDraft" :entries="observed" :replaying="inReplay" :cursor="currentIndex"
          @seek="jump" @timeline="showHistory('执行时间线')" @pause="auto=false"/>
        <article v-if="!active" class="notYet">
          <Clock3/><h3>回放尚未到达{{here.title}}</h3>
          <p>{{stepIndex(moduleId)>=0?'该步骤尚无实际输入和产物。跳到对应调用后可查看处理详情。':'当前任务记录还没有执行这个模块。'}}</p>
          <button v-if="stepIndex(moduleId)>=0" class="btn primary" @click="frame(stepIndex(moduleId))">跳到第 {{stepIndex(moduleId)+1}} 步<ArrowRight/></button>
        </article>
        <template v-else>
        <template v-if="moduleId===2">
          <article>
            <h3><FileInput/>输入 <span>① 任务管理 → ② 渲染规划</span></h3>
            <div class="sourceBox">
              <div class="dbgSub">
                <b>{{trace.whole?'整片 Prompt':'逐镜 Prompt'}} · 原文</b>
                <button class="link" @click="showAll=!showAll">{{showAll?'收起':'完整输入'}}<ChevronDown :class="{up:showAll}"/></button>
              </div>
              <p :class="{folded:!showAll}">{{activeSource}}</p>
            </div>
            <div class="subline">项目预设　{{p.output.width}} × {{p.output.height}}　·　{{p.output.fps}} fps　·　纯画面直切</div>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>{{trace.origin}}</span></h3>
            <ul class="basis">
              <li><Check/>{{!trace.whole?'逐镜数组已经给出顺序，按输入顺序装配，无需重新拆镜。':trace.explicit?'按分镜标记提取三段文字。A2 内部的运镜变化不增加镜头。':'未识别完整三镜。将原文带入预设分镜生成草案，需人工核对。'}}语言模型调用 0 次。</li>
              <li><Check/>{{trace.subject}} · {{trace.style}}。样例约束为{{trace.constraints.join('，')}}。</li>
              <li v-if="trace.valid"><Check/>按样片预设 {{p.shots.map(s=>s.seconds).join(' + ')}} = {{trace.frames/p.output.fps}} 秒，逐镜排布 {{trace.frames}} 帧。区间含起点、不含终点。</li>
              <li v-for="issue in trace.problems" class="warn"><CircleAlert/>{{issue}}。请在创作区核对修改。</li>
            </ul>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>② → ③ 镜头要求单 · ② → ④ 整片时间线</span></h3>
            <div class="dbgTable"><table>
              <thead><tr><th>镜头</th><th>时长</th><th>帧区间</th><th>审核要求</th></tr></thead>
              <tbody><tr v-for="(r,i) in trace.rows" :key="r.id" :class="{focus:i===sampleIndex}" @click="pick(i)">
                <td><button @click.stop="pick(i)">{{r.id}}　{{r.title}}</button></td><td>{{r.seconds}} 秒</td><td>[{{r.range.join(', ')}})</td><td>{{r.check}}</td>
              </tr></tbody>
            </table></div>
            <div class="wording"><b>{{shot.id}} · {{trace.calls?'确认后的镜头要求':'规划草案'}}</b><p>{{row.planned||'尚未填写'}}</p></div>
            <details><summary>追溯 {{shot.id}} 的输入来源与规划变化</summary>
              <p>输入原文　{{row.raw}}</p>
              <p>初始规划　{{shot.originalPlan??'此记录未保留初始文字'}}</p>
              <p>时间分配　{{row.seconds}} 秒 × {{p.output.fps}} fps = {{row.length}} 帧。成片自第 {{row.range[0]}} 帧开始。</p>
              <p v-if="row.requirement.review_window">首秒复核　局部 [0, 24) 对应成片 [72, 96)。</p>
            </details>
          </article>
        </template>
        <template v-else-if="moduleId===3">
          <article>
            <h3><FileInput/>输入 <span>② 镜头要求单 · {{shot.id}} · {{shot.seconds}} 秒</span></h3>
            <p class="sourceBox">{{row.planned||'尚未填写'}}</p>
            <div v-if="take?.cause||take?.feedback" class="unsubmitted"><CircleAlert/>{{take?.cause?'上次反馈　'+take.cause:'本版反馈　'+take?.feedback}}</div>
            <div class="subline">⑤ 模拟能力　{{profile}} · 文生视频 · 纯文本输入 · 单次 1 个候选</div>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>{{strategy.decision.policy}} · {{strategy.decision.promptRule}}</span></h3>
            <ul class="basis">
              <li v-for="r in strategy.decision.reasoning"><Check/>{{r}}</li>
              <li class="warn"><CircleAlert/>{{checks[sampleIndex]}}</li>
            </ul>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>③ → ④ 逐镜方案 · {{strategy.decision.action}}</span></h3>
            <div class="params"><span>{{profile}}</span><span>{{shot.seconds}} 秒</span><span>{{p.output.width}} × {{p.output.height}}</span><span>{{p.output.fps}} fps</span><span>{{row.length}} 帧</span><span>无外部素材</span></div>
            <div v-if="compareTo" class="wording before"><b>基于 V{{compareTo.version}} · 上一版 Prompt</b><p>{{compareTo.prompt}}</p></div>
            <div class="wording"><b>{{inProgress?'已提交 V'+gateway?.version+' Prompt':take?'V'+take.version+' · 实际请求 Prompt':'预览 Prompt · 未提交'}}</b><p>{{strategy.output.request.prompt||'暂无请求'}}</p></div>
            <div v-if="strategy.output.proposed_prompt" class="wording"><b>修订建议 · 待确认，尚未提交</b><p>{{strategy.output.proposed_prompt}}</p></div>
            <div v-if="otherEdit&&sampleIndex===selected" class="wording before"><b>未提交的编辑</b><p>{{unsent||'空白'}}</p></div>
            <p v-if="take&&!inProgress" class="subline">请求产物　{{take.media.ref}}　·　{{stateLabel(take.verdict)}}　·　预制样片</p>
            <p v-if="strategy.decision.action==='hold'" class="subline">暂停新请求。已记录的历史请求保留供复核。</p>
            <p v-else-if="strategy.decision.action==='reuse'" class="subline">交给④的复用依据　{{row.selection?.asset}}，源区间 [0, {{row.length}})，不再提交以上请求。</p>
          </article>
        </template>
        <template v-else-if="moduleId===4">
          <article>
            <h3><FileInput/>输入 <span>② 时间线 + ③ 逐镜方案 + 审核结果</span></h3>
            <div class="metrics">
              <div v-for="m in [{k:'累计提交',n:trace.calls},{k:'最近批次新增',n:trace.inBatch},{k:'当批复用',n:trace.reuse},{k:'整片合成',n:p.exports.length}]">
                <small>{{m.k}}</small><b>{{m.n===null?'未知':m.n}}</b>
              </div>
            </div>
            <p class="subline">模拟费用 ¥0　·　{{p.batch?'当批已归档 '+(p.batch.generated.join('、')||'0 个')+(p.batch.reused.length?'，复用 '+p.batch.reused.join('、'):''):d.inflight?'已派发三镜，等待网关结果':trace.calls?'旧记录未保存批次明细':'尚未派发'}}。</p>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>逐镜独立生成 · 全部审核通过后合成</span></h3>
            <div class="dbgTable"><table>
              <thead><tr><th>任务</th><th>执行动作</th><th>当前状态</th><th>依赖 / 产物</th><th>执行次数</th></tr></thead>
              <tbody>
                <tr v-for="(r,i) in trace.rows" :key="r.id" @click="pick(i)" :class="{focus:i===sampleIndex}">
                  <td><button @click.stop="pick(i)">{{r.id}}　{{r.title}}</button></td>
                  <td>{{r.operation}}</td><td><span :class="r.take?.verdict">{{r.status}}</span></td><td>{{r.asset??'等待确认'}}</td><td>{{r.calls}}</td>
                </tr>
                <tr><td>整片合成</td><td>拼接选段</td><td>{{last?'已完成':trace.canCompose?'可合成':'等待选片'}}</td><td>{{last?.media.ref??'全部镜头通过'}}</td><td>{{p.exports.length}}</td></tr>
                <tr><td>交付</td><td>核对回执</td><td>{{d.deliveryStatus}}</td><td>成片与发布许可</td><td>{{d.notifications.length}}</td></tr>
              </tbody>
            </table></div>
            <div class="gate" :class="{ok:trace.canCompose||last}"><component :is="trace.canCompose||last?CheckCircle2:Clock3"/>{{trace.reason}}</div>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>④ → ⑦ 选段清单 · ④ → ⑧ 发布版本</span></h3>
            <div class="segments">
              <div v-for="r in trace.rows" :style="{flex:r.seconds}" :class="{unready:!r.approved}">
                <b>{{r.selection?.asset??r.id+' 未选定'}}</b><small>[{{r.range.join(', ')}})</small>
              </div>
            </div>
            <p class="subline">{{selection.length}} / {{p.shots.length}} 个选段已确定 · {{last?last.media.ref+' · '+(last.delivery||'尚无回执'):'当前无有效成片'}}。</p>
            <details v-if="p.exports.length"><summary>合成与交付历史（{{p.exports.length}}）</summary>
              <p v-for="f in p.exports">{{f.media.ref}}　{{f.manifest.shots.map(s=>s.source.asset).join(' + ')}}　{{f.delivery||'未发布'}} {{last===f?'· 当前':'· 历史'}}</p>
            </details>
          </article>
        </template>
        <template v-else-if="moduleId===1">
          <article>
            <h3><FileInput/>输入 <span>{{d.modules[1].input.source}} → ①　{{trace.whole?'整片 Prompt':'逐镜 Prompt'}}</span></h3>
            <p class="sourceBox">{{activeSource}}</p>
            <div class="subline">项目 CAR　·　{{p.name}}　·　纯文本输入，无参考图</div>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>输入版本与执行权限</span></h3>
            <ul class="basis">
              <li><Check/>{{trace.whole?'整片文本非空，保留原文及分镜标记。':'按原顺序接收三段非空文本，逐项分配镜头编号。'}}补齐项目预设的画幅和帧率。</li>
              <li><Check/>同一项目、任务和输入版本重复到达时复用任务。局部重做只增加候选版本。</li>
              <li><Check/>{{d.modules[1].decision.authorized?'本次计划已确认，可按已授权范围派发。':'接收输入只允许生成计划，提交模型前需确认计划和授权。'}}</li>
            </ul>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>① → ② 标准任务输入</span></h3>
            <div class="params"><span>{{p.id}}</span><span>revision {{p.revision}}</span><span>{{p.input.mode}}</span><span>{{p.output.width}} × {{p.output.height}}</span><span>{{p.output.fps}} fps</span></div>
            <p class="subline">幂等键　{{d.modules[1].decision.idempotency_key}}　·　{{isDraft?'预览，未创建任务':'事件序号 '+p.seq}}</p>
            <details><summary>查看标准化输入</summary><pre>{{JSON.stringify(d.modules[1].output,null,2)}}</pre></details>
          </article>
        </template>
        <template v-else-if="moduleId===5">
          <article>
            <h3><FileInput/>输入 <span>④ → ⑤　{{shot.id}} · {{profile}} · 文生视频</span></h3>
            <p class="sourceBox">{{gateway?.request.prompt||row.request.prompt}}</p>
            <div class="subline">{{gateway?.request_id??'请求预览，未提交'}}　·　{{shot.seconds}} 秒　·　{{p.output.width}} × {{p.output.height}}　·　{{p.output.fps}} fps</div>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>Mock Video · 按请求编号去重</span></h3>
            <ul class="basis">
              <li><Check/>纯文本输入匹配 {{profile}}，单次返回 1 个候选。审核不通过时需显式发起新版本。</li>
              <li v-if="gateway?.status==='受理未知'" class="warn"><CircleAlert/>受理状态未知。保留原请求编号，先查单，禁止直接再次提交。</li>
              <li v-else-if="gateway?.lookup_count"><Check/>原请求查单命中 {{gateway.job_id}}，继续轮询，未增加生成次数。</li>
              <li v-else><Check/>受理成功后按模型任务号轮询。超时先按原请求编号查单，避免重复计费。</li>
            </ul>
            <div v-if="gateway" class="gate" :class="{ok:!!gateway.job_id}">{{gateway.events.join(' → ')}}</div>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>⑤ → ⑥ 候选文件 · ⑤ → ④ 执行状态</span></h3>
            <div class="dbgTable"><table>
              <thead><tr><th>镜头</th><th>模型任务号</th><th>状态</th><th>模拟耗时</th><th>产物</th></tr></thead>
              <tbody><tr v-for="a in attempts" :class="{focus:gateway===a}" :key="a.request_id" @click="pick(p.shots.findIndex(s=>s.id===a.shot_id));takeNumber=a.version">
                <td><button>{{a.shot_id}} · V{{a.version}}</button></td><td>{{a.job_id??'未知'}}</td><td>{{a.status}}</td><td>{{a.elapsed_seconds}}s</td><td>{{a.response?.asset??'等待中'}}</td>
              </tr></tbody>
            </table></div>
            <p v-if="!attempts.length" class="subline">尚未发出生成请求。</p>
            <details v-if="gateway"><summary>请求与响应 JSON　·　提交 1 次　查单 {{gateway.lookup_count}} 次　¥0</summary><pre>{{JSON.stringify(gateway,null,2)}}</pre></details>
          </article>
        </template>
        <template v-else-if="moduleId===6">
          <article>
            <h3><FileInput/>输入 <span>⑤ → ⑥ 候选视频 · ⑦ → ⑥ 成片归档</span></h3>
            <div v-if="info?.metadata" class="sourceBox">
              <b>{{info.ref}}　·　{{info.metadata.file}}　·　{{(info.metadata.bytes/1048576).toFixed(2)}} MiB</b>
              <p>{{info.request_id}}　→　{{info.ref}}　·　{{info.metadata.width}} × {{info.metadata.height}}　·　{{info.metadata.fps}} fps　·　{{info.metadata.frames}} 帧　·　H.264 / MP4</p>
            </div>
            <p v-else>等待模型网关返回候选文件。</p>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>保留历史版本 · 只选用当前已审候选</span></h3>
            <ul class="basis">
              <li><Check/>文件规格取自预制样片，按帧率与时长核对帧数。画面质量由人工审核。</li>
              <li v-if="info"><Check/>{{info.ref}} {{stateLabel(info.verdict)}}，{{!info.current?'历史版本仅供追溯。':info.selected?'④ 可复用该选段。':'尚不可加入合成清单。'}}{{info.feedback}}</li>
              <li v-if="info?.parent"><Check/>从 {{info.parent}} 派生，仅新增 {{info.ref}}，保留原请求和反馈。</li>
            </ul>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>⑥ → ④ 选片依据 · ⑥ → ⑦ 源文件</span></h3>
            <div class="dbgTable"><table>
              <thead><tr><th>资产</th><th>来源</th><th>审核</th><th>被引用</th><th>文件</th></tr></thead>
              <tbody><tr v-for="a in d.assets" :key="a.ref" :class="{focus:info===a}">
                <td><button @click="pick(p.shots.findIndex(s=>a.ref.startsWith(s.id+'@')));takeNumber=Number(a.ref.split('@')[1])">{{a.ref}}</button></td>
                <td>{{a.parent||'初次生成'}}</td><td>{{stateLabel(a.verdict)}}</td><td>{{a.used_by.join('、')||(a.selected?'已选段':'未选用')}}</td>
                <td><a class="link" :href="asset(a.url)" :download="a.metadata?.file">下载</a></td>
              </tr></tbody>
            </table></div>
            <p v-for="f in d.files" class="subline">{{f.ref}}　←　{{f.sources.join(' + ')}}　·　{{f.current?'当前':'历史'}}</p>
          </article>
        </template>
        <template v-else-if="moduleId===7">
          <article>
            <h3><FileInput/>输入 <span>④ 选段清单 + ⑥ 源文件 · {{selection.length}} / {{p.shots.length}} 镜</span></h3>
            <div class="segments"><div v-for="r in trace.rows" :style="{flex:r.seconds}" :class="{unready:!r.approved}">
              <b>{{r.selection?.asset??r.id+' 待选'}}</b><small>[{{r.range.join(', ')}})</small>
            </div></div>
            <div class="subline">源区间　{{composition.input.cuts.map(c=>c.id+' ['+c.source.range.join(', ')+')').join('　·　')||'尚无已审片段'}}</div>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>首帧从 0 开始，区间左闭右开</span></h3>
            <ul class="basis">
              <li><Check/>逐段检查源文件范围、分辨率与帧率。目标时间线需要连续覆盖 [0, {{trace.frames}})，不能有重叠或空帧。</li>
              <li><Check/>按原顺序直切。输出 H.264 / MP4，{{p.output.fps}} fps，无音轨和字幕。使用内置成片模拟合成。</li>
            </ul>
            <div class="gate" :class="{ok:d.ready}">{{d.ready?'源文件与时间线校验通过，'+trace.frames+' 帧可连续拼接。':'等待所有镜头通过审核和规格检查。'}}</div>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>⑦ → ⑧ 成片与清单 · ⑦ → ⑥ 归档</span></h3>
            <div v-if="last" class="params"><span>{{last.media.ref}}</span><span>{{composition.output.file?.metadata?.file}}</span><span>{{trace.frames/p.output.fps}} 秒</span><span>{{d.checked?'成片规格通过':'需要复核'}}</span></div>
            <p v-else>{{d.ready?'已具备合成条件，等待执行。':'暂不合成。'}}</p>
            <details v-if="composition.decision.ffmpeg_example"><summary>FFmpeg 参数示例与模拟执行记录</summary>
              <pre>{{JSON.stringify(composition.decision.ffmpeg_example,null,2)}}</pre>
              <p v-if="last">读取 {{selection.length}} 个选段 → 逐段裁切 → 重置时间戳 → 顺序拼接 → 校验 {{composition.output.file?.metadata?.frames}} 帧 → 归档 {{last.media.ref}}</p>
            </details>
          </article>
        </template>
        <template v-else>
          <article>
            <h3><FileInput/>输入 <span>⑦ 成片与清单 + ④ 发布确认</span></h3>
            <div class="sourceBox"><b>{{last?.media.ref??'尚无当前成片'}}　→　{{delivery.input.receiver}}</b>
              <p>{{p.id}}　·　输入 V{{p.revision}}　·　{{d.deliveryId??'等待发布'}}　·　已发送 {{d.notifications.length}} 次</p>
              <p v-if="last">选段　{{last.manifest.shots.map(s=>s.source.asset).join(' + ')}}</p>
            </div>
          </article>
          <ProcessSteps :steps="process"/>
          <article>
            <h3><GitBranch/>决策依据 <span>按 delivery_id 去重</span></h3>
            <ul class="basis">
              <li><Check/>确认成片与清单后发送 render.result。接收方、项目、任务、输入版本和交付编号都匹配才接受 render.ack。</li>
              <li v-if="point?.state==='ack_lost'" class="warn"><CircleAlert/>回执超时，核查后仍未确认。保留交付编号与成片版本，等待重发通知。</li>
              <li v-else-if="point&&point.sends>1"><Check/>两次通知沿用 {{d.deliveryId}}。接收方按相同编号去重，未重复合成或生成。</li>
              <li v-else><Check/>回执超时先核查原交付记录，仅在仍未确认时重发同一通知。</li>
            </ul>
          </article>
          <article>
            <h3><FileOutput/>输出 <span>⑧ → ④ 交付结果 · {{delivery.decision.state}}</span></h3>
            <div class="gate" :class="{ok:d.acknowledgement}"><component :is="d.acknowledgement?CheckCircle2:Clock3"/>{{d.deliveryStatus}}　{{d.acknowledgement?'业务回执匹配，允许结单。':d.awaiting?'通知已发送，暂不结单。':'尚无业务回执。'}}</div>
            <div v-if="last" class="fileActions">
              <a class="btn" :href="asset(last.media.url)" :download="p.id+'-'+last.media.ref+'.mp4'"><Download/>成片 MP4</a>
              <button class="btn" @click="saveFile(last.manifest.full_prompt,'prompt')"><Download/>整片 Prompt</button>
              <button class="btn" @click="saveFile(last.manifest,'manifest')"><Download/>交付清单</button>
            </div>
            <details v-if="d.notifications.length"><summary>通知与回执 JSON · {{d.notifications.length}} 次通知</summary><pre>{{JSON.stringify(delivery.output,null,2)}}</pre></details>
          </article>
        </template>
        </template>
        <div class="dbgNav">
          <small>关联模块</small>
          <button v-for="target in handoff[moduleId]" :key="target" class="link" @click="moduleTo(target);windowTop()">{{target}} {{moduleNames[target-1]}}<ChevronRight/></button>
        </div>
      </section>
    </div>
    <section class="card traceHistory" ref="historyPanel">
      <header class="dbgSub">
        <div class="traceTabs">
          <button v-for="(label,i) in recordTabs" :aria-pressed="records===label" @click="records=label">
            <component :is="[Clock3,Split,Server,Database,ScrollText][i]"/>{{label}}<small>{{historyCount[i]}}</small>
          </button>
        </div>
        <button class="quiet" @click="raw(true)"><Braces/>完整调试 JSON</button>
      </header>
      <template v-if="records==='执行时间线'">
        <div class="eventRail" ref="rail">
          <button v-for="s in timeline" :key="s.id" :data-index="s.index" :class="{future:inReplay&&s.index>play,related:s.module===moduleId}"
            :aria-current="s.index===currentIndex?'step':undefined" @click="jump(s.index)">
            <small>{{s.id}} · {{s.seconds}}s</small><i></i><b>{{moduleNames[s.module-1]}}</b>
            <span>{{s.title}}</span>
            <span class="handover">{{endpoint(s.from)}} → {{endpoint(s.to)}}</span>
            <span class="execState" :data-status="inReplay&&s.index>play?'未执行':s.status">{{inReplay&&s.index>play?'未执行':s.status}}</span>
            <ChevronRight/>
          </button>
          <p v-if="!timeline.length">输入草稿暂无执行记录。</p>
        </div>
      </template>
      <template v-if="records==='完整日志'">
        <p v-if="!calls.length">当前为输入预览，没有执行记录。</p>
        <details v-for="c in calls" :key="c.id">
          <summary><small>{{c.id}} · {{c.seconds}}s</small><b>{{moduleNames[c.module-1]}}</b><span>{{c.title}}　·　{{c.status}}</span><ChevronDown/></summary>
          <pre>{{JSON.stringify(c,null,2)}}</pre>
        </details>
      </template>
      <template v-if="records==='模块交接'">
        <details v-for="t in transfers" class="transfer" :key="t.from">
          <summary><b>{{t.from}}</b><strong>{{t.name}}</strong><span>{{t.brief}}</span><ChevronDown/></summary>
          <pre>{{JSON.stringify(t.body,null,2)}}</pre>
        </details>
      </template>
      <template v-if="records==='模型调用'">
        <p v-if="!attempts.length">只有方案预览，尚未发起模拟生成。</p>
        <details v-for="a in attempts" :key="a.request_id">
          <summary><small>{{a.seq?'序号 '+a.seq:'历史'}}</small><b>{{a.shot_id}} · V{{a.version}} {{a.current?'（当前）':''}}</b>
            <span>{{a.based_on?'基于 V'+a.based_on+' 重做':'模拟生成'}}　{{a.request.profile}} · {{a.request.duration_seconds}} 秒 → {{a.response?.asset??a.status}}　{{a.review?stateLabel(a.review):''}}　·　{{a.request_id}}</span><ChevronDown/></summary>
          <pre>{{JSON.stringify(a,null,2)}}</pre>
        </details>
      </template>
      <template v-if="records==='资产关系'">
        <p v-if="!d.assets.length">尚无候选和成片。</p>
        <details v-for="a in d.assets" :key="a.ref">
          <summary><small>{{a.ref}}</small><b>{{stateLabel(a.verdict)}}</b><span>{{a.request_id}}　·　{{a.parent?a.parent+' → ':''}}{{a.ref}}　→　{{a.used_by.join('、')||(a.selected?'已选，待合成':'未选用')}}</span><ChevronDown/></summary>
          <pre>{{JSON.stringify(a,null,2)}}</pre>
        </details>
        <details v-for="f in d.files" :key="f.ref">
          <summary><small>{{f.ref}}</small><b>{{f.current?'当前成片':'历史成片'}}</b><span>{{f.sources.join(' + ')}} → {{f.ref}} → {{f.delivery_id??'等待发布'}}</span><ChevronDown/></summary>
          <pre>{{JSON.stringify(f,null,2)}}</pre>
        </details>
      </template>
    </section>
    <dialog class="traceRaw" ref="reader" @click.self="reader?.close()">
      <div>
        <div class="dbgSub"><h2><Braces/>{{data?'完整调试数据':here.title+' · 输入输出'}}</h2><button class="icon" aria-label="关闭原始数据" @click="reader?.close()"><X/></button></div>
        <div class="rawControls"><button v-for="m in flow" :class="{active:!data&&moduleId===m.id}" @click="moduleTo(m.id);data=false">{{m.title}}</button><button :class="{active:data}" @click="data=true">全部</button></div>
        <pre>{{JSON.stringify(data?bundle:moduleData(moduleId),null,2)}}</pre>
      </div>
    </dialog>
  </template>
</div>
</template>
<style src="./debug.css"></style>
