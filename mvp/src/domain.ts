export type Step = 1 | 2 | 3 | 4
export type Media = { ref: string; url: string; poster: string }
export interface Candidate {
  version: number
  prompt: string
  media: Media
  feedback: string
  basedOn?: number
  cause?: string
  verdict: 'pending' | 'rejected' | 'approved'
}
export interface Shot {
  id: string
  title: string
  seconds: number
  prompt: string
  check: string
  originalPlan?: string
  art: string
  versions: Candidate[]
  current: number
}
export interface Brief {
  name: string
  mode: 'full' | 'shots'
  full: string
  prompts: string[]
}
export interface Film {
  media: Media
  manifest: {
    project_id: string; task_id: string; revision: number; plan_ref: string
    full_prompt: string; output: { frames: number; size_px: number[]; fps: number }
    shots: { id: string; range: number[]; prompt: string; source: {asset: string; range: number[]} }[]
  }
  delivery?: string
}
export interface Project {
  id: string
  name: string
  input: Brief
  revision: number
  seq: number
  updated: number
  shots: Shot[]
  output: { fps: number; width: number; height: number }
  exports: Film[]
  readyFilm: boolean
  batch?: { generated: string[]; reused: string[] }
  events: { time: number; text: string; seq?:number; action?:Command['type']; data?:Record<string,unknown> }[]
}
export type Command =
  | {type:'rename'; name:string}
  | {type:'plan'; input: Brief}
  | {type:'generate'; prompts: string[]}
  | {type:'regenerate'; id:string; version:number; prompt:string; feedback:string}
  | {type:'approve' | 'reject'; id:string; version:number; feedback?:string}
  | {type:'compose'}
  | {type:'deliver'; ref:string}

export interface RenderGateway {
  readonly capabilities: { mock:boolean; profile:string; modes:Brief['mode'][]; features:string[] }
  list(): Promise<Project[]>
  sample(): Brief
  preview(project:Project): Media
  send(project:Project | undefined, command: Command): Promise<Project>
}
export const current = (s:Shot): Candidate | undefined => s.versions.find(v=>v.version===s.current)
export const isApproved = (s: Shot) => current(s)?.verdict === 'approved'
export const latest = (p:Project) => p.readyFilm ? p.exports.at(-1) : undefined
export const total = (p:Project) => p.shots.reduce((sum,s)=>sum+s.seconds,0)
export const attempts = (p:Project) => p.shots.reduce((sum,s)=>sum+s.versions.length,0)
export const status = (p: Project) => latest(p)?.delivery ? '已交付' : latest(p) ? '待交付' : !attempts(p) ? '待生成' : p.shots.every(isApproved) ? '待合成' : '审核中'
export const stage = (p: Project): Step => latest(p) ? 4 : attempts(p) ? 3 : 2
export const time = (seconds:number) => new Date(seconds*1000).toISOString().slice(14,19)
export const numeral = (n:number) => String(n).padStart(2,'0')
export const timestamp = (at:number) => new Date(at).toLocaleTimeString('zh-CN',{hour12:false})
