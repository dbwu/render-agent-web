<script setup lang="ts">
import { ref, reactive, computed, watch, nextTick } from 'vue'
import { Activity, ArrowRight, ArrowLeft, BadgeCheck, Boxes, Box, Braces, Check, CheckCircle2, ChevronRight, CircleAlert, CircleHelp, ClipboardCheck, Clock3, Database, Download, Eye, FileText, Film, GitBranch, History, Layers, ListVideo, RefreshCcw, ScanLine, Send, Server, SlidersHorizontal, TriangleAlert, UserRound, WandSparkles, Workflow, X } from 'lucide-vue-next'
import { asset } from './asset'
import { create, advance, decide, titles, routes, shots, cases, modules, count, currentAsset, nodeFor, destination, actionLabel, reviewItems, changeFor, canUse, delivery, request, type Task, type Route, type Result, type Phase, type Entry } from './production'
import WhitePreview from './WhitePreview.vue'
import PlanGraph from './PlanGraph.vue'
import Clip from './Clip.vue'
const projects=reactive(cases.map(c=>create(c.id)))
const idx=ref(0)
const t=computed(()=>projects[idx.value])
const tabs=['调试视图','审核工作台','交付中心'] as const
const tab=ref<typeof tabs[number]>('调试视图')
const icons=[FileText,ListVideo,SlidersHorizontal,Workflow,Server,Database,Boxes,Send,ScanLine]
const names=[...modules,'质检与修复']
const m=ref(9),shot=ref(1),node=ref('F')
const ph=computed(()=>t.value.phase)
const isLayer=computed(()=>t.value.route==='L')
const isReview=(p:Task)=>p.phase==='q'||p.phase==='f'
const pending=computed(()=>projects.filter(isReview))
const reviews=computed(()=>projects.flatMap(p=>p.approvals))
const archived=ref(false)
const route=computed(()=>routes[t.value.route])
const phaseSteps=['方案确认','几何预演','试片与审核','正式制作','成片检查','交付']
const flow=computed(()=>{const i=({plan:0,white:1,trial:2,q:2,sign:3,timeout:3,f:3,fix:t.value.returned==='q'?2:3,out:4,crop:4,ready:5,sent:5,lost:5,done:6})[ph.value]
return phaseSteps.map((name,j)=>({name,index:j,state:i===j?'current':i>j?'past':'later'})).filter(x=>x.index!==1||t.value.white)})
const fault=computed(()=>({white:t.value.track==='base'?'G':undefined,timeout:'N',fix:t.value.returned==='q'?'Q':'F',crop:'O',lost:'D'} as Partial<Record<Phase,string>>)[ph.value])
const nextPage=computed(()=>destination(t.value))
const filmFile=computed(()=>t.value.bad?'film':'film-b')
const frameFile=computed(()=>t.value.bad&&ph.value!=='q'?'a2':'a2b')
const candidate=computed(()=>currentAsset(t.value))
const reviewing=computed(()=>isReview(t.value))
const exportView=computed(()=>!!t.value.film&&!['fix','f'].includes(ph.value))
const qcVersion=computed(()=>exportView.value?'FILM@'+t.value.film:t.value.version?'A2@'+t.value.version:t.value.trial?'TEST@'+t.value.trial:'待取证')
const hazard=computed(()=>t.value.bad&&ph.value!=='q'&&!exportView.value)
const selected=computed(()=>shots[shot.value])
const raw=ref<HTMLDialogElement>()
const modal=ref<'reset'|'json'|'help'|'history'>('json')
const focus=ref<Entry>()
const note=ref(''),checks=ref<string[]>([]),token=ref('')
const compare=ref(false),sourcePreview=ref(false)
const logFilter=ref(0),message=ref('')
const moduleEvents=computed(()=>t.value.logs.filter(e=>e.module===m.value))
const events=computed(()=>[...t.value.logs].filter(e=>!logFilter.value||e.module===logFilter.value).reverse())
const repairText=computed(()=>changeFor(t.value))
const onHold=computed(()=>ph.value==='fix'&&t.value.cause==='product')
const sampleNote='首秒第 18 帧附近有反光，前标难以辨认，请调整机位和高光后复核。'
const firstApproved=computed(()=>t.value.approvals.find(a=>a.stage==='q'&&a.result==='通过'))
const canApprove=computed(()=>checks.value.length===4&&checks.value.every(c=>c==='通过'))
const receipt=computed(()=>({
 project_id:'CAR',task_id:t.value.id,plan:'PLAN@'+t.value.plan,route:t.value.route,white_previs:t.value.white,
 output:{fps:24,size:[1920,1080],frames:288,sound:false},asset:'FILM@'+t.value.film,
 shots:shots.map((s,i)=>({shot:s.id,source:s.id+'@'+(i===1?t.value.version:1),source_range:[0,s.frames],range:[s.start,s.start+s.frames],prompt:i===1&&t.value.adjusted?s.prompt+' '+repairText.value:s.prompt})),
 approval:t.value.approvals.filter(a=>a.result==='通过'&&a.asset==='A2@'+t.value.version).at(-1),
 delivery_id:t.value.sends?delivery(t.value):null,acknowledged:ph.value==='done'
}))
const report=computed(()=>({simulation:true,task:t.value,selected_node:node.value,route:route.value,node_count:count(t.value),
 target:{scene:'SC-AD12@2',requirements:reviewItems,shots},manifest:t.value.film?receipt.value:null}))
