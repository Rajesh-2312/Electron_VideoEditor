import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioLines,
  ChevronDown,
  Download,
  Film,
  FolderOpen,
  HelpCircle,
  Magnet,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Settings,
  SkipBack,
  SkipForward,
  Sparkles,
  Undo2,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import './App.css'

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return '00:00:00'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  const frames = Math.floor((seconds % 1) * 30)
  return [hours, minutes, secs].map((value) => String(value).padStart(2, '0')).join(':') + ':' + String(frames).padStart(2, '0')
}

function getEditorApi() {
  return (window as unknown as { videoEditor?: VideoEditorApi }).videoEditor
}

function App() {
  const [media, setMedia] = useState<MediaInfo[]>([])
  const [timeline, setTimeline] = useState<TimelineClip[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [playhead, setPlayhead] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [zoom, setZoom] = useState(92)
  const [resolution, setResolution] = useState('3840x2160')
  const [exporting, setExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [activePanel, setActivePanel] = useState<'media' | 'effects'>('media')
  const [canvasMode, setCanvasMode] = useState('Transform')
  const [snapEnabled, setSnapEnabled] = useState(true)
  const [undoStack, setUndoStack] = useState<TimelineClip[][]>([])
  const [redoStack, setRedoStack] = useState<TimelineClip[][]>([])
  const [notice, setNotice] = useState('')
  const [muted, setMuted] = useState(false)
  const [importing, setImporting] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)

  const totalDuration = useMemo(
    () => timeline.reduce((total, clip) => total + clip.sourceEnd - clip.sourceStart, 0),
    [timeline],
  )
  const selected = timeline.find((clip) => clip.id === selectedId)
  const previewUrl = selected && getEditorApi()
    ? getEditorApi()!.toMediaUrl(selected.path)
    : ''

  useEffect(() => {
    if (!playing || !videoRef.current) return
    videoRef.current.play().catch(() => setPlaying(false))
  }, [playing, previewUrl])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setPlayhead((value) => {
        const next = value + 0.05
        if (next >= totalDuration) {
          setPlaying(false)
          return 0
        }
        const clip = timeline.find((item) => {
          const length = item.sourceEnd - item.sourceStart
          return next >= item.timelineStart && next < item.timelineStart + length
        })
        if (clip) setSelectedId(clip.id)
        return next
      })
    }, 50)
    return () => window.clearInterval(timer)
  }, [playing, totalDuration, timeline])

  useEffect(() => {
    if (!videoRef.current || !selected) return
    const relative = playhead - selected.timelineStart
    if (relative >= 0 && relative <= selected.sourceEnd - selected.sourceStart) {
      videoRef.current.currentTime = selected.sourceStart + relative
    }
  }, [playhead, selected])

  function rebuildTimeline(clips: TimelineClip[]) {
    let cursor = 0
    return clips.map((clip) => {
      const next = { ...clip, timelineStart: cursor }
      cursor += clip.sourceEnd - clip.sourceStart
      return next
    })
  }

  function commitTimeline(next: TimelineClip[]) {
    setUndoStack((stack) => [...stack.slice(-49), timeline])
    setRedoStack([])
    setTimeline(rebuildTimeline(next))
  }

  function undo() {
    if (!undoStack.length) {
      setNotice('Nothing to undo')
      return
    }
    const previous = undoStack[undoStack.length - 1]
    setRedoStack((stack) => [...stack, timeline])
    setUndoStack((stack) => stack.slice(0, -1))
    setTimeline(rebuildTimeline(previous))
  }

  function redo() {
    if (!redoStack.length) {
      setNotice('Nothing to redo')
      return
    }
    const next = redoStack[redoStack.length - 1]
    setUndoStack((stack) => [...stack, timeline])
    setRedoStack((stack) => stack.slice(0, -1))
    setTimeline(rebuildTimeline(next))
  }

  async function importFiles() {
    const editor = getEditorApi()
    if (!editor) {
      setNotice('Import is unavailable outside the Electron desktop app')
      return
    }
    setImporting(true)
    try {
      const files = await editor.openDialog()
      setMedia((current) => [...current, ...files])
      setNotice(files.length ? `${files.length} media file${files.length === 1 ? '' : 's'} imported` : 'No media files selected')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not import the selected media')
    } finally {
      setImporting(false)
    }
  }

  async function handleDrop(event: React.DragEvent) {
    event.preventDefault()
    setDragOver(false)
    const dropped = Array.from(event.dataTransfer.files)
    if (!dropped.length) return
    const editor = getEditorApi()
    if (editor) {
      try {
        const probed = await Promise.all(dropped.map((file) => {
          const filePath = editor.getDroppedPath(file)
          return editor.probe(filePath)
        }))
        setMedia((current) => [...current, ...probed])
        setNotice(`${probed.length} dropped file${probed.length === 1 ? '' : 's'} imported`)
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Could not import the dropped files')
      }
    }
  }

  function addToTimeline(item: MediaInfo, track = 0) {
    const duration = item.duration
    const clip: TimelineClip = {
      ...item,
      id: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      sourceStart: 0,
      sourceEnd: duration,
      timelineStart: totalDuration,
      track,
    }
    commitTimeline([...timeline, clip])
    setSelectedId(clip.id)
  }

  async function handleTimelineDrop(event: React.DragEvent) {
    event.preventDefault()
    event.stopPropagation()
    const id = event.dataTransfer.getData('text/media-id')
    const item = media.find((entry) => entry.id === id)
    if (item) {
      addToTimeline(item)
      setNotice('Media added to the timeline')
      return
    }

    const dropped = Array.from(event.dataTransfer.files)
    if (!dropped.length) return
    const editor = getEditorApi()
    if (!editor) return

    try {
      const probed = await Promise.all(dropped.map((file) => editor.probe(editor.getDroppedPath(file))))
      setMedia((current) => [...current, ...probed])

      const validClips = probed.filter((entry) => entry.hasVideo && entry.duration > 0)
      if (!validClips.length) {
        setNotice('No valid video files were found')
        return
      }

      const rect = event.currentTarget.getBoundingClientRect()
      const rawTime = (event.clientX - rect.left) / zoom
      const insertionTime = snapEnabled ? Math.round(rawTime) : Math.max(0, rawTime)

      let cursor = insertionTime
      const newClips: TimelineClip[] = validClips.map((entry) => {
        const clip: TimelineClip = {
          ...entry,
          id: `${entry.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          sourceStart: 0,
          sourceEnd: entry.duration,
          timelineStart: cursor,
          track: 0,
        }
        cursor += entry.duration
        return clip
      })

      const next = [...timeline, ...newClips].sort((a, b) => a.timelineStart - b.timelineStart)
      commitTimeline(next)
      setSelectedId(newClips[0].id)
      setPlayhead(insertionTime)
      setNotice(`${validClips.length} media file${validClips.length === 1 ? '' : 's'} added to the timeline`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not import the dropped video')
    }
  }

  function splitClip() {
    if (!selected) return
    const relative = playhead - selected.timelineStart
    const sourceCut = selected.sourceStart + relative
    if (relative <= 0.05 || relative >= selected.sourceEnd - selected.sourceStart - 0.05) return

    const left: TimelineClip = { ...selected, sourceEnd: sourceCut, id: `${selected.id}-l` }
    const right: TimelineClip = {
      ...selected,
      id: `${selected.id}-r`,
      sourceStart: sourceCut,
      timelineStart: playhead,
    }
    commitTimeline([
      ...timeline.slice(0, timeline.findIndex((clip) => clip.id === selected.id)),
      left,
      right,
      ...timeline.slice(timeline.findIndex((clip) => clip.id === selected.id) + 1),
    ])
    setSelectedId(left.id)
  }

  function trimSelected(fromStart: boolean) {
    if (!selected) return
    commitTimeline(timeline.map((clip) => {
      if (clip.id !== selected.id) return clip
      if (fromStart) {
        const nextStart = clip.sourceStart + 1
        return nextStart < clip.sourceEnd ? { ...clip, sourceStart: nextStart } : clip
      }
      const nextEnd = clip.sourceEnd - 1
      return nextEnd > clip.sourceStart ? { ...clip, sourceEnd: nextEnd } : clip
    }))
  }

  function deleteSelected() {
    if (!selectedId) return
    commitTimeline(timeline.filter((clip) => clip.id !== selectedId))
    setSelectedId(null)
  }

  function reorderTimeline(sourceId: string, targetId: string) {
    const from = timeline.findIndex((clip) => clip.id === sourceId)
    const to = timeline.findIndex((clip) => clip.id === targetId)
    if (from < 0 || to < 0) return
    const next = [...timeline]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    commitTimeline(next)
  }

  async function exportVideo() {
    const editor = getEditorApi()
    if (!editor || !timeline.length) return
    if (exporting) {
      setNotice('An export is already in progress')
      return
    }
    const invalidClip = timeline.find((clip) => !clip.hasVideo || !Number.isFinite(clip.sourceStart) || !Number.isFinite(clip.sourceEnd) || clip.sourceEnd <= clip.sourceStart)
    if (invalidClip) {
      setNotice('Only valid video clips can be exported')
      return
    }
    const [width, height] = resolution.split('x').map(Number)
    const outputPath = await editor.saveDialog('VideoEdit-4K.mp4')
    if (!outputPath) return
    setExporting(true)
    setExportProgress('Starting...')
    const unsubscribe = editor.onExportProgress(({ time }: { time: string }) => setExportProgress(`Rendering ${time}`))
    try {
      await editor.exportVideo({
        clips: timeline.map((clip) => ({
          path: clip.path,
          start: clip.sourceStart,
          end: clip.sourceEnd,
          hasAudio: clip.hasAudio,
          hasVideo: clip.hasVideo,
        })),
        outputPath,
        width,
        height,
        fps: 30,
      })
      setExportProgress('Export complete')
    } catch (error) {
      setExportProgress(error instanceof Error ? error.message : 'Export failed')
    } finally {
      unsubscribe()
      window.setTimeout(() => setExporting(false), 1000)
    }
  }

  const ticks = Array.from({ length: 31 }, (_, index) => index)

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Film size={18} /></span><span>FrameForge</span></div>
        <div className="menu">
          <button onClick={importFiles}>File</button>
          <button onClick={splitClip}>Edit</button>
          <button onClick={() => setZoom(92)}>View</button>
          <button onClick={exportVideo}>Export</button>
        </div>
        <div className="top-actions">
          <button className="icon-button" title="Undo" onClick={undo} disabled={!undoStack.length}><Undo2 size={17} /></button>
          <button className="icon-button" title="Redo" onClick={redo} disabled={!redoStack.length}><Redo2 size={17} /></button>
          <button className="icon-button" title="Settings" onClick={() => setNotice('Use the resolution menu below the preview')}><Settings size={17} /></button>
          <button className="export-button" onClick={exportVideo} disabled={exporting}><Download size={16} /> Export</button>
        </div>
      </header>

      <section className="workspace">
        <aside
          className="media-panel"
          onDragEnter={(event) => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={handleDrop}
        >
          <div className="panel-tabs">
            <button className={activePanel === 'media' ? 'active' : ''} onClick={() => setActivePanel('media')}><Plus size={15} /> Media</button>
            <button className={activePanel === 'effects' ? 'active' : ''} onClick={() => setActivePanel('effects')}><Sparkles size={15} /> Effects</button>
          </div>
          {activePanel === 'media' ? (
            <button className="import-button" onClick={importFiles} disabled={importing}>
              <FolderOpen size={16} /> {importing ? 'Opening...' : 'Import media'}
            </button>
          ) : (
            <button className="import-button" onClick={() => setNotice('Effects are available in the canvas mode menu')}><Sparkles size={16} /> Effect library</button>
          )}
          {activePanel === 'effects' ? (
            <div className="effects-grid">
              {['Brightness', 'Contrast', 'Blur', 'Sepia', 'Crop', 'Rotate'].map((effect) => (
                <button key={effect} onClick={() => {
                  setCanvasMode(effect)
                  setNotice(`${effect} selected; choose a timeline clip`)
                }}>{effect}</button>
              ))}
            </div>
          ) : (
          <div
            className={`media-grid ${dragOver ? 'dragging' : ''}`}
            onDragEnter={() => setDragOver(true)}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false)
            }}
          >
            {media.length === 0 ? (
              <div className="empty-media">
                <div className="empty-icon"><Film size={26} /></div>
                <b>Add your first video</b>
                <span>Drop files here or import media</span>
              </div>
            ) : media.map((item) => (
              <article
                className="media-card"
                key={item.id}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/media-id', item.id)
                  event.dataTransfer.effectAllowed = 'copy'
                }}
                onDoubleClick={() => addToTimeline(item)}
              >
                <button className="card-preview" onClick={() => addToTimeline(item)} title="Add to timeline">
                  {getEditorApi()
                    ? <video src={getEditorApi()!.toMediaUrl(item.path)} muted preload="metadata" />
                    : <div className="fallback-preview" />}
                  <span className="duration">{formatTime(item.duration).slice(0, -3)}</span>
                </button>
                <div className="card-name" title={item.name}>{item.name}</div>
              </article>
            ))}
          </div>
          )}
          <button className="record-button" onClick={() => setNotice('Voiceover recording will be available in the next update')}><Mic2 size={16} /> Record voiceover</button>
        </aside>

        <section className="editor-stage">
          <div className="stage-toolbar">
            <div className="canvas-tools">
              {['Transform', 'Crop', 'Mask'].map((mode) => (
                <button
                  key={mode}
                  className={`tool-button ${canvasMode === mode ? 'active' : ''}`}
                  onClick={() => {
                    setCanvasMode(mode)
                    setNotice(`${mode} mode selected`)
                  }}
                >{mode}</button>
              ))}
            </div>
            <button className="canvas-fit" onClick={() => setZoom(92)}><Maximize2 size={15} /> Fit</button>
          </div>
          <div className="preview-area">
            <div className="preview-canvas">
              {previewUrl ? (
                <video
                  ref={videoRef}
                  src={previewUrl}
                  muted={muted}
                  onEnded={() => setPlaying(false)}
                  playsInline
                />
              ) : (
                <div className="preview-empty">
                  <div className="preview-logo"><Film size={38} /></div>
                  <b>Preview canvas</b>
                  <span>Add media to begin editing</span>
                </div>
              )}
            </div>
          </div>
          <div className="transport">
            <button onClick={() => setPlayhead(0)} title="Jump to start"><SkipBack size={18} /></button>
            <button className="play-button" onClick={() => {
              if (!timeline.length) {
                setNotice('Add media to the timeline before playback')
                return
              }
              if (playhead >= totalDuration) setPlayhead(0)
              setPlaying((value) => !value)
            }}>
              {playing ? <Pause size={19} /> : <Play size={19} fill="currentColor" />}
            </button>
            <button onClick={() => setPlayhead(totalDuration)} title="Jump to end"><SkipForward size={18} /></button>
            <span className="timecode">{formatTime(playhead)} <i>/</i> {formatTime(totalDuration)}</span>
            <button
              className="volume-button"
              title={muted ? 'Unmute' : 'Mute'}
              onClick={() => setMuted((value) => !value)}
            ><Volume2 size={16} /></button>
          </div>
        </section>
      </section>

      <section className="timeline-panel">
        <div className="timeline-toolbar">
          <div className="timeline-tools">
            <button title="Split at playhead" onClick={splitClip}><Scissors size={16} /></button>
            <button title="Trim in" onClick={() => trimSelected(true)}><SkipBack size={16} /></button>
            <button title="Trim out" onClick={() => trimSelected(false)}><SkipForward size={16} /></button>
            <button className={snapEnabled ? 'active' : ''} title="Toggle snap" onClick={() => setSnapEnabled((value) => !value)}><Magnet size={16} /></button>
            <button title="Delete selected" onClick={deleteSelected}>Delete</button>
          </div>
          <div className="timeline-options">
            <label>
              <select value={resolution} onChange={(event) => setResolution(event.target.value)}>
                <option value="3840x2160">3840 x 2160 · 4K</option>
                <option value="2560x1440">2560 x 1440 · 1440p</option>
                <option value="1920x1080">1920 x 1080 · 1080p</option>
              </select>
              <ChevronDown size={13} />
            </label>
            <button onClick={() => setZoom((value) => Math.max(55, value - 10))}><ZoomOut size={15} /></button>
            <input type="range" min="55" max="180" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
            <button onClick={() => setZoom((value) => Math.min(180, value + 10))}><ZoomIn size={15} /></button>
          </div>
        </div>
        <div className="ruler">
          <div className="track-label-spacer" />
          <div className="ruler-track" style={{ width: Math.max(960, totalDuration * zoom) }}>
            {ticks.map((tick) => (
              <span key={tick} style={{ left: `${tick * 30}px` }}>{tick % 5 === 0 ? `${tick}s` : ''}</span>
            ))}
          </div>
        </div>
        <div className="tracks">
          <div className="track-labels">
            <div className="track-label"><Film size={14} /> V1</div>
            <div className="track-label"><AudioLines size={14} /> A1</div>
          </div>
          <div
            className="track-area"
            style={{ width: Math.max(960, totalDuration * zoom || 960) }}
            onDragOver={(event) => {
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
            }}
            onDrop={handleTimelineDrop}
          >
            <div className="playhead" style={{ left: `${Math.min(playhead * zoom, Math.max(960, totalDuration * zoom))}px` }}>
              <span />
            </div>
            <div className="track-grid video-track">
              {timeline.map((clip) => (
                <button
                  key={clip.id}
                  className={`timeline-clip ${selectedId === clip.id ? 'selected' : ''}`}
                  style={{
                    left: `${clip.timelineStart * zoom}px`,
                    width: `${Math.max(35, (clip.sourceEnd - clip.sourceStart) * zoom)}px`,
                  }}
                  draggable
                  onClick={() => {
                    setSelectedId(clip.id)
                    setPlayhead(clip.timelineStart)
                  }}
                  onDragStart={(event) => event.dataTransfer.setData('text/timeline-id', clip.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    const sourceId = event.dataTransfer.getData('text/timeline-id')
                    if (sourceId) reorderTimeline(sourceId, clip.id)
                  }}
                >
                  {getEditorApi()
                    ? <video src={getEditorApi()!.toMediaUrl(clip.path)} muted preload="metadata" />
                    : <div className="clip-fallback" />}
                  <span>{clip.name}</span>
                </button>
              ))}
            </div>
            <div className="track-grid audio-track">
              {timeline.map((clip) => (
                <div
                  key={`audio-${clip.id}`}
                  className="audio-clip"
                  style={{
                    left: `${clip.timelineStart * zoom}px`,
                    width: `${Math.max(35, (clip.sourceEnd - clip.sourceStart) * zoom)}px`,
                  }}
                >
                  <AudioLines size={13} />
                  <div className="waveform">{Array.from({ length: 18 }, (_, index) => <i key={index} />)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {exporting && (
        <div className="export-toast">
          <div className="spinner" />
          <div><b>Rendering {resolution}</b><span>{exportProgress}</span></div>
        </div>
      )}
      {notice && (
        <div className="notice-toast" role="status" onAnimationEnd={() => setNotice('')}>
          {notice}
        </div>
      )}
      <button className="help-button" title="Help" onClick={() => setNotice('Import media, add it to the timeline, split or trim, then export')}><HelpCircle size={18} /></button>
    </main>
  )
}

export default App
