export type Route='R1'|'R2'|'L'
export type Phase='plan'|'white'|'trial'|'q'|'sign'|'timeout'|'f'|'fix'|'out'|'crop'|'ready'|'sent'|'lost'|'done'
type Kind='repair'|'white'|'plan'|'crop'|'recovery'
export type Result='通过'|'退回'
export const modules=['任务与授权','渲染规划','镜头渲染策略','渲染任务编排','模型网关','媒体资产管理','白模与视频合成','渲染交付管理']
export const titles:Record<Phase,string>={
  plan:'待确认方案',white:'几何预演',trial:'待制作试片',q:'试片待审',sign:'待正式授权',timeout:'受理未知',f:'正式片待审',fix:'待局部修复',
  out:'待合成',crop:'导出检查失败',ready:'待确认发布',sent:'等待回执',lost:'回执超时',done:'已交付'
}
export const routes={
  R1:{name:'三视图与运镜',model:'MULTI@1',inputs:'前视、侧身、后视图 + 运动控制',rule:'保留运镜，检查侧身比例及轮毂漂移。',cost:44,time:240},
  R2:{name:'首尾帧与侧身',model:'ENDS@2',inputs:'首帧、尾帧 + 侧身参考',rule:'固定端点，复核中段是否提前转向。',cost:54,time:150},
  L:{name:'精模分层合成',model:'PLATE@2 + 3D',inputs:'车辆精模、道路深度、相机轨迹',rule:'分别制作空景和车辆层，可选 S06 白模预演。',cost:76,time:270}
}
export const shots=[
  {id:'A1',name:'驶入隧道',file:'a1',frames:72,start:0,prompt:'暮色山路，曜石蓝 SUV 沿公路驶入隧道，后侧方广角跟拍。保持尾灯位置、车漆与行驶方向。'},
  {id:'A2',name:'驶出隧道',file:'a2',frames:96,start:72,prompt:'同款曜石蓝 SUV 从隧道驶出，低机位连续跟拍。前 1 秒前标完整入画、无遮挡、清晰可辨，随后平滑转向侧身与右后方。'},
  {id:'A3',name:'棚拍定格',file:'a3',frames:120,start:168,prompt:'同款车辆停在浅灰色摄影棚，柔光勾勒轮廓，后侧方缓慢推近后定格。'}
]
export const amended='首秒正前方低机位跟拍，限制前格栅反光，控制出口曝光。车标居中完整，前 24 帧保持清晰，随后平滑移向侧面。'
export const cases:{id:Kind;label:string}[]=[
  {id:'repair',label:'局部修复'},{id:'white',label:'白模分层'},{id:'plan',label:'参考整镜'},{id:'crop',label:'导出异常'},{id:'recovery',label:'异常恢复'}
]
export const reviewItems=['前标完整入画','无遮挡或穿插','清晰且符合产品资料','跨镜车型与运动一致']
export interface Verdict {task:string;stage:'q'|'f';asset:string;frames:string;result:Result;note:string;checks:string[];role:string}
export interface Entry {id:string;module:number;node:string;title:string;input:string;output:string;reason:string;status:string;version:string}
export interface Task {
  id:string;kind:Kind;label:string;phase:Phase;route:Route;proxy:boolean;risk:boolean;allowed:boolean;white:boolean;track:'base'|'safe';fixedTrack:boolean;
  trial:number;version:number;film:number;calls:number;sends:number;plan:number;approvals:Verdict[];logs:Entry[];done:string[];returned:'q'|'f';bad:boolean;crop:boolean;note:string;adjusted:boolean;cause:'light'|'continuity'|'product'
}
export const count=(t:Task)=>t.route==='L'?(t.white?23:21):13
export const canUse=(t:Task)=>t.route==='L'&&t.proxy&&t.risk&&t.allowed
export const changeFor=(t:Task)=>t.cause==='product'?'等待场记或产品方提供核准依据。暂停自动重做，原选段与证据保留。':
  t.cause==='continuity'?(t.route==='L'?'以原片段末帧核对车辆方向，修正车辆运动层后重新合成。':'延续 A1 车辆行驶方向和车身比例，驶出隧道后保持机位连续，禁止中途跳切。'):
  t.route==='L'?'降低车辆层前格栅反射，保留已审机位与空景，重新合成连续 96 帧。':amended
