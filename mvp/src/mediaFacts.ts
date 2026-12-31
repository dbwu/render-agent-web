export interface MediaFacts {
  file: string
  codec: string
  width: number
  height: number
  frames: number
  fps: number
  bytes: number
  audioTracks: number
  seconds: number
  format: string
}

// public/media 下的样片经 ffprobe -count_frames 逐一核验，帧数取 nb_read_frames。
const common = { codec: 'h264', width: 1920, height: 1080, fps: 24, audioTracks: 0, format: 'mp4' }
const samples: MediaFacts[] = [
  { ...common, file: 'a1.mp4', frames: 72, seconds: 3, bytes: 1_263_907 },
  { ...common, file: 'a2.mp4', frames: 96, seconds: 4, bytes: 1_464_663 },
  { ...common, file: 'a2b.mp4', frames: 96, seconds: 4, bytes: 1_307_308 },
  { ...common, file: 'a3.mp4', frames: 120, seconds: 5, bytes: 1_566_247 },
  { ...common, file: 'film.mp4', frames: 288, seconds: 12, bytes: 4_293_391 },
  { ...common, file: 'film-b.mp4', frames: 288, seconds: 12, bytes: 4_136_036 },
]

export function mediaFacts(url: string): MediaFacts | undefined {
  const file = url.split(/[?#]/, 1)[0].split(/[\\/]/).pop()
  return samples.find(sample => sample.file === file)
}
