/// <reference types="vite/client" />

interface MediaInfo {
  id: string
  name: string
  path: string
  duration: number
  width: number
  height: number
  hasAudio: boolean
  hasVideo: boolean
}

interface TimelineClip extends MediaInfo {
  sourceStart: number
  sourceEnd: number
  timelineStart: number
  track: number
}

interface VideoEditorApi {
  openDialog: () => Promise<MediaInfo[]>
  saveDialog: (name?: string) => Promise<string | null>
  probe: (path: string) => Promise<MediaInfo>
  toMediaUrl: (path: string) => string
  getDroppedPath: (file: File) => string
  exportVideo: (payload: {
    clips: Array<{ path: string; start: number; end: number; hasAudio: boolean; hasVideo: boolean }>
    outputPath: string
    width: number
    height: number
    fps: number
  }) => Promise<string>
  onExportProgress: (callback: (value: { time: string }) => void) => () => void
}

declare global {
  interface Window {
    videoEditor?: VideoEditorApi
  }
}