export const currentAsset=(t:Task)=>t.phase==='q'?'TEST@'+t.trial:'A2@'+t.version
export const delivery=(t:Task)=>'DEL-'+t.id+'-'+t.film
export const request=(t:Task)=>'REQ-'+t.id+'-A2-'+t.version
export const nodeFor=(t:Task)=>({plan:'V',white:'G',trial:t.route==='L'?'K':'I',q:'Q',sign:t.route==='L'?'CAR':'N',timeout:'N',f:'F',fix:t.returned==='q'?'Q':'F',out:'M',crop:'O',ready:'D',sent:'D',lost:'D',done:'D'})[t.phase]
export const destination=(t:Task)=>({plan:3,white:7,trial:4,q:9,sign:1,timeout:5,f:9,fix:9,out:7,crop:9,ready:8,sent:8,lost:8,done:8})[t.phase]
export const actionLabel=(t:Task)=>({plan:'确认方案与试片授权',white:t.track==='base'?'切换外移轨迹':'核验并采用外移轨迹',trial:'制作试片并取证',q:'进入试片审核',sign:'授权并正式制作',timeout:'按原请求查单',f:'进入正式片审核',
  fix:t.returned==='q'?'授权重新试片':t.route==='L'?'授权重渲车辆层':'授权重做 A2',out:'合成并检查整片',crop:'修正裁切并重新导出',ready:'确认发布并发送通知',sent:'核对交付回执',lost:'重发原交付通知',done:'下载交付清单'})[t.phase]
