import { app, BrowserWindow, dialog, ipcMain, protocol } from 'electron'
import ffmpeg from 'fluent-ffmpeg'
import ffmpegPath from 'ffmpeg-static'
import ffprobePath from 'ffprobe-static'
import { spawn } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

ffmpeg.setFfmpegPath(ffmpegPath)
ffmpeg.setFfprobePath(ffprobePath.path)

protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { secure: true, standard: true, supportFetchAPI: true, stream: true } },
])

const isDev = !app.isPackaged

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#15171a',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(app.getAppPath(), 'electron', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (isDev) {
    win.loadURL('http://127.0.0.1:5173')
  } else {
    win.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'))
  }
}

app.whenReady().then(() => {
  protocol.handle('media', (request) => {
    const filePath = decodeURIComponent(request.url.slice('media://'.length))
    return new Response(fs.readFileSync(filePath), {
      headers: { 'Content-Type': 'application/octet-stream' },
    })
  })
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('media:open-dialog', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  const result = await dialog.showOpenDialog(owner, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Media', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'mpeg', 'mpg', 'm4v', 'mp3', 'wav', 'aac', 'm4a'] }],
  })
  if (result.canceled) return []
  const results = await Promise.allSettled(result.filePaths.map(probeMedia))
  const imported = results
    .filter((result) => result.status === 'fulfilled')
    .map((result) => result.value)
  const failedCount = results.length - imported.length
  if (!imported.length && failedCount) {
    throw new Error('The selected files could not be read by FFprobe.')
  }
  return imported
})

ipcMain.handle('media:save-dialog', async (_event, suggestedName = 'export.mp4') => {
  const result = await dialog.showSaveDialog({
    defaultPath: suggestedName,
    filters: [{ name: 'MP4 Video', extensions: ['mp4'] }],
  })
  return result.canceled ? null : result.filePath
})

ipcMain.handle('media:probe', async (_event, filePath) => probeMedia(filePath))
ipcMain.handle('media:to-url', (_event, filePath) => pathToFileURL(filePath).href)

ipcMain.handle('export:start', async (event, payload) => {
  const { clips, outputPath, width = 3840, height = 2160, fps = 30 } = payload
  if (!clips?.length) throw new Error('Add at least one clip to the timeline.')
  for (const clip of clips) {
    if (!clip.path || !clip.hasVideo) throw new Error('Audio-only or invalid clips cannot be exported.')
    if (!Number.isFinite(clip.start) || !Number.isFinite(clip.end) || clip.end <= clip.start) {
      throw new Error('Timeline contains an invalid clip range.')
    }
  }

  const args = []
  for (const clip of clips) args.push('-i', clip.path)

  const filters = []
  for (let i = 0; i < clips.length; i += 1) {
    const clip = clips[i]
    const duration = Math.max(0.01, clip.end - clip.start)
    filters.push(`[${i}:v]trim=start=${clip.start}:duration=${duration},setpts=PTS-STARTPTS,scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${fps},format=yuv420p[v${i}]`)
    if (clip.hasAudio) {
      filters.push(`[${i}:a]atrim=start=${clip.start}:duration=${duration},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[a${i}]`)
    } else {
      filters.push(`anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${duration},asetpts=PTS-STARTPTS[a${i}]`)
    }
  }

  filters.push(`${clips.map((_clip, i) => `[v${i}][a${i}]`).join('')}concat=n=${clips.length}:v=1:a=1[vout][aout]`)
  args.push('-filter_complex', filters.join(';'), '-map', '[vout]', '-map', '[aout]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-y', outputPath)

  return await new Promise((resolve, reject) => {
    const process = spawn(ffmpegPath, args)
    process.stderr.on('data', (chunk) => {
      const line = chunk.toString()
      const match = line.match(/time=(\d{2}:\d{2}:\d{2}\.\d{2})/)
      if (match) event.sender.send('export:progress', { time: match[1] })
    })
    process.on('error', reject)
    process.on('close', (code) => code === 0 ? resolve(outputPath) : reject(new Error(`FFmpeg export failed with exit code ${code}`)))
  })
})

function probeMedia(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (error, metadata) => {
      if (error) return reject(error)
      const video = metadata.streams.find((stream) => stream.codec_type === 'video')
      const audio = metadata.streams.find((stream) => stream.codec_type === 'audio')
      resolve({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: path.basename(filePath),
        path: filePath,
        duration: Number(metadata.format.duration || 0),
        width: video?.width || 0,
        height: video?.height || 0,
        hasAudio: Boolean(audio),
        hasVideo: Boolean(video),
      })
    })
  })
}