const context=computed(():Record<Phase,string>=>({
 plan:'选择联合输入方案，确认试片许可。A1、A3 沿用已核准的实拍选段。',
 white:t.value.track==='base'?'原轨迹在第 18 帧附近被结构遮挡，G 未通过。请先比较外移轨迹。':'新轨迹待核验。通过后把轨迹和凭据交给 K，继续制作试片。',
 trial:t.value.white?'已选轨迹通过。制作 3 组空景和车辆层试片。':'按当前计划制作试片，试片通过后再申请正式制作。',
 q:'逐项复核试片。试片结论只对当前方案有效，不等于正式生成授权。',
 sign:'试片已通过。核对本版正式制作规格和费用，再单独授权。',
 timeout:'模型受理状态未知。按原请求编号查单，暂停重复提交。',
 f:t.value.bad?'前标存在高光遮挡风险。请人工核对首秒连续画面，再决定是否选用。':'技术检查已完成。正式候选需要独立复核后才能进入合成清单。',
 fix:onHold.value?'缺少产品依据，待上游补证后重新确认归因。':'本版已退回。复核修复范围并授权新尝试，旧候选与意见保留。',
 out:'三个选段已通过。按 72 + 96 + 120 帧直切并检查成片。',
 crop:'源片通过，导出画面发生裁切。仅修正 O 节点并重验成片。',
 ready:'导出检查通过。确认成片与清单后，向场记 Agent 发送结果通知。',
 sent:'通知已发出。等待场记 Agent 对同一交付编号返回业务回执。',
 lost:'等待回执超时。复用原交付编号，仅重发通知。',
 done:'回执与本任务的版本、接收方和交付编号一致，交付完成。'
}))
let timer:number
function say(s:string){message.value=s;clearTimeout(timer);timer=window.setTimeout(()=>message.value='',3300)}
function top(){window.scrollTo({top:0,behavior:'instant'})}
function moduleTo(id:number){m.value=id;tab.value='调试视图';shot.value=1;node.value=nodeFor(t.value);compare.value=false;sourcePreview.value=false;top()}
function select(i:number){message.value='';idx.value=i;moduleTo(nextPage.value)}
function restart(){projects[idx.value]=create(t.value.kind);select(idx.value);raw.value?.close();say('已重置当前场景，其他场景保持不变')}
function chooseRoute(r:Route){
 const p=t.value
 if(p.phase!=='plan')return
 if(p.route!==r)p.plan++
 p.route=r
 if(r!=='L')p.white=false
}
function openModal(which:typeof modal.value,entry?:Entry){modal.value=which;focus.value=entry;raw.value?.showModal()}
function reviewTask(i:number){
 idx.value=i;tab.value='审核工作台';archived.value=false;compare.value=false
 token.value=t.value.id+'|'+candidate.value
 checks.value=reviewItems.map(()=>'待确认')
 note.value=hazard.value?sampleNote:''
 top()
}
function changeTab(s:typeof tabs[number]){
 if(s==='调试视图'){moduleTo(nextPage.value);return}
 if(s==='审核工作台'){
   const target=reviewing.value?idx.value:projects.findIndex(isReview)
   if(target>=0){reviewTask(target);return}
   archived.value=true
 }
 tab.value=s;top()
}
function verdict(result:Result){
 const p=t.value
 if(token.value!==p.id+'|'+candidate.value||!decide(p,candidate.value,result,result==='通过'&&note.value===sampleNote?'人工复核未发现遮挡，已确认首秒可辨。':note.value,checks.value)){say('请检查审核版本、核对项和意见');return}
 say(result==='通过'?'已记录本版通过凭据':'已退回并冻结本版选用')
 moduleTo(nextPage.value)
}
function save(data:unknown,label:string){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download=t.value.id+'-'+label+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function act(){
 if(tab.value==='调试视图'&&m.value!==nextPage.value){moduleTo(nextPage.value);return}
 if(reviewing.value){reviewTask(idx.value);return}
 if(ph.value==='done'){save(receipt.value,'manifest');return}
 const stay=tab.value==='交付中心'
 advance(t.value)
 if(!stay)moduleTo(nextPage.value)
 else top()
}
function audit(stage:'q'|'f'){return t.value.approvals.filter(a=>a.stage===stage).at(-1)}
const routeIds:Route[]=['R1','R2','L']
const statuses=computed(()=>reviewItems.map((name,i)=>({
  name,status:i===0&&t.value.crop?'裁切失败':hazard.value&&i===2?'疑似反光':ph.value==='fix'&&i===2?'已退回':reviewing.value&&(i===2||i===3)?'人工复核':'未见异常'
})))
function jumpStage(index:number){moduleTo([3,7,4,5,9,8][index])}
function followLog(e:Entry){raw.value?.close();moduleTo(e.module);if(e.node)node.value=e.node}
watch(()=>[t.value.allowed,t.value.risk,t.value.proxy],()=>{if(ph.value==='plan'&&!canUse(t.value))t.value.white=false})
</script>
<template>
<header class="bar"><div class="shell row">
 <button class="brand" @click="moduleTo(nextPage)"><img :src="asset('./mark.svg')" alt="">RenderLab <em>FULL</em></button>
 <nav><button v-for="(item,i) in tabs" :key="item" :aria-pressed="tab===item" @click="changeTab(item)">
  <component :is="[Activity,ClipboardCheck,Send][i]"/>{{item}}<span v-if="i===1&&pending.length" class="bubble">{{pending.length}}</span>
 </button></nav>
 <div class="tools"><span class="sim"><i/>模拟环境</span><button aria-label="使用指南" @click="openModal('help')"><CircleHelp/></button><span class="avatar">R</span></div>
</div></header>
<main class="shell">
 <template v-if="tab==='调试视图'">
 <div class="heading row">
  <div><h1>曜石蓝 SUV 汽车广告 <span class="tag">{{titles[ph]}}</span></h1><small>{{t.id}}　·　12 秒　·　24 fps　·　1920 × 1080</small></div>
  <div class="cases row"><button v-for="(c,i) in cases" :aria-pressed="idx===i" @click="select(i)" :key="c.id"><component :is="[WandSparkles,Box,Layers,Film,RefreshCcw][i]"/>{{c.label}}</button></div>
  <button class="btn reset" title="重置当前场景" aria-label="重置当前场景" @click="openModal('reset')"><RefreshCcw/></button>
 </div>
 <div class="pipeline card">
  <button v-for="(step,i) in flow" :class="step.state" @click="jumpStage(step.index)">
   <span><Check v-if="step.state==='past'"/><template v-else>{{i+1}}</template></span>{{step.name}}
   <ChevronRight v-if="i!==flow.length-1"/>
  </button>
 </div>
 <div class="work">
  <aside class="rail card">
    <div class="subhead"><h2><Boxes/>模块导航</h2><small>08</small></div>
    <button v-for="(name,i) in names" class="navItem" :class="{qcShortcut:i===8}" :aria-pressed="m===i+1" @click="moduleTo(i+1)">
     <component :is="icons[i]"/><span>{{name}}<small v-if="i<8">{{t.logs.filter(e=>e.module===i+1).length}} 次调用</small><small v-else>跨模块检查</small></span>
     <i v-if="nextPage===i+1"/><b v-else-if="i<8">0{{i+1}}</b>
    </button>
    <button v-if="m!==4" class="btn allGraph" @click="moduleTo(4)"><Workflow/>查看任务图</button>
  </aside>
  <section class="card body" :key="t.id+'-'+m">
    <div class="subhead"><h2><component :is="icons[m-1]"/>{{names[m-1]}} <span class="tag subtle">{{m===9?qcVersion:m===4?count(t)+' 个节点':m===7&&t.white?'S06 可选预演':'0'+m}}</span></h2>
      <button class="link" @click="openModal('json')"><Braces/>调试数据</button>
    </div>
    <template v-if="m===1">
      <h3>场记 Agent 提交的整片 Prompt</h3>
      <div class="paper"><p>12 秒写实汽车广告，主角为同一辆曜石蓝 SUV。</p><p v-for="s in shots"><strong>{{s.id}} · {{s.frames/24}} 秒　</strong>{{s.prompt}}</p></div>
      <h3>制作授权</h3>
      <div class="kv" v-for="item in [['试片制作',ph==='plan'?'待确认':'已授权'],['白模预演',t.white?'预演专用 · 仅限内部':'未启用'],['正式制作',t.version?'已授权':firstApproved?'等待独立授权':'等待试片通过'],['成片发布',t.sends?'已确认':'未发布']]"><span>{{item[0]}}</span><strong>{{item[1]}}</strong></div>
      <div class="note">试片的通过记录只绑定相应方案，不能充当正式制作许可。审核人与付费授权人分别操作。</div>
    </template>
    <template v-else-if="m===2">
      <Clip :file="shot===1?frameFile:selected.file" :label="selected.id+' · 分镜示意'"/>
      <div class="segments"><button v-for="(s,i) in shots" :style="{flex:s.frames}" :aria-pressed="shot===i" @click="shot=i">{{s.id}} {{s.name}}<small>[{{s.start}}, {{s.start+s.frames}})</small></button></div>
      <h3>{{selected.id}} · {{selected.name}}　{{selected.frames}} 帧</h3><p>{{selected.prompt}}</p>
      <div class="note">SC-AD12@2 · 车身颜色与同款轮毂跨镜继承，A1 到 A2 保持运动方向。A3 允许进入摄影棚。</div>
      <h3>领域检查 · CAR@3</h3>
      <p>确定性规则核对总时长、帧区间和素材用途。语义诊断模拟识别“驶出洞口”与“前标清晰”的曝光风险，映射到 A2 首秒检查项。</p>
    </template>
    <template v-else-if="m===3">
      <div class="between"><h3>A2 · 候选制作方案</h3><small>模拟估算 · 点数 / 整片分钟</small></div>
      <button v-for="r in routeIds" class="route" :aria-pressed="t.route===r" :disabled="ph!=='plan'" @click="chooseRoute(r)">
        <component :is="r==='L'?Boxes:r==='R2'?Film:ListVideo"/>
        <div><strong>{{r}}　{{routes[r].name}}</strong><p>{{routes[r].inputs}}</p><small>{{routes[r].rule}}</small></div>
        <div><b>{{routes[r].cost}} 点</b><small>{{routes[r].time}} 分</small></div>
      </button>
      <section v-if="isLayer" class="paper">
        <h3>S06 · 白模预演条件</h3>
        <label><input type="checkbox" v-model="t.proxy" :disabled="ph!=='plan'">已有适配的车辆白模、道路几何与坐标</label>
        <label><input type="checkbox" v-model="t.risk" :disabled="ph!=='plan'">存在洞口遮挡或净空风险</label>
        <label><input type="checkbox" v-model="t.allowed" :disabled="ph!=='plan'">允许内部预演且预算充足</label>
        <label><input type="checkbox" v-model="t.white" :disabled="ph!=='plan'||!canUse(t)">本次启用白模预演 · 增加 P、G 两个节点</label>
        <p>{{t.white?'先模拟原轨迹并核验遮挡，再交给 K。':'沿用登记轨迹，由 K 核对生产空间。缺少白模无需补件。'}}</p>
      </section>
      <div v-else class="note">参考整镜不依赖白模。R1 适合成本优先，R2 更适合紧张工期。核准 A1、A3 均复用。</div>
      <p v-if="ph!=='plan'" class="muted">本版已锁定。打开“参考整镜”场景可在授权前配置方案。</p>
      <h3>交给编排</h3><p>PLAN@{{t.plan}} · {{count(t)}} 节点 · {{route.model}} · {{isLayer?'S07 空景 + S08 精模 + S10 分层合成':'S01 要求绑定 + S02 参考控制 + S13 复核'}}</p>
    </template>
    <template v-else-if="m===4">
      <div class="between"><strong>{{route.name}} · PLAN@{{t.plan}}</strong><small>点击节点查看上下游依赖</small></div>
      <PlanGraph :route="isLayer?'layer':'ref'" :white="t.white" :done="t.done" :active="ph==='done'?[]:[nodeFor(t)]" :selected="node" :fault="fault" @select="node=$event"/>
    </template>
    <template v-else-if="m===5">
      <div class="paper"><h3>{{route.model}}</h3><p>{{route.inputs}}　·　A2 连续 96 帧</p>
        <p>{{t.adjusted?repairText:shots[1].prompt}}</p></div>
      <div v-if="ph==='timeout'" class="warn notice"><TriangleAlert/>{{request(t)}} 的受理结果未知，查单之前不允许再次提交。</div>
      <h3>调用与结果 <small>模型生成 {{t.calls}} 次</small></h3>
      <button v-for="e in [...moduleEvents].reverse()" class="record" @click="openModal('history',e)"><b>{{e.id}}</b><span>{{e.title}}<small>{{e.output}}</small></span><em>{{e.status}}</em><ChevronRight/></button>
    </template>
    <template v-else-if="m===6">
      <h3>整片素材及用途</h3>
      <div class="asset" v-for="(s,i) in shots"><img :src="asset('./media/'+(i===1?frameFile:s.file)+'.jpg')" alt="片段示意">
        <div><strong>{{s.id}} · {{s.name}}</strong><p>{{i===1?'生产输入 · '+route.inputs:'已核准实拍片段 · 正式复用'}}</p><small>{{s.frames}} 帧 · {{i===1?(t.version?'正式候选 A2@'+t.version:'尚无正式候选'):s.id+'@1'}}</small></div>
      </div>
      <div class="kv"><span>BRAND@2 · 前标核对资料</span><strong>仅内部审核</strong></div>
      <div v-if="t.white" class="kv"><span>PROXY@1 · 白模及道路几何</span><strong>限预演，不外发</strong></div>
      <div v-if="isLayer" class="kv"><span>CAR-3D@4 · 车辆精模</span><strong>正式制作</strong></div>
      <h3>证据与衍生关系</h3><p v-for="a in t.approvals">{{a.asset}} · {{a.frames}}　{{a.result}}　{{a.note}}</p>
      <p v-if="!t.approvals.length">尚无审核结论。</p>
      <p v-if="t.version>1" class="note">A2@1 → A2@{{t.version}} · 旧版记录保留，新版本单独复核。</p>
    </template>
    <template v-else-if="m===7&&t.white&&(!t.version||ph==='white')">
      <div class="between"><h3>A2 · 隧道出口几何验证</h3><small>P 预演 → G 核验 → K 生产准备</small></div>
      <template v-if="ph!=='plan'">
       <div class="switch">
         <button :aria-pressed="t.track==='base'" @click="t.track='base'" :disabled="t.fixedTrack">原始轨迹</button>
         <button :aria-pressed="t.track==='safe'" @click="t.track='safe'">外移轨迹</button>
       </div>
       <WhitePreview :route="t.track"/>
       <div class="notice" :class="t.track==='base'?'warn':'ok'"><component :is="t.track==='base'?TriangleAlert:CheckCircle2"/>{{t.track==='base'?'G 未通过 · 第 18 帧附近视线被遮挡，请切换外移轨迹。':t.fixedTrack?'TRACK@2 已核验，允许 K 读取。':'预演未见几何遮挡，待确认采用新轨迹。'}}</div>
      </template>
      <p v-else>先在镜头渲染策略确认预演及试片许可。</p>
      <p class="muted">白模用于检查轨迹、空间和遮挡。车标清晰度、反射和材质由正式片重新检查。</p>
    </template>
    <template v-else-if="m===7||m===8">
      <Clip v-if="t.film||t.version" :file="t.film?filmFile:frameFile" :label="t.film?'FILM@'+t.film:'A2@'+t.version" :crop="t.crop" :mark="t.crop"/>
      <div v-else class="paper">尚未生成正式候选。{{t.white?'已选择预演。':'本方案不依赖白模，可直接按计划制作。'}}</div>
      <div class="segments"><button v-for="(s,i) in shots" :style="{flex:s.frames}" @click="moduleTo(2);shot=i">{{s.id}} · {{s.frames}} 帧<small>{{i===1&&!t.version?'未生成':s.id+'@'+(i===1?t.version:1)}}</small></button></div>
      <h3>{{m===7?'整片合成与导出':'发布状态'}}</h3>
      <p>{{t.film?'A1@1 + A2@'+t.version+' + A3@1 → FILM@'+t.film:'三镜全部通过后才允许生成交付清单。'}}　{{t.crop?'裁切异常，禁止发布。':t.film?'输出 288 帧，技术检查通过。':''}}</p>
      <div class="kv"><span>正式片复核凭据</span><strong>{{audit('f')?.result==='通过'?'F.pass · '+audit('f')?.asset:'未取得'}}</strong></div>
      <div class="kv"><span>交付编号</span><strong>{{t.sends?delivery(t):'未通知'}}</strong></div>
      <details v-if="t.fixedTrack" class="fold"><summary>回看白模预演 · TRACK@2 / G.pass</summary><WhitePreview route="safe"/></details>
      <button v-if="t.film" class="link" @click="changeTab('交付中心')">查看交付中心 <ArrowRight/></button>
    </template>
    <template v-else-if="m===9">
      <template v-if="t.trial||t.version">
        <div class="between miniTitle">
          <strong>{{exportView?'整片导出核验':ph==='q'?'试片证据':'A2 · 驶出隧道'}}</strong>
          <div class="switch" v-if="exportView">
            <button :aria-pressed="!sourcePreview" @click="sourcePreview=false">导出画面</button>
            <button :aria-pressed="sourcePreview" @click="sourcePreview=true">A2 源片</button>
          </div>
          <div v-else-if="t.version>1" class="switch"><button :aria-pressed="!compare" @click="compare=false">最新版</button><button :aria-pressed="compare" @click="compare=true">对比旧版</button></div>
          <small v-else>首秒 [0, 24)　·　全片 3.00–4.00s</small>
        </div>
        <div :class="{pair:compare&&t.version>1}">
          <Clip v-if="compare&&t.version>1" :file="t.kind==='repair'&&t.version===2?'a2':'a2b'" :label="'A2@'+(t.version-1)+' · 上一版'" mark/>
          <Clip :file="exportView&&!sourcePreview?filmFile:frameFile" :label="sourcePreview?'A2@'+t.version:qcVersion" :crop="t.crop&&!sourcePreview" mark/>
        </div>
        <div v-if="ph==='fix'||ph==='crop'" class="repair">
          <div class="between"><h3><WandSparkles/>修复建议</h3>
           <select aria-label="问题归因" v-if="ph==='fix'" v-model="t.cause"><option value="light">反光或前标清晰度</option><option value="continuity">跨镜方向不一致</option><option value="product">缺少产品核准依据</option></select>
          </div>
          <p>{{t.crop?'还原输出画幅，重新生成导出文件，再核对第 90 帧及全片首秒窗口。':repairText}}</p>
          <template v-if="!onHold"><div class="kv"><span>重跑范围</span><strong>{{t.crop?'仅 O · 重新导出':t.returned==='q'?'仅 A2 试片与 Q':isLayer?'CAR → C → F':'N → EN → F'}}</strong></div>
          <div class="kv"><span>保留结果</span><strong>{{t.crop?'所有源片与审核决定':isLayer&&t.returned==='f'?'A1、A3 和正式空景':'A1、A3 与原切点'}}</strong></div>
          <div class="kv"><span>新增模型生成</span><strong>{{t.crop||isLayer&&t.returned==='f'?0:isLayer?3:1}} 次</strong></div></template>
          <div v-else class="kv"><span>补证对象</span><strong>场记 Agent / 产品审核人</strong></div>
        </div>
        <div class="between sectionTitle"><h3><ScanLine/>质检报告</h3><small>{{qcVersion}} · 模拟取证</small></div>
        <div class="notice" :class="t.crop||hazard||ph==='fix'?'warn':'ok'">
          <component :is="t.crop||hazard||ph==='fix'?TriangleAlert:CheckCircle2"/>
          {{t.crop?'成片第 90 帧存在裁切。切换 A2 源片核对，同一帧在源片中正常。':ph==='fix'?t.note:hazard?'第 18 帧疑似反光遮挡前标，对应成片第 90 帧（3.75s）。需产品审核人核对完整首秒。':'帧率、时长与分辨率符合计划。产品细节以对应版本的人工复核为准。'}}
        </div>
        <div class="qcGrid"><div v-for="x in statuses"><span>{{x.name}}</span><strong :class="x.status==='未见异常'?'green':'amber'">{{x.status}}</strong></div></div>
        <p class="muted">单帧仅用于定位。这里展示项目验收证据，独立 Benchmark 另行跟踪。</p>
      </template>
      <div class="paper" v-else>尚未制作试片。完成方案确认与试片授权后，可查看按版本绑定的质检证据。</div>
    </template>
    <details v-if="moduleEvents.length" class="fold"><summary>本模块执行历史 · {{moduleEvents.length}} 次</summary>
     <button v-for="e in moduleEvents" class="record" @click="openModal('history',e)"><b>{{e.id}}</b><span>{{e.title}}</span><em>{{e.status}}</em><ChevronRight/></button>
    </details>
  </section>
  <aside class="context">
    <section class="card pad">
      <div class="between"><h2><Activity/>当前任务</h2><span class="tag" :class="{amberTag:fault||hazard}">{{titles[ph]}}</span></div>
      <h3>{{nodeFor(t)}} · {{names[nextPage-1]}}</h3>
      <p>{{context[ph]}}</p>
      <button class="btn primary wide" :disabled="m===nextPage&&onHold" @click="act">{{m===nextPage?(onHold?'待上游补证':actionLabel(t)):'返回当前步骤'}}<ArrowRight/></button>
      <button class="link middle" v-if="m!==4" @click="moduleTo(4)">查看 {{count(t)}} 个任务节点<ChevronRight/></button>
    </section>
    <section class="card pad">
      <div class="between"><h2><Layers/>制作方案</h2><small>PLAN@{{t.plan}}</small></div>
      <div class="kv"><span>A2 路线</span><strong>{{route.name}}</strong></div>
      <div class="kv"><span>S06 白模</span><strong>{{t.white?t.fixedTrack?'核验通过':'已启用':'未启用'}}</strong></div>
      <div class="kv"><span>首轮估算</span><strong>{{route.cost}} 点 · {{route.time}} 分</strong></div>
      <div class="kv"><span>模型生成</span><strong>{{t.calls}} 次</strong></div>
      <div class="kv"><span>整片导出</span><strong>{{t.film}} 次</strong></div>
      <div class="kv"><span>交付通知</span><strong>{{t.sends}} 次</strong></div>
      <div class="thumbs"><button v-for="(s,i) in shots" @click="moduleTo(2);shot=i" :title="s.name"><img :src="asset('./media/'+(i===1?frameFile:s.file)+'.jpg')" alt=""><span>{{s.id}}</span></button></div>
    </section>
    <button class="btn wide" @click="save(report,'trace')"><Download/>导出调试记录</button>
  </aside>
 </div>
 <section class="card log">
  <div class="subhead"><h2><History/>执行时间线 <small>{{events.length}} 次调用</small></h2><select v-model="logFilter"><option :value="0">全部模块</option><option v-for="(s,i) in modules" :value="i+1">{{s}}</option></select></div>
  <div class="scroll">
    <button v-for="e in events" class="record" @click="openModal('history',e)"><b>{{e.id}}</b><strong>0{{e.module}} {{modules[e.module-1]}}</strong><span>{{e.title}}<small>{{e.input}} → {{e.output}}</small></span><em>{{e.status}}</em><ChevronRight/></button>
    <p v-if="!events.length">该模块暂无调用。</p>
  </div>
 </section>
 </template>
<template v-else-if="tab==='审核工作台'">
 <div class="heading row"><div><h1>人工审核工作台</h1><small>审核人 · 产品验收　/　按任务、候选版本与区间签署意见</small></div>
  <button class="btn" @click="moduleTo(nextPage)"><ArrowLeft/>返回调试</button>
 </div>
 <div class="reviewLayout">
  <aside class="card pad">
    <div class="switch"><button :aria-pressed="!archived" @click="archived=false;if(!reviewing&&pending.length)reviewTask(projects.indexOf(pending[0]))">待审核 {{pending.length}}</button><button :aria-pressed="archived" @click="archived=true">已处理 {{reviews.length}}</button></div>
    <div v-if="!archived">
      <template v-for="(p,i) in projects"><button v-if="isReview(p)" class="queue" :aria-pressed="i===idx" @click="reviewTask(i)">
        <small>{{p.id}} · {{p.label}}</small><strong>{{p.phase==='q'?'Q 试片审核':'F 正式片审核'}}</strong><span>{{currentAsset(p)}} · 驶出隧道</span>
      </button></template>
      <p class="muted" v-if="!pending.length">没有待办。可从调试视图制作一版试片。</p>
    </div>
    <div class="note">审核只签署结论。由④编排接收结果、冻结旧版或继续制作，付费操作另行授权。</div>
  </aside>
  <section v-if="archived" class="card body span2"><div class="subhead"><h2><BadgeCheck/>审核记录</h2><small>保留历史版本</small></div>
   <details v-for="a in [...reviews].reverse()" class="fold"><summary>{{a.task}}　{{a.asset}}　{{a.result}}　·　{{a.frames}}</summary>
    <div class="kv" v-for="(x,i) in reviewItems"><span>{{x}}</span><strong>{{a.checks[i]}}</strong></div><p>{{a.role}}　{{a.note||'已核对全部要求'}}</p>
   </details>
  </section>
  <template v-else-if="reviewing">
    <section class="card body">
     <div class="subhead"><h2><Eye/>{{ph==='q'?'复核试片':'复核正式片段'}} <span class="tag">{{candidate}}</span></h2><small>{{t.id}}</small></div>
     <div v-if="t.version>1" class="switch"><button :aria-pressed="!compare" @click="compare=false">新候选</button><button :aria-pressed="compare" @click="compare=true">查看上一版</button></div>
     <Clip :file="compare&&t.kind==='repair'&&t.version===2?'a2':frameFile" :label="compare?'历史画面 · A2@'+(t.version-1):candidate" mark/>
     <p v-if="compare" class="notice warn">当前查看历史画面。回到新候选后才可签署本次结论。</p>
     <div v-else class="notice" :class="hazard?'warn':'ok'"><ScanLine/>{{hazard?'第 18 帧前标疑似被反射遮挡。请查看连续首秒，单帧不能判定整段通过。':'技术检查通过，仍需人工核对产品外观、首秒及跨镜连续性。'}}</div>
     <h3>验收范围</h3><p>{{ph==='q'&&isLayer?'分层试片取证窗口 [0,24)、[36,60)、[72,96)。样片连续播放仅供演示。':'A2 [0,96) · 重点核对 [0,24) · 映射整片 [72,96)。'}}</p>
     <div class="paper">{{shots[1].prompt}}<p v-if="t.adjusted">修订要求　{{repairText}}</p></div>
     <p class="muted">BRAND@2 及审核身份为模拟记录。本原型不包含真实品牌核准资料。</p>
    </section>
    <section class="card pad">
      <div class="between"><h2><ClipboardCheck/>审核意见</h2><small>{{candidate}}</small></div>
      <div class="checkItem" v-for="(x,i) in reviewItems"><b>{{i+1}}. {{x}}</b>
        <div class="switch"><button v-for="r in ['通过','不通过','待确认']" :aria-pressed="checks[i]===r" :disabled="compare" @click="checks[i]=r">{{r}}</button></div>
      </div>
      <label class="field">意见与定位<textarea v-model="note" rows="3" :disabled="compare" placeholder="填写问题与建议，退回时必填"></textarea></label>
      <small>{{canApprove?'全部确认，可签署当前版本。':'全部通过后才可签署。证据不足可以保留待办。'}}</small>
      <div class="actions"><button class="btn" :disabled="!note.trim()||compare" @click="verdict('退回')">退回修复</button><button class="btn primary" :disabled="!canApprove||compare" @click="verdict('通过')">确认通过</button></div>
    </section>
  </template>
  <section v-else class="card pad span2"><h2>当前没有待审核任务</h2><button class="btn" @click="moduleTo(nextPage)">返回制作</button></section>
 </div>
 </template>
 <template v-else>
  <div class="heading row"><div><h1>交付中心</h1><small>按成片版本核对视频、清单与业务回执</small></div><button class="btn" @click="moduleTo(nextPage)"><ArrowLeft/>返回调试</button></div>
  <div class="reviewLayout delivery">
   <aside class="card pad"><h2><Film/>项目列表</h2>
    <button class="queue" v-for="(p,i) in projects" :aria-pressed="idx===i" @click="idx=i"><small>{{p.id}}</small><strong>{{p.label}}</strong><span>{{titles[p.phase]}}</span></button>
   </aside>
   <section class="card body"><div class="subhead"><h2><Film/>曜石蓝 SUV 汽车广告</h2><span class="tag">{{t.film?'FILM@'+t.film:'未导出'}}</span></div>
    <template v-if="t.film">
      <Clip :file="filmFile" :label="'FILM@'+t.film" :crop="t.crop" :mark="t.crop"/>
      <div class="notice" :class="t.crop?'warn':'ok'">{{t.crop?'输出画幅异常，暂停交付。':'288 帧 · 24 fps · 1920 × 1080 · 无声 MP4 · 成片检查通过'}}</div>
      <div class="kv" v-for="s in receipt.shots"><strong>{{s.source}}</strong><span>源 [{{s.source_range.join(', ')}}) → 成片 [{{s.range.join(', ')}})</span></div>
      <div v-if="!t.crop" class="actions"><a class="btn" :href="asset('./media/'+filmFile+'.mp4')" :download="t.id+'-FILM@'+t.film+'.mp4'"><Download/>成片 MP4</a><button class="btn" @click="save(receipt,'manifest')"><Download/>交付清单</button></div>
    </template><p v-else class="paper">正式候选与全片导出尚未通过，暂无可交付成片。</p>
   </section>
   <section class="card pad"><h2><Send/>{{titles[ph]}}</h2>
    <div class="kv"><span>接收方</span><b>场记 Agent</b></div>
    <div class="kv"><span>交付编号</span><b>{{t.sends?delivery(t):'未发布'}}</b></div>
    <div class="kv"><span>通知</span><b>{{t.sends}} 次</b></div>
    <div class="kv"><span>render.ack</span><b>{{ph==='done'?'已匹配':'未确认'}}</b></div>
    <p>{{context[ph]}}</p>
    <button v-if="t.film&&!t.crop" class="btn primary wide" @click="act">{{actionLabel(t)}}</button>
    <button v-else class="btn primary wide" @click="moduleTo(nextPage)">返回制作流程</button>
   </section>
  </div>
 </template>
 <footer>RenderLab Full · 交互样例　/　预制画面、几何预演与质检数据仅供设计评审，刷新后恢复演示进度。</footer>
</main>
<dialog ref="raw" @click.self="raw?.close()">
 <div class="pad">
 <div class="between"><h2>{{modal==='help'?'走查指南':modal==='history'?'调用详情':modal==='reset'?'重置当前场景':'完整调试数据'}}</h2><button aria-label="关闭" @click="raw?.close()"><X/></button></div>
 <template v-if="modal==='reset'"><p>仅恢复“{{t.label}}”的初始演示进度。该场景本次操作记录会被清除。</p><div class="actions"><button class="btn" @click="raw?.close()">取消</button><button class="btn primary" @click="restart">确认重置</button></div></template>
 <template v-else-if="modal==='help'">
   <h3>沿着当前任务推进</h3><p>顶部五个场景分别保存本次会话的进度。左侧切换观察模块，右侧执行下一步，底部时间线可查看调用依据。</p>
   <h3>白模分层</h3><p>从第 18 帧观察洞口立柱遮挡。切换外移轨迹并核验，制作试片。打开“参考整镜”还能自行配置有无白模的方案。</p>
   <h3>审核与修复</h3><p>局部修复中，退回 A2 并授权重做，复核新版后再合成。导出异常只需要重新导出。审核结论绑定当前版本，正式制作需另行授权。</p>
   <h3>异常恢复</h3><p>先按原编号查单，交付无回执时仅重发原通知。所有动作均为本地模拟。</p>
 </template>
 <template v-else-if="modal==='history'&&focus"><h3>{{focus.id}} · {{focus.title}}</h3>
   <div class="kv"><span>模块</span><b>{{modules[focus.module-1]}} · {{focus.node||'准备'}}</b></div>
   <div class="kv"><span>输入</span><b>{{focus.input}}</b></div><div class="kv"><span>输出</span><b>{{focus.output}}</b></div>
   <p>{{focus.reason}}</p><button class="btn" @click="followLog(focus)">查看对应模块</button>
 </template>
 <template v-else><pre>{{JSON.stringify(report,null,2)}}</pre><button class="btn" @click="save(report,'trace')">导出 JSON</button></template>
 </div>
</dialog>
<div class="toast" v-if="message" role="status">{{message}}</div>
</template>