function add(t:Task,m:number,node:string,title:string,input:string,output:string,reason:string,status='已完成'){
  t.logs.push({id:'C'+String(t.logs.length+1).padStart(2,'0'),module:m,node,title,input,output,reason,status,version:t.id+' / PLAN@'+t.plan})
  if(node&&status==='已完成'&&!t.done.includes(node))t.done.push(node)
}
function start(t:Task){
  add(t,1,'','登记场记需求','SC-AD12@2','12 秒 · 24 fps · 1920 × 1080','三镜目标与审批范围分开登记。')
  add(t,2,'','锁定场景要求','场记 Prompt','A2 [72,168) · 首秒 [72,96)','对齐全片 288 帧及跨镜连续性。')
  add(t,6,'','核对素材用途','产品包、核准片段','A1@1、A3@1 可复用','产品核对资料只供审核，禁止外发。')
  add(t,5,'','查询模型能力','A2 输入组合','MULTI@1 / ENDS@2 / PLATE@2','按联合输入和输出能力筛选。')
}
function plan(t:Task){
  if(t.phase!=='plan'||(t.white&&!canUse(t)))return
  const r=routes[t.route]
  add(t,3,'','选择镜头方案',r.inputs,r.name+(t.white?' + S06':''),r.rule)
  add(t,1,'','登记试片授权',t.route,'试片'+(t.white?'与预演':'')+'已授权','正式制作需单独确认。')
  add(t,4,'V','实例化任务图',t.route,'PLAN@'+t.plan+' · '+count(t)+' 节点','按选定模板、用途和权限建立依赖。')
  add(t,6,'L','核验 A1','A1@1','72 帧','沿用核准片段。')
  add(t,6,'R','核验 A3','A3@1','120 帧','沿用核准片段。')
  if(t.white){
    add(t,7,'P','白模预演','PROXY@1 · 道路几何 · 原轨迹','PRE@1 · 逐帧投影','检查洞口遮挡。')
    add(t,7,'G','首秒可见性核验','PRE@1','第 18 帧附近视线受阻','禁止把未通过轨迹传入 K。','异常')
    t.phase='white'
  }else t.phase='trial'
}
function trial(t:Task){
  if(t.phase!=='trial')return
  t.trial++
  const test='TEST@'+t.trial
  if(t.route==='L'){
    if(t.white&&!t.fixedTrack)return
    add(t,7,'K','对齐生产控制',t.white?'TRACK@2 + G.pass':'登记轨迹与道路几何','相机、光照、道路深度','重新核对生产坐标与净空。')
    for(const [i,r] of ['[0,24)','[36,60)','[72,96)'].entries()){
      const n=i+1
      t.calls++
      add(t,5,'TB'+n,'试片空景 '+n,'K.camera + depth','PLATE-W'+n,'只外发获准控制数据。')
      add(t,7,'TC'+n,'试片车辆层 '+n,'精模与运动轨迹','CAR-W'+n,'核对车辆与前标投影。')
      add(t,7,'T'+n,'合成试片 '+n,'PLATE-W'+n+' + CAR-W'+n,test+' '+r,'三个窗口分别取证。')
    }
  }else{
    add(t,6,'I','绑定获准素材',routes[t.route].inputs,'INPUT@'+t.trial,'审核资料与生成输入隔离。')
    t.calls++
    add(t,5,'T','生成连续试片',routes[t.route].model,test,'按本次试片授权生成 96 帧。')
    add(t,7,'ET','提取试片证据',test,'ET@'+t.trial,'首秒逐帧核对，中段与尾段另取证。')
  }
  t.phase='q'
}
function finalize(t:Task,repair=false){
  const v='A2@'+t.version
  if(t.route==='L'){
    if(!repair){t.calls++;add(t,5,'BG','生成正式空景','K + Q.pass','BG@1','沿用已审光照与机位。')}
    add(t,7,'CAR','渲染车辆层','精模 + Q.pass','CAR@'+t.version,'锁定车型和相机轨迹。')
    add(t,7,'C','合成正式片段','BG@1 + CAR@'+t.version,v,'独立检查反射与遮挡。')
  }else{
    add(t,5,'N','取回正式片段',request(t),v,'模型结果与原请求编号匹配。')
    add(t,7,'EN','重新提取正式片证据',v,'EN@'+t.version,'逐帧复查首秒，不能复用试片审核。')
  }
  add(t,6,'','归档候选与报告',v,'96 帧 · 首秒 24 帧',t.bad?'第 18 帧疑似高光遮标，需人工核实。':'技术检查通过，产品要求交人工复核。')
  t.phase='f'
}
function formal(t:Task,repair=false){
  if(!t.approvals.some(a=>a.asset==='TEST@'+t.trial&&a.result==='通过'))return
  t.version++
  if(t.route!=='L'){
    t.calls++
    add(t,5,'N','提交正式生成',routes[t.route].model+' · '+(repair||t.adjusted?changeFor(t):shots[1].prompt),request(t),'单次提交一次计数。','已提交')
    if(t.kind==='recovery'&&t.version===1){
      t.phase='timeout'
      add(t,5,'N','未收到受理响应',request(t),'状态未知','暂停重复提交，先查单。','异常')
      return
    }
  }
  finalize(t,repair)
}
export function decide(t:Task,asset:string,result:Result,note:string,checks:string[]){
  if(!['q','f'].includes(t.phase)||asset!==currentAsset(t)||checks.length!==4)return false
  if(result==='通过'&&!checks.every(c=>c==='通过'))return false
  if(result==='退回'&&!note.trim())return false
  const stage=t.phase==='q'?'q':'f', node=stage==='q'?'Q':'F'
  const frames=stage==='q'&&t.route==='L'?'[0,24) · [36,60) · [72,96)':'[0,96)'
  t.approvals.push({task:t.id,stage,asset,frames,result,note:note.trim(),checks:[...checks],role:'产品审核人'})
  add(t,1,'','登记人工决定',asset+' '+frames,result,note||'四项检查均已确认。')
  add(t,3,node,stage==='q'?'复核试片':'复核正式片',asset,result==='通过'?node+'.pass · '+asset:'退回 '+asset,note||'审核结果仅对当前版本有效。',result==='通过'?'已完成':'退回')
  if(result==='退回'){
    t.cause=checks[3]==='不通过'?'continuity':'light'
    t.returned=stage;t.note=note;t.phase='fix'
    add(t,4,'','冻结下游选用',asset,'等待修复授权','保留 A1、A3 与历史证据。','待处理')
  }else t.phase=stage==='q'?'sign':'out'
  return true
}
function output(t:Task){
  if(!t.approvals.some(a=>a.asset==='A2@'+t.version&&a.result==='通过'))return
  if(!t.film)add(t,4,'M','锁定选段清单','A1@1 + A2@'+t.version+' + A3@1','MANIFEST@1','检查两个切点和 288 帧覆盖。')
  t.film++
  add(t,7,'O','导出并核验整片','MANIFEST@1','FILM@'+t.film,t.crop?'导出裁切遮住前标，源片正常。':'核对帧数、首秒可见性和跨镜衔接。',t.crop?'异常':'已完成')
  t.phase=t.crop?'crop':'ready'
}
export function advance(t:Task){
  switch(t.phase){
    case 'plan':plan(t);break
    case 'white':
      if(t.track==='base'){t.track='safe';break}
      add(t,7,'P','重算外移轨迹','PROXY@1 · 外移轨迹','PRE@2 + TRACK@2','修正几何遮挡。')
      add(t,7,'G','复核几何可见性','PRE@2','G.pass · TRACK@2','只验证几何，不认可正式画面的材质和车标。')
      t.fixedTrack=true;t.phase='trial';break
    case 'trial':trial(t);break
    case 'sign':
      add(t,1,'','批准正式制作','Q.pass · TEST@'+t.trial,'正式授权 · '+t.route,'独立于试片确认。')
      formal(t);break
    case 'timeout':
      add(t,5,'','原编号查单',request(t),'命中原任务','继续跟踪，不重复生成。')
      finalize(t);break
    case 'fix':
      if(t.cause==='product')return
      t.adjusted=true;t.bad=false
      add(t,3,'','修订 A2 方案',t.note,changeFor(t),'只修改受影响的 A2，保留切点和已审镜头。')
      add(t,4,'','登记局部返工授权','A2 · '+t.note,'保留 A1@1 和 A3@1','不沿用被退回版本的通过记录。')
      if(t.returned==='q'){t.phase='trial';trial(t)}else formal(t,true)
      break
    case 'out':output(t);break
    case 'crop':
      add(t,7,'','修正导出裁切','FILM@1','重置 16:9 安全画幅','原片无误，不追加模型请求。')
      t.crop=false;output(t);break
    case 'ready':case 'lost':
      t.sends++
      add(t,8,'D',t.sends>1?'重发同一交付通知':'确认发布并通知','FILM@'+t.film,delivery(t),'等待场记 Agent 的业务回执。','等待回执')
      t.phase='sent';break
    case 'sent':
      if(t.kind==='recovery'&&t.sends===1){
        add(t,8,'D','回执超时',delivery(t),'等待原编号重发','核查未发现确认记录。','异常')
        t.phase='lost'
      }else{
        add(t,8,'D','匹配业务回执',delivery(t),'render.ack','接收方、任务、编号和导出版本匹配。')
        t.phase='done'
      }break
  }
}

export function create(kind:Kind):Task{
  const i=cases.findIndex(c=>c.id===kind)
  const white=kind==='white'
  const t:Task={id:'AD-12-0'+(i+1),kind,label:cases[i].label,phase:'plan',route:white?'L':'R1',proxy:white,risk:white,allowed:white,white,track:'base',fixedTrack:false,
    trial:0,version:0,film:0,calls:0,sends:0,plan:1,approvals:[],logs:[],done:[],returned:'f',bad:kind==='repair',crop:kind==='crop',note:'',adjusted:false,cause:'light'}
  start(t)
  if(kind==='plan')return t
  advance(t)
  if(white)return t
  advance(t)
  decide(t,currentAsset(t),'通过','试片窗口已人工核对。',reviewItems.map(()=>'通过'))
  advance(t)
  if(kind==='crop'){
    decide(t,currentAsset(t),'通过','正式源片可见性与衔接通过。',reviewItems.map(()=>'通过'))
    advance(t)
  }
  return t
}
