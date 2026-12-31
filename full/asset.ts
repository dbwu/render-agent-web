// Persistent records contain stable media paths. Object URLs live for one page only.
declare global {
  interface Window { renderLabMedia?: Record<string, string> }
}
export function asset(path?:string) {
  if(!path) return undefined
  return window.renderLabMedia?.[path] ?? path
}
