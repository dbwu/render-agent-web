<script setup lang="ts">
import {computed,ref,reactive,onBeforeUnmount,watch,nextTick} from 'vue'
import {Activity,ArrowRight,ArrowUpRight,AudioLines,Box,Check,ChevronDown,ChevronRight,ChevronsLeft,ChevronsRight,ClipboardCheck,CloudCog,Database,Download,GitBranch,Inbox,LayoutGrid,ListVideo,Pause,Play,RotateCcw,ScanEye,Send,SlidersHorizontal,SquareStack,Workflow,Clapperboard,Waves,Origami,CarFront,FileJson,MousePointerClick,X} from 'lucide-vue-next'
import Viewer from './Viewer.vue'
import {projects,timeline} from './projects'
import {asset} from '../full/asset'
import {modules,modes,phases,start,pad,decide,advance,generationCount,faulty,candidate,deliveryId,type Call,type Mode,type Run} from './engine'

const symbols={loop:Waves,fold:Origami,event:AudioLines,space:Box,car:CarFront}
const icons=[Inbox,ListVideo,SlidersHorizontal,Workflow,CloudCog,Database,Clapperboard,Send]
const current=ref(0), mode=ref<Mode>('repair'), audit=ref(false),history=ref(false)
const p=computed(()=>projects[current.value])
const sessions=reactive<Record<string,Run>>({})
const key=computed(()=>p.value.id+':'+mode.value)
function init(){if(!sessions[key.value])sessions[key.value]=start(p.value,mode.value)}
init()
const r=computed(()=>sessions[key.value])
const focus=ref(0), mod=ref(0), replay=ref(false),viewer=ref<InstanceType<typeof Viewer>>()
const call=computed(()=>r.value.calls[focus.value-1])
const visible=computed(()=>replay.value?r.value.calls.slice(0,focus.value):r.value.calls)
const callsFor=(id:number)=>visible.value.filter(c=>c.module===id)
const status=(id:number)=>callsFor(id).at(-1)
const material=computed(()=>candidate(p.value,r.value.version))
const isFault=computed(()=>faulty(r.value))
const evidence=computed(()=>p.value.issue)
const previewVersion=ref(1)
const currentTake=computed(()=>previewVersion.value===r.value.version)
const allowed=computed(()=>currentTake.value&&!isFault.value&&p.value.checks.every(c=>r.value.checks.includes(c)))
const phase=computed(()=>r.value.phase)
const dialog=ref<HTMLDialogElement>(),popup=ref<'info'|'reset'|'data'>('info')
const branch=ref<HTMLDetailsElement>()
const oldMvp=location.protocol==='file:'?'./RenderLab.html#debug':'/mvp/#debug'
const oldFull=location.protocol==='file:'?'./RenderLab-Full.html':'/full/'
const rows=ref<HTMLElement>()
function pick(c:Call){
 previewVersion.value=c.version
 focus.value=c.seq
 mod.value=c.module
 history.value=false
}
function latest(){pick(r.value.calls.at(-1)!)}
latest()
let interval:number|undefined
function halt(){
 window.clearInterval(interval)
 replay.value=false
}
function choose(c:Call){
 halt();audit.value=false;pick(c)
}
function selectModule(id:number){
 halt()
 audit.value=false
 history.value=false
 mod.value=id
 previewVersion.value=status(id)?.version??r.value.version
 focus.value=status(id)?.seq??0
}
function resetView(){
 viewer.value?.stop()
 halt()
 latest()
}
watch([current,mode],()=>{init();audit.value=false;resetView()},{flush:'sync'})
onBeforeUnmount(halt)
function openReview(){
 halt()
 latest()
 audit.value=true
 viewer.value?.jump(evidence.value.focus[0])
}
function review(pass:boolean){
 if(currentTake.value&&decide(p.value,r.value,previewVersion.value,pass))latest()
}
function proceed(){
 advance(p.value,r.value)
 latest()
}
function toggleReplay(){
 if(replay.value){halt();return}
 audit.value=false
 viewer.value?.stop()
 pick(r.value.calls[0])
 replay.value=true
 interval=window.setInterval(()=>{
   if(focus.value>=r.value.calls.length)halt()
   else pick(r.value.calls[focus.value])
 },1100)
}
function show(t:typeof popup.value){
 popup.value=t
 branch.value?.removeAttribute('open')
 dialog.value?.showModal()
}
function reset(){
 sessions[key.value]=start(p.value,mode.value)
 resetView()
 audit.value=false
 dialog.value?.close()
}
watch([focus,key],async()=>{
 await nextTick()
 const table=rows.value
 const el=table?.querySelector<HTMLElement>('.selected')
 if(!el||!table)return
 const y=el.offsetTop
 if(y<table.scrollTop||y+el.offsetHeight>table.scrollTop+table.clientHeight)table.scrollTop=y-table.clientHeight/2+el.offsetHeight/2
},{immediate:true})
function save(){
 const data={simulation:true,project:p.value,shots:timeline(p.value),run:r.value,selected_call:call.value?.seq??null,
  delivery:r.value.phase==='done'?{id:deliveryId(p.value,r.value),confirmed:true,recipient:p.value.owner}:null}
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.download=p.value.id+'-'+r.value.mode+'.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
const action=computed(()=>({review:'进入审核',repair:'查看修复方案',ready:'前往交付',lost:'处理回执超时',done:'查看交付记录'})[phase.value])
const hint=computed(()=>({review:isFault.value?evidence.value.name+'，需人工复核':'检查完成，等待签署',repair:'已退回，等待确认修复范围',ready:'版本已批准，等待交付',lost:'通知已发送，确认回执超时',done:'接收方已确认'})[phase.value])

</script>
<template>
<header>
 <div class="brand"><img :src="asset('./mark.svg')" alt="">RenderLab <i>WEB</i></div>
 <nav><button :class="{on:!audit}" @click="audit=false"><Activity/>调试视图</button><button :class="{on:audit}" @click="openReview"><ClipboardCheck/>人工审核</button></nav>
 <div class="utility">
  <span class="offline"><i/>离线模拟</span>
  <details ref="branch" @keydown.esc="branch?.removeAttribute('open')"><summary><LayoutGrid/>版本入口<ChevronDown/></summary>
   <div class="menu"><a :href="oldMvp" target="_blank" rel="noopener">MVP · 纯文本流程<ArrowUpRight/></a><a :href="oldFull" target="_blank" rel="noopener">完整版 · 汽车广告<ArrowUpRight/></a><button @click="show('info')">工作台说明<ChevronRight/></button></div>
  </details>
  <button class="outline" @click="save"><Download/><span>导出记录</span></button>
 </div>
</header>
<div class="shell" @click="branch?.removeAttribute('open')">
 <aside>
  <h3>演示项目 <small>{{pad(projects.length)}}</small></h3>
  <div class="cases">
   <button v-for="(item,i) in projects" :key="item.id" :class="{active:i===current}" @click="current=i">
    <component :is="symbols[item.art]"/> {{item.group}} <ChevronRight v-if="i===current"/>
   </button>
  </div>
  <h3>模块执行 <small>{{pad(modules.length)}}</small></h3>
  <div class="moduleList">
   <button v-for="(name,i) in modules" :key="i" @click="selectModule(i+1)" :class="{active:!audit&&mod===i+1}" :title="name+' · '+callsFor(i+1).length+' 次调用'">
    <component :is="icons[i]"/>{{name}}
    <small>{{callsFor(i+1).length}}</small>
    <i class="dot" :class="{used:status(i+1),pending:status(i+1)?.status!=='完成'&&status(i+1)?.version===r.version&&((i===5&&phase==='review')||(i===7&&phase==='lost'))}"></i>
   </button>
  </div>
  <div class="legend"><span><i class="dot used"/>已执行</span><span><i class="dot pending"/>待处理</span><span><i class="dot"/>未调用</span></div>
  <div class="sidefoot"><button @click="show('info')"><MousePointerClick/>走查说明</button><small>v0.1</small></div>
 </aside>
 <main>
  <div class="topline">
   <div><div class="title"><h1>{{p.name}}</h1><em :class="{ok:phase==='done'||phase==='ready'}">{{phases[phase]}}</em></div>
    <p class="spec">{{p.id}}<b/>{{p.size.join(' × ')}}<b/>{{p.fps}} fps<b/>{{timeline(p).at(-1)!.end/p.fps}} 秒<b/>{{p.shots.length}} 镜</p>
   </div>
   <div class="controls"><div class="seg" aria-label="流程情景"><button v-for="(label,k) in modes" :class="{on:mode===k}" @click="mode=k">{{label}}</button></div>
   <button class="outline" title="重置当前情景" @click="show('reset')"><RotateCcw/></button></div>
  </div>
  <div class="columns">
   <Viewer :key="key" ref="viewer" v-model:version="previewVersion" :p="p" :r="r"/>
   <section class="inspector panel" v-if="!audit">
    <div class="tabs"><button :class="{on:!history}" @click="history=false">调用详情</button><button :class="{on:history}" @click="history=true">模块历史 <small>{{callsFor(mod).length}}</small></button>
     <button v-if="call" class="raw" @click="show('data')" title="查看原始数据"><FileJson/> JSON</button>
    </div>
    <div class="inspectBody" :key="mod+'-'+focus+'-'+history">
     <div class="kicker"><component :is="icons[mod-1]"/> {{modules[mod-1]}} <small v-if="call">#{{pad(focus)}}</small></div>
     <template v-if="!status(mod)">
      <div class="idle"><SquareStack/><h4>当前暂无调用</h4>
      <p>{{mod===5&&!p.shots.some(s=>s.source==='model')?p.why:mod===8?'候选通过审核后，才能发出交付通知。':'此阶段尚未产生该模块的执行记录。'}}</p></div>
     </template>
     <template v-else-if="history">
      <button class="hist" v-for="c in callsFor(mod)" @click="choose(c)"><small>#{{pad(c.seq)}}</small><div>{{c.title}}<p>V{{pad(c.version)}} · {{c.status}}</p></div><ChevronRight/></button>
     </template>
     <template v-else-if="call">
      <div class="path"><button v-if="call.parent" @click="choose(r.calls[call.parent-1])">#{{pad(call.parent)}} {{modules[r.calls[call.parent-1].module-1]}}</button><span v-else>{{p.owner}}</span><ArrowRight/>{{call.title}}</div>
      <article v-for="(caption,field) in {input:'输入',process:'处理过程',basis:'决策依据',output:'输出'}">
        <h5>{{caption}}</h5><p>{{call[field]}}</p>
      </article>
     </template>
    </div>
    <footer class="action"><div><ScanEye/>{{hint}}</div><button class="primary" @click="openReview">{{action}}<ArrowRight/></button></footer>
   </section>
   <section v-else class="inspector panel review">
    <div class="tabs"><strong>{{phase==='review'?'候选审核':phase==='repair'?'修复确认':'交付确认'}}</strong><button class="raw" @click="audit=false"><Activity/> 调试视图</button></div>
    <div class="inspectBody" :key="phase">
     <div class="version">{{material}} <span>{{p.reviewer}}</span></div>
     <div class="notice" v-if="!currentTake"><b>历史候选只读</b>正在回看 V{{pad(previewVersion)}}。<button @click="previewVersion=r.version">返回当前版本 →</button></div>
     <template v-else-if="phase==='review'">
      <div class="notice" :class="{safe:!isFault}"><b>{{isFault?evidence.name:'待人工复核'}}</b>{{isFault?evidence.evidence:r.version>1?evidence.remedy+' 请检查新版本。':'该候选未命中预设风险。请对照画面逐项确认。'}}</div>
      <label class="check" v-for="text in p.checks"><input type="checkbox" :value="text" v-model="r.checks"/>{{text}}</label>
      <div class="noteTitle">审核意见<button @click="r.note=evidence.evidence">填入示例</button></div>
      <textarea v-model="r.note" rows="2" placeholder="退回时请说明偏差与位置"></textarea>
      <p class="tip" v-if="isFault">当前模拟风险未解决，请填写意见并退回修复。</p>
     </template>
     <template v-else-if="phase==='repair'">
      <article><h5>退回意见</h5><p>{{r.decisions.at(-1)?.note}}</p></article>
      <article><h5>示例修复方案</h5><p>{{evidence.remedy}}</p></article>
      <article><h5>继续复用</h5><p>{{evidence.keep}}</p></article>
      <div class="notice">将新增 {{evidence.cause==='render'?1:0}} 次模型请求。V{{pad(r.version)}} 保留，新候选需重新签署。自填意见由审核人核对是否适用此方案。</div>
     </template>
     <template v-else>
      <div class="notice" :class="{safe:phase!=='lost'}"><b>{{hint}}</b>{{phase==='lost'?'沿用交付编号，仅重发通知。无需重新生成或合成。':'本次模拟只在本地更新交付状态。'}}</div>
      <article v-for="(detail,label) in {'交付编号':deliveryId(p,r),'接收方':p.owner,'交付内容':p.shots.map(s=>s.name).join(' / '),'模型请求':generationCount(r)+' 次'}">
       <h5>{{label}}</h5><p>{{detail}}</p>
      </article>
     </template>
     <details class="records" v-if="r.decisions.length">
      <summary>审核记录 · {{r.decisions.length}} <ChevronDown/></summary>
      <p v-for="d in r.decisions">V{{pad(d.version)}} · {{d.approved?'通过':'退回'}} · {{d.reviewer}}<br>{{d.note||d.checklist.join('、')}}</p>
     </details>
    </div>
    <footer class="action" v-if="!currentTake"><button class="outline" @click="previewVersion=r.version">回到 V{{pad(r.version)}}</button></footer>
    <footer class="action" v-else-if="phase==='review'"><button class="outline" @click="review(false)" :disabled="!r.note.trim()">退回修复</button><button class="primary" @click="review(true)" :disabled="!allowed"><Check/>审核通过</button></footer>
    <footer v-else class="action"><button class="outline" @click="audit=false">查看调用</button>
     <button v-if="phase==='done'" class="primary" @click="save"><Download/>下载记录</button>
     <button v-else class="primary" @click="proceed">{{phase==='ready'?'模拟交付':phase==='lost'?'重发通知':'确认并修复'}}<ArrowRight/></button>
    </footer>
   </section>
  </div>
  <section class="trace panel">
   <div class="bar"><GitBranch/><h2>执行时间线</h2><small>{{visible.length}} 次调用 <b/> {{visible.filter(c=>c.module===5).length}} 次模型请求</small>
    <div class="controls">
     <button title="上一次调用" :disabled="focus<2" @click="choose(r.calls[focus-2])"><ChevronsLeft/></button>
     <button class="replay" @click="toggleReplay"><Pause v-if="replay"/><Play v-else/>{{replay?'停止回放':'回放调用'}}</button>
     <button title="下一次调用" :disabled="focus===r.calls.length" @click="choose(r.calls[focus])"><ChevronsRight/></button>
    </div>
   </div>
   <div class="rail" ref="rows">
    <button v-for="c in visible" :key="c.seq" :class="{selected:focus===c.seq&&!audit}" @click="choose(c)">
     <span class="seq">#{{pad(c.seq)}}</span>
     <span class="mod"><component :is="icons[c.module-1]"/>{{modules[c.module-1]}}</span>
     <span class="move">{{c.title}}</span>
     <span class="parent">{{c.parent?'来自 #'+pad(c.parent):'入口'}} <ArrowRight/> V{{pad(c.version)}}</span>
     <span class="result" :class="{warn:c.status!=='完成'}"><i/>{{c.status}}</span><ChevronRight/>
    </button>
   </div>
  </section>
 </main>
</div>
<dialog ref="dialog" @click.self="dialog?.close()">
 <section>
  <button class="close" @click="dialog?.close()" aria-label="关闭"><X/></button>
  <template v-if="popup==='reset'"><h2>重置本次演示？</h2><p>仅清空「{{p.group}} · {{modes[mode]}}」的本地审核与执行记录。</p><button class="primary" @click="reset">确认重置</button></template>
  <template v-if="popup==='data'"><h2>调用记录</h2><pre>{{JSON.stringify({task:p.id,moduleName:modules[mod-1],...call},null,2)}}</pre></template>
  <template v-if="popup==='info'">
   <h2>工作台走查</h2>
   <p>选择项目和流程情景。当前页面内分别保留各情景进度，刷新后恢复初始数据。界面只使用本地模拟记录。</p>
   <p>在调试视图选模块或时间线行，核对输入、处理、依据和输出。回放只逐次显示已有记录，风险标记保留当时结论。</p>
   <p>局部修复时，先看证据帧，填入示例并退回。确认修复后切换 V01 与 V02 对照，逐项审核当前版本再交付。修复方案按案例预设，不解析自由文本。</p>
   <p>正常流程直接逐项批准。异常恢复在交付后模拟回执超时，按原编号重发通知。不同项目可以有零次模型调用。</p>
   <p>画面为动态图示或内置样片。审核、模型、质检和交付均为模拟。汽车广告完整版和 MVP 可从版本入口分别打开。</p>
  </template>
 </section>
</dialog>
</template>
