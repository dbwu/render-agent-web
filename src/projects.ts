export type Source = 'model' | 'clip' | 'geometry'
export type Shot = { id:string; name:string; seconds:number; source:Source; material:string }
export interface Project {
  id:string
  art:'loop'|'fold'|'event'|'space'|'car'
  name:string
  group:string
  fps:number
  size:[number,number]
  owner:string
  prompt:string
  strategy:string
  why:string
  shots:Shot[]
  checks:string[]
  reviewer:string
  issue:{
    name:string; evidence:string; focus:number[]; shot:number
    cause:'render'|'geometry'|'export'
    remedy:string; keep:string
  }
}

export const projects:Project[]=[
  {
    id:'MOT-061', art:'loop', name:'极光流体', group:'循环动效', fps:30, size:[1080,1920], owner:'用户直提',
    prompt:'6 秒竖屏抽象动效。蓝紫渐变缓慢流动，单镜头，无文字，末尾接回开头时运动连续。',
    strategy:'单镜生成 · 首尾复核', why:'没有具名主体或空间约束。循环要求作用于播放接缝，镜头本身不需要依赖尾帧。',
    shots:[{id:'M01',name:'流光循环',seconds:6,source:'model',material:'整片文字描述'}],
    reviewer:'动效设计师',checks:['首尾运动方向和速度连续','画面没有文字或多余图形','竖屏比例正确，时长 6 秒'],
    issue:{name:'首尾运动跳变',evidence:'片尾波峰与片头位置不连贯。连续播放末 0.5 秒与开头 0.5 秒，观察接缝处的位移。',
      focus:[179,0],shot:0,cause:'render',remedy:'固定波形周期为 6 秒，重新生成单镜并联播首尾。',keep:'原始文字、画幅与帧率'}
  },
  {
    id:'EDU-024',art:'fold',name:'一张纸的折法',group:'折纸教程',fps:24,size:[1920,1080],owner:'场记 Agent',
    prompt:'先俯拍纸张对折，沿中线压实。切换到侧面展示展开后的折痕，纸张及折痕方向保持一致。',
    strategy:'逐镜生成 · 跨镜比对',why:'两镜按同一张纸的状态描述分别生成。只要求折痕延续，允许机位改变，无需传入上一镜尾帧。',
    shots:[{id:'P1',name:'俯拍对折',seconds:4,source:'model',material:'折叠步骤 01'},{id:'P2',name:'侧看折痕',seconds:3,source:'model',material:'折叠步骤 02 + 折痕方向'}],
    reviewer:'内容编辑',checks:['纸张颜色与形状延续','第二镜保留上一镜的折痕'],
    issue:{name:'跨镜折痕丢失',evidence:'切换至侧面后，纸张中央的折痕消失。对照 P1 最后一帧和 P2 第一帧。',
      focus:[95,96],shot:1,cause:'render',remedy:'补充 P2 的折痕方向和深度，重做侧拍并复核切点。',keep:'P1 已生成片段和剪接顺序'}
  },
  {
    id:'CUT-083',art:'event',name:'夏夜现场',group:'活动剪辑',fps:25,size:[1920,1080],owner:'剪辑组',
    prompt:'将四段已授权现场素材按开场、舞台、观众、谢幕的顺序直切为 10 秒活动回顾。保留完整画幅，允许时间跳跃。',
    strategy:'素材直切 · 复查导出',why:'输入片段的用途、时长、顺序均已核准。无需生成新画面，允许跨时间剪接。',
    shots:[2,3,3,2].map((seconds,i)=>({id:'C0'+(i+1),name:['开场','舞台','观众','谢幕'][i],seconds,source:'clip',material:'LIVE-0'+(i+1)+'@1'})),
    reviewer:'剪辑师',checks:['四段顺序与选段时长正确','导出没有裁切舞台两侧','各段均有复用许可'],
    issue:{name:'导出画面裁切',evidence:'源片完整，导出时误用了放大填充。对照画面边缘和舞台范围。',
      focus:[35,74,160,218],shot:1,cause:'export',remedy:'恢复等比适配，仅重新导出并检查画幅。',keep:'四段素材、切点和原始授权'}
  },
  {
    id:'ARC-027',art:'space',name:'穿越中庭',group:'建筑漫游',fps:24,size:[1920,1080],owner:'空间设计组',
    prompt:'使用已获授权的简化几何做一段 5 秒穿门预演。相机从门洞中线平稳通过，两侧留有净空。只交付白模预演。',
    strategy:'白模预演 · 轨迹核验',why:'任务明确要求验证空间净空，已有简化几何、运动信息和预演授权。无需材质渲染与生成模型。',
    shots:[{id:'G1',name:'穿门预演',seconds:5,source:'geometry',material:'HALL@2 + PATH@1'}],
    reviewer:'空间设计师',checks:['轨迹对准门洞中线','穿门过程中两侧留有净空'],
    issue:{name:'相机偏离中线',evidence:'接近门洞时，相机偏向一侧。对照进入前、通过时与离开后的画面。',
      focus:[42,75,107],shot:0,cause:'geometry',remedy:'将轨迹横向偏移归零，重新预演并复查门洞净空。',keep:'几何版本、视角与目标时长'}
  },
  {
    id:'ADV-012',art:'car',name:'暮色穿行',group:'汽车广告',fps:24,size:[1920,1080],owner:'场记 Agent',
    prompt:'12 秒三镜汽车广告。入隧道、驶出隧道、棚拍收尾。出隧道时保持车身颜色，第一秒前标可辨。',
    strategy:'复用首尾 · 重做中镜',why:'两端片段已经核准，出隧道镜头使用产品参考图和运动参考制作。无需几何预演。',
    shots:[{id:'A1',name:'驶入隧道',seconds:3,source:'clip',material:'A1@1'},{id:'A2',name:'驶出隧道',seconds:4,source:'model',material:'产品参考 + 运动参考'},{id:'A3',name:'棚拍收尾',seconds:5,source:'clip',material:'A3@1'}],
    reviewer:'产品审核人',checks:['前标在首秒完整入画','前标清晰可辨','车身颜色一致','前后镜运动衔接自然'],
    issue:{name:'前标高光遮挡',evidence:'A2 局部第 18 帧出现前标可读性风险。检查全片第 90 帧及附近画面。',
      focus:[90,72,95],shot:1,cause:'render',remedy:'调整 A2 机位和前格栅反光控制，重做该镜并检查两侧切点。',keep:'A1、A3 及参考素材'}
  },
]

export function timeline(p:Project){
  let start=0
  return p.shots.map(s=>{
    const begin=start
    start+=s.seconds*p.fps
    return {...s,begin,end:start}
  })
}
