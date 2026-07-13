import React, { useState, useEffect, useRef } from 'react'
import { Play, Square, Upload, Image, Video, Clock, Activity, Cpu, Shield, Download, RefreshCw, BarChart2, AlertCircle, ChevronRight, CornerDownRight, RotateCcw, Trash2 } from 'lucide-react'

function TireDetection({ user }) {
  const [selectedCam, setSelectedCam] = useState('')
  // Navigation Tabs for page sections
  const [activeSubTab, setActiveSubTab] = useState('interactive') // interactive, live_cam
  
  // Live Camera Registry Section states
  const [cameras, setCameras] = useState([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [liveLineAxis, setLiveLineAxis] = useState('vertical')
  const [isLiveDetecting, setIsLiveDetecting] = useState(false)
  const [liveCount, setLiveCount] = useState(0)

  // Interactive Upload Processing Section states (Wizard)
  const [wizardStep, setWizardStep] = useState(1) // 1: Upload, 2: ROI Draw, 3: Live Process
  const [dragActive, setDragActive] = useState(false)
  const [uploadFile, setUploadFile] = useState(null)
  const [session, setSession] = useState(null)
  const [polygon, setPolygon] = useState([]) // list of [x, y] coordinates
  const [detectionAreaMode, setDetectionAreaMode] = useState('polygon') // polygon, fullscreen
  const [lineAxis, setLineAxis] = useState('vertical')
  const [linePositionRatio, setLinePositionRatio] = useState(0.8)
  const [countLine, setCountLine] = useState({ start: [0.8, 0.05], end: [0.8, 0.95] })
  const [lineDirection, setLineDirection] = useState('a_to_b')
  const [draggedEndpoint, setDraggedEndpoint] = useState(null)
  const [isProcessing, setIsProcessing] = useState(false)
  
  // Real-time processing progress and stats
  const [telemetry, setTelemetry] = useState({
    status: 'idle',
    processed_frames: 0,
    total_frames: 1,
    count: 0,
    average_processing_fps: 0,
    latency_ms: 0,
    resolution: 'N/A',
    processed_url: '',
    logs: []
  })

  const [isPaused, setIsPaused] = useState(false)

  // Poll intervals
  const pollIntervalRef = useRef(null)

  const handlePause = async () => {
    if (!session) return
    try {
      const res = await fetch(`/api/tires/pause/${session.session_id}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user?.token || ''}` }
      })
      if (res.ok) {
        setIsPaused(true)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleResume = async () => {
    if (!session) return
    try {
      const res = await fetch(`/api/tires/resume/${session.session_id}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user?.token || ''}` }
      })
      if (res.ok) {
        setIsPaused(false)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleTerminate = async () => {
    await handleResetWizard()
  }

  // Fetch cameras from registry
  const fetchCameras = async () => {
    try {
      const res = await fetch('/api/cameras', {
        headers: { 'Authorization': `Bearer ${user?.token || ''}` }
      })
      if (res && res.ok) {
        const data = await res.json()
        setCameras(data)
      }
    } catch (e) {
      console.error('Failed to load cameras:', e)
    }
  }

  useEffect(() => {
    fetchCameras()
    const interval = setInterval(fetchCameras, 5000)
    return () => clearInterval(interval)
  }, [user])

  useEffect(() => {
    if (cameras.length > 0 && !selectedCam) {
      setSelectedCam(String(cameras[0].id))
    }
  }, [cameras, selectedCam])

  useEffect(() => {
    const active = cameras.find(c => String(c.id) === String(selectedCam))
    if (active) {
      const isMyStream = active.status === 'connected' && active.stream_owner === 'tire'
      setIsStreaming(isMyStream)
      setIsLiveDetecting(active.detection_mode === 'tire')
      if (active.detection_mode === 'tire' && active.target_filter) {
        setLiveLineAxis(active.target_filter)
      }
    }
  }, [selectedCam, cameras])

  // Listen to WebSocket live camera counts
  useEffect(() => {
    const handleWsAlert = (e) => {
      const msg = e.detail
      if (msg.event === 'detection' && msg.type === 'tire' && String(msg.camera_id) === String(selectedCam)) {
        setLiveCount(msg.count || 0)
      }
    }
    window.addEventListener('detection', handleWsAlert)
    return () => window.removeEventListener('detection', handleWsAlert)
  }, [selectedCam])

  // Start Live monitoring
  const handleStartLive = async () => {
    if (!selectedCam) return
    try {
      await fetch(`/api/cameras/${selectedCam}/start?owner=tire`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user?.token || ''}` }
      })
      await fetch(`/api/cameras/${selectedCam}/detection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.token || ''}`
        },
        body: JSON.stringify({
          mode: 'tire',
          target: liveLineAxis,
          ppe_enabled: false,
          geofence_enabled: false,
          reid_enabled: false
        })
      })
      setLiveCount(0)
      setIsStreaming(true)
      setIsLiveDetecting(true)
      fetchCameras()
    } catch (e) {
      console.error(e)
    }
  }

  // Stop Live monitoring
  const handleStopLive = async () => {
    if (!selectedCam) return
    try {
      await fetch(`/api/cameras/${selectedCam}/detection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user?.token || ''}`
        },
        body: JSON.stringify({
          mode: 'none',
          target: 'all'
        })
      })
      await fetch(`/api/cameras/${selectedCam}/stop`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user?.token || ''}` }
      })
      setIsStreaming(false)
      setIsLiveDetecting(false)
      fetchCameras()
    } catch (e) {
      console.error(e)
    }
  }

  // Drag & drop handlers
  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      uploadAndInit(e.dataTransfer.files[0])
    }
  }

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      uploadAndInit(e.target.files[0])
    }
  }

  // Step 1: Upload and get session
  const uploadAndInit = async (file) => {
    setUploadFile(file)
    setIsProcessing(true)
    
    const formData = new FormData()
    formData.append('file', file)
    
    try {
      const res = await fetch('/api/tires/upload-init', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user?.token || ''}` },
        body: formData
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || 'Initialization failed')
      }
      const data = await res.json()
      setSession(data)
      setPolygon([]) // Clear old polygon
      setWizardStep(2) // Move to Drawing
    } catch (err) {
      alert(err.message)
      setUploadFile(null)
    } finally {
      setIsProcessing(false)
    }
  }

  // A click resets the line at that X coordinate; endpoint dragging supports any angle.
  const handleCanvasClick = (e) => {
    if (draggedEndpoint) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const clampedX = Math.max(0.01, Math.min(0.99, x))
    setLinePositionRatio(clampedX)
    setCountLine({ start: [clampedX, 0.05], end: [clampedX, 0.95] })
  }

  const updateEndpoint = (e, endpoint) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const point = [
      Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    ]
    setCountLine(current => ({ ...current, [endpoint]: point }))
  }

  const handleLinePointerDown = (e, endpoint) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDraggedEndpoint(endpoint)
  }

  const handleLinePointerMove = (e) => {
    if (draggedEndpoint) updateEndpoint(e, draggedEndpoint)
  }

  const handleLinePointerUp = () => setDraggedEndpoint(null)

  const handleClearPolygon = () => {
    setPolygon([])
  }

  // Step 3: Trigger Live Processing Stream
  const handleStartProcessing = () => {
    if (!session) return
    setWizardStep(3)
    setIsPaused(false)
    setTelemetry({
      status: 'processing',
      processed_frames: 0,
      total_frames: session.total_frames,
      count: 0,
      average_processing_fps: 0,
      latency_ms: 0,
      resolution: 'N/A',
      processed_url: '',
      logs: []
    })

    // Start polling the backend processing status logs
    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/tires/result/${session.session_id}`, {
          headers: { 'Authorization': `Bearer ${user?.token || ''}` }
        })
        if (res.ok) {
          const data = await res.json()
          setTelemetry(data)
          if (data.status === 'completed') {
            clearInterval(pollIntervalRef.current)
          }
        }
      } catch (e) {
        console.error("Failed status poll:", e)
      }
    }, 400)
  }

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    }
  }, [])

  const handleResetWizard = async () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current)
    }
    if (session) {
      try {
        await fetch(`/api/tires/terminate/${session.session_id}`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${user?.token || ''}` }
        })
      } catch (e) {
        console.error("Cleanup failed:", e)
      }
    }
    setUploadFile(null)
    setSession(null)
    setPolygon([])
    setDetectionAreaMode('polygon')
    setWizardStep(1)
    setTelemetry({
      status: 'idle',
      processed_frames: 0,
      total_frames: 1,
      count: 0,
      average_processing_fps: 0,
      latency_ms: 0,
      resolution: 'N/A',
      processed_url: '',
      logs: []
    })
  }

  // Compute SVG coordinates of Orientation Counting Line restricted to the bounding box of polygon!
  const getLineCoordinates = () => {
    if (polygon.length === 0 || detectionAreaMode === 'fullscreen') {
      if (lineAxis === 'vertical') {
        const pct = linePositionRatio * 100
        return { x1: `${pct}%`, y1: '0%', x2: `${pct}%`, y2: '100%', stroke: '#ff0844' }
      } else {
        const pct = linePositionRatio * 100
        return { x1: '0%', y1: `${pct}%`, x2: '100%', y2: `${pct}%`, stroke: '#ff0844' }
      }
    }

    const xs = polygon.map(p => p[0])
    const ys = polygon.map(p => p[1])
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)

    if (lineAxis === 'vertical') {
      const xVal = minX + (maxX - minX) * linePositionRatio
      return {
        x1: `${xVal * 100}%`,
        y1: `${minY * 100}%`,
        x2: `${xVal * 100}%`,
        y2: `${maxY * 100}%`,
        stroke: '#ff0844'
      }
    } else {
      const yVal = minY + (maxY - minY) * linePositionRatio
      return {
        x1: `${minX * 100}%`,
        y1: `${yVal * 100}%`,
        x2: `${maxX * 100}%`,
        y2: `${yVal * 100}%`,
        stroke: '#ff0844'
      }
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '25px', padding: '20px 0' }}>
      
      {/* Tab Navigation header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px' }}>
        <div style={{ display: 'flex', gap: '20px' }}>
          <button 
            onClick={() => setActiveSubTab('interactive')}
            style={{
              background: 'none',
              border: 'none',
              color: activeSubTab === 'interactive' ? 'var(--primary)' : 'var(--text-muted)',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: '10px 0',
              borderBottom: activeSubTab === 'interactive' ? '3px solid var(--primary)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            Video / Image Upload Verification
          </button>
          <button 
            onClick={() => setActiveSubTab('live_cam')}
            style={{
              background: 'none',
              border: 'none',
              color: activeSubTab === 'live_cam' ? 'var(--primary)' : 'var(--text-muted)',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: '10px 0',
              borderBottom: activeSubTab === 'live_cam' ? '3px solid var(--primary)' : 'none',
              transition: 'all 0.2s'
            }}
          >
            Live Streams Pipeline
          </button>
        </div>
        <div>
          <span className="badge animate-pulse-glow" style={{ background: 'rgba(0, 242, 254, 0.1)', color: 'var(--primary)' }}>
            CONVEYOR SYSTEM CV VERIFIED
          </span>
        </div>
      </div>

      {/* SUBTAB 1: INTERACTIVE MAKEFLOW UPLOAD PROCESSOR */}
      {activeSubTab === 'interactive' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
          
          {/* STEP 1: FILE DRAG AND DROP */}
          {wizardStep === 1 && (
            <div className="glass-panel" style={{ padding: '40px', display: 'flex', flexDirection: 'column', gap: '20px', alignItems: 'center' }}>
              <div style={{ textAlign: 'center', maxWidth: '500px' }}>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 800 }}>Automated Conveyor Tire Verification</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '6px' }}>
                  Upload a tire video. In the next step, you can position the vertical line where you want tires to be counted when crossing.
                </p>
              </div>

              {isProcessing ? (
                <div style={{ padding: '60px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px' }}>
                  <RefreshCw className="animate-spin" size={40} style={{ color: 'var(--primary)' }} />
                  <p style={{ fontWeight: 600 }}>Initializing verification session...</p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Extracting frame layers for ROI reference</p>
                </div>
              ) : (
                <div 
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => document.getElementById('wizard-file-input').click()}
                  style={{
                    border: dragActive ? '2px dashed var(--primary)' : '2px dashed var(--border-glass)',
                    borderRadius: '16px',
                    padding: '60px 40px',
                    textAlign: 'center',
                    background: dragActive ? 'rgba(0, 242, 254, 0.05)' : 'rgba(255, 255, 255, 0.01)',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    width: '100%',
                    maxWidth: '650px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <input 
                    id="wizard-file-input"
                    type="file"
                    accept="image/*,video/*"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                  />
                  <Upload size={48} style={{ color: 'var(--text-muted)', marginBottom: '15px' }} />
                  <p style={{ fontWeight: 700, fontSize: '1.1rem' }}>Drag & drop tire video or image here</p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '6px' }}>Supports MP4, AVI, MOV, PNG, JPG, JPEG formats</p>
                  <button className="gradient-btn" style={{ padding: '8px 20px', marginTop: '20px' }}>Browse Files</button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: COUNTING LINE POSITIONING & SETTINGS */}
          {wizardStep === 2 && session && (
            <div className="grid-2col" style={{ gridTemplateColumns: '1.3fr 1fr', gap: '30px' }}>
              
              {/* Counting Line Position Canvas */}
              <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Position Counting Line</h3>
                </div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Click anywhere on the preview frame to position the counting line.
                  Place it <strong style={{ color: 'var(--primary)' }}>where tires physically cross</strong> — for cross-angle conveyor cameras this is usually toward the <strong style={{ color: 'var(--primary)' }}>right side (70–85%)</strong>. Use the slider below to fine-tune.
                </p>

                {/* SVG Drawing Canvas Overlay */}
                <div style={{
                  position: 'relative',
                  width: '100%',
                  borderRadius: '8px',
                  border: '1px solid var(--border-glass)',
                  overflow: 'hidden',
                  background: '#000',
                  lineHeight: 0
                }}>
                  <img 
                    src={session.preview_url}
                    alt="Counting Line Reference Preview Frame"
                    style={{ width: '100%', height: 'auto', userSelect: 'none', pointerEvents: 'none' }}
                  />
                  <svg 
                    onClick={handleCanvasClick}
                    onPointerMove={handleLinePointerMove}
                    onPointerUp={handleLinePointerUp}
                    onPointerLeave={handleLinePointerUp}
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', cursor: 'pointer', pointerEvents: 'auto' }}
                  >
                    {/* Pulsing glow background line */}
                    <line
                      x1={`${countLine.start[0] * 100}%`}
                      y1={`${countLine.start[1] * 100}%`}
                      x2={`${countLine.end[0] * 100}%`}
                      y2={`${countLine.end[1] * 100}%`}
                      stroke="#ff3b30"
                      strokeWidth="5"
                      style={{ opacity: 0.3, filter: 'blur(3px)' }}
                    />
                    {/* Main solid line */}
                    <line
                      x1={`${countLine.start[0] * 100}%`}
                      y1={`${countLine.start[1] * 100}%`}
                      x2={`${countLine.end[0] * 100}%`}
                      y2={`${countLine.end[1] * 100}%`}
                      stroke="#ff3b30"
                      strokeWidth="2"
                    />
                    {/* Top indicator handle */}
                    <circle
                      cx={`${countLine.start[0] * 100}%`}
                      cy={`${countLine.start[1] * 100}%`}
                      r="6"
                      fill="#ff3b30"
                      stroke="#fff"
                      strokeWidth="2"
                      onPointerDown={e => handleLinePointerDown(e, 'start')}
                    />
                    {/* Bottom indicator handle */}
                    <circle
                      cx={`${countLine.end[0] * 100}%`}
                      cy={`${countLine.end[1] * 100}%`}
                      r="6"
                      fill="#ff3b30"
                      stroke="#fff"
                      strokeWidth="2"
                      onPointerDown={e => handleLinePointerDown(e, 'end')}
                    />
                  </svg>
                </div>
              </div>

              {/* Parameters and Triggers */}
              <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ borderBottom: '1px solid var(--border-glass)', paddingBottom: '12px' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Pipeline Configurations</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>Configure counting triggers and filters.</p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Selected Asset</label>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{session.filename}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Resolution: {session.width}x{session.height} | Type: {session.type.toUpperCase()}</div>
                </div>

                {session.type === 'video' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', padding: '15px', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--border-glass)', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                        <label style={{ color: 'var(--text-muted)' }}>Counting Line Position</label>
                        <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{Math.round(linePositionRatio * 100)}%</span>
                      </div>
                      <input 
                        type="range" 
                        min="0.05" 
                        max="0.95" 
                        step="0.01"
                        value={linePositionRatio} 
                        onChange={e => {
                          const x = parseFloat(e.target.value)
                          setLinePositionRatio(x)
                          setCountLine({ start: [x, 0.05], end: [x, 0.95] })
                        }}
                        style={{ cursor: 'pointer' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Counting Direction</label>
                      <select value={lineDirection} onChange={e => setLineDirection(e.target.value)} style={{ padding: '8px', borderRadius: '6px' }}>
                        <option value="a_to_b">Left to right only</option>
                        <option value="b_to_a">Right to left only</option>
                        <option value="either">Either direction</option>
                      </select>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid var(--border-glass)', paddingTop: '15px', marginTop: 'auto' }}>
                  <button onClick={handleStartProcessing} className="gradient-btn" style={{ padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                    <Cpu size={16} />
                    Start On-Screen Verification
                  </button>
                  <button onClick={handleResetWizard} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.85rem', cursor: 'pointer', marginTop: '5px' }}>
                    Discard & Cancel
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* STEP 3: LIVE ON-SCREEN STREAM & RESULTS */}
          {wizardStep === 3 && session && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
              
              {/* Telemetry and streaming viewport */}
              <div className="grid-2col" style={{ gridTemplateColumns: '1.4fr 1fr', gap: '30px' }}>
                
                {/* On-screen Live Streaming viewport */}
                <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Activity size={18} className={telemetry.status === 'processing' ? 'animate-pulse' : ''} style={{ color: 'var(--primary)' }} />
                      Live Processing Window
                    </h3>
                    <span className="badge" style={{ background: telemetry.status === 'completed' ? 'rgba(0,230,118,0.1)' : 'rgba(0,242,254,0.1)', color: telemetry.status === 'completed' ? 'var(--success)' : 'var(--primary)' }}>
                      {telemetry.status.toUpperCase()}
                    </span>
                  </div>

                  <div style={{
                    position: 'relative',
                    width: '100%',
                    borderRadius: '8px',
                    border: '2px solid var(--border-glass)',
                    overflow: 'hidden',
                    lineHeight: 0
                  }}>
                    {telemetry.status === 'processing' || telemetry.status === 'paused' ? (
                      <img 
                        src={`/api/tires/stream/${session.session_id}?line=${encodeURIComponent(JSON.stringify(countLine))}&direction=${lineDirection}`}
                        alt="Real-time frame processing stream"
                        style={{ width: '100%', height: 'auto', display: 'block' }}
                      />
                    ) : telemetry.status === 'completed' ? (
                      // Render finished annotated video or image
                      session.type === 'video' ? (
                        <video src={telemetry.processed_url} controls autoPlay style={{ width: '100%', height: 'auto', display: 'block' }} />
                      ) : (
                        <img src={telemetry.processed_url} alt="Processed static annotations" style={{ width: '100%', height: 'auto', display: 'block' }} />
                      )
                    ) : (
                      <div style={{ padding: '60px 40px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '340px' }}>
                        <RefreshCw className="animate-spin" size={32} style={{ color: 'var(--text-muted)' }} />
                        <p style={{ marginTop: '10px' }}>Finalizing frames...</p>
                      </div>
                    )}
                  </div>

                  {/* Progress Bar indicator for videos */}
                  {session.type === 'video' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        <span>Verification Progress: {telemetry.processed_frames} / {telemetry.total_frames} Frames</span>
                        <span>{Math.round((telemetry.processed_frames / telemetry.total_frames) * 100)}%</span>
                      </div>
                      <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%',
                          width: `${(telemetry.processed_frames / telemetry.total_frames) * 100}%`,
                          background: 'linear-gradient(90deg, var(--primary) 0%, var(--secondary) 100%)',
                          borderRadius: '3px',
                          transition: 'width 0.2s ease-out'
                        }}></div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Stats side panel */}
                <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <div style={{ borderBottom: '1px solid var(--border-glass)', paddingBottom: '12px' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>Processing Telemetry</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>Real-time statistics verified by python module.</p>
                  </div>

                  {/* Live Counter Display */}
                  <div style={{
                    padding: '20px',
                    borderRadius: '10px',
                    background: 'rgba(0, 242, 254, 0.04)',
                    border: '1px solid rgba(0, 242, 254, 0.15)',
                    textAlign: 'center'
                  }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Tires Verified</div>
                    <div style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--primary)', textShadow: '0 0 15px rgba(0, 242, 254, 0.3)', marginTop: '5px' }}>
                      {telemetry.count}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '8px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Average Speed</span>
                      <span style={{ fontWeight: 600 }}>{session.type === 'video' ? `${telemetry.average_processing_fps || '...'} FPS` : 'N/A (Static)'}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '8px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Latency</span>
                      <span style={{ fontWeight: 600 }}>{telemetry.latency_ms ? `${telemetry.latency_ms} ms` : 'Processing...'}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '8px' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Resolution</span>
                      <span style={{ fontWeight: 600 }}>{telemetry.resolution}</span>
                    </div>
                  </div>

                  <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {(telemetry.status === 'processing' || telemetry.status === 'paused') && (
                      <div style={{ display: 'flex', gap: '10px', marginBottom: '5px' }}>
                        {telemetry.status !== 'paused' ? (
                          <button 
                            onClick={handlePause} 
                            className="gradient-btn"
                            style={{ flex: 1, padding: '10px', background: 'rgba(255, 196, 0, 0.1)', color: '#ffc400', border: '1px solid rgba(255, 196, 0, 0.3)', boxShadow: 'none', fontSize: '0.85rem' }}
                          >
                            Pause
                          </button>
                        ) : (
                          <button 
                            onClick={handleResume} 
                            className="gradient-btn"
                            style={{ flex: 1, padding: '10px', background: 'rgba(0, 230, 118, 0.1)', color: 'var(--success)', border: '1px solid rgba(0, 230, 118, 0.3)', boxShadow: 'none', fontSize: '0.85rem' }}
                          >
                            Resume
                          </button>
                        )}
                        <button 
                          onClick={handleTerminate} 
                          className="gradient-btn"
                          style={{ flex: 1, padding: '10px', background: 'rgba(255, 8, 68, 0.1)', color: 'var(--danger)', border: '1px solid rgba(255, 8, 68, 0.3)', boxShadow: 'none', fontSize: '0.85rem' }}
                        >
                          Terminate
                        </button>
                      </div>
                    )}
                    {telemetry.status === 'completed' && (
                      <a 
                        href={telemetry.processed_url} 
                        download={`verified_${session.filename}`}
                        className="gradient-btn"
                        style={{ padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                      >
                        <Download size={16} />
                        Save Processed Video Asset
                      </a>
                    )}
                    <button 
                      onClick={handleResetWizard} 
                      className="gradient-btn"
                      style={{
                        padding: '12px',
                        background: 'rgba(255,255,255,0.05)',
                        color: '#fff',
                        boxShadow: 'none',
                        border: '1px solid var(--border-glass)'
                      }}
                    >
                      Process Another File
                    </button>
                  </div>
                </div>

              </div>

              {/* Bottom Section: Report Conclusions and Event Logs */}
              {telemetry.status === 'completed' && (
                <div className="glass-panel animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  <div style={{ borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px' }}>
                    <h4 style={{ fontSize: '1rem', fontWeight: 800 }}>Verification Conclusion & Chronicles</h4>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '4px' }}>Automated timeline logs calculated from crossing coordinates.</p>
                  </div>

                  <div style={{
                    maxHeight: '220px',
                    overflowY: 'auto',
                    border: '1px solid var(--border-glass)',
                    borderRadius: '8px',
                    background: 'rgba(7, 10, 19, 0.3)'
                  }}>
                    {session.type === 'video' ? (
                      telemetry.logs && telemetry.logs.length > 0 ? (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-glass)', textAlign: 'left' }}>
                              <th style={{ padding: '10px 15px' }}>Verification Index</th>
                              <th style={{ padding: '10px 15px' }}>Frame Index</th>
                              <th style={{ padding: '10px 15px' }}>Conveyor Offset</th>
                              <th style={{ padding: '10px 15px' }}>Running Count</th>
                            </tr>
                          </thead>
                          <tbody>
                            {telemetry.logs.map((log, index) => (
                              <tr key={index} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                                <td style={{ padding: '8px 15px', color: 'var(--primary)', fontWeight: 600 }}>Tire Target #{index + 1}</td>
                                <td style={{ padding: '8px 15px' }}>Frame {log.frame}</td>
                                <td style={{ padding: '8px 15px' }}>{log.timestamp_offset_sec}s</td>
                                <td style={{ padding: '8px 15px', color: 'var(--success)', fontWeight: 700 }}>{log.total_count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div style={{ padding: '25px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                          No tires crossed the verification line. Verify your counting line position or ROI bounding box placement in Step 2.
                        </div>
                      )
                    ) : (
                      telemetry.logs && telemetry.logs.length > 0 ? (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-glass)', textAlign: 'left' }}>
                              <th style={{ padding: '10px 15px' }}>Tire ID</th>
                              <th style={{ padding: '10px 15px' }}>Bounding Box (x, y, w, h)</th>
                              <th style={{ padding: '10px 15px' }}>Centroid Coordinates</th>
                              <th style={{ padding: '10px 15px' }}>Surface Area (Pixels)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {telemetry.logs.map((det, index) => (
                              <tr key={index} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                                <td style={{ padding: '8px 15px', color: 'var(--primary)', fontWeight: 600 }}>Static Tire #{index + 1}</td>
                                <td style={{ padding: '8px 15px' }}>({det.x}, {det.y}, {det.w}, {det.h})</td>
                                <td style={{ padding: '8px 15px' }}>({det.centroid[0]}, {det.centroid[1]})</td>
                                <td style={{ padding: '8px 15px', color: 'var(--secondary)' }}>{det.area} px</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div style={{ padding: '25px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                          No circles matching tire solidity ratios were verified inside the ROI polygon boundaries.
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

            </div>
          )}

        </div>
      )}

      {/* SUBTAB 2: LIVE CAMERA REGISTRY FEED MONITOR */}
      {activeSubTab === 'live_cam' && (
        <div className="grid-2col" style={{ gridTemplateColumns: '1fr 1.3fr', gap: '30px' }}>
          
          {/* Controls Box */}
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ borderBottom: '1px solid var(--border-glass)', paddingBottom: '15px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Shield size={20} style={{ color: 'var(--primary)' }} />
                Conveyor Registry Pipeline
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '5px' }}>Select an active camera station feed to run motion verify loops.</p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px' }}>
              <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Select Camera Source</label>
                <select value={selectedCam} onChange={e => setSelectedCam(e.target.value)}>
                  {cameras.map(cam => (
                    <option key={cam.id} value={cam.id}>
                      {cam.name} ({cam.type.toUpperCase()}) - {cam.status}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '150px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Counting Orientation</label>
                <div style={{ display: 'flex', gap: '10px', height: '40px', alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.9rem' }}>
                    <input type="radio" name="live-axis" value="vertical" checked={liveLineAxis === 'vertical'} onChange={() => setLiveLineAxis('vertical')} />
                    Vertical
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.9rem' }}>
                    <input type="radio" name="live-axis" value="horizontal" checked={liveLineAxis === 'horizontal'} onChange={() => setLiveLineAxis('horizontal')} />
                    Horizontal
                  </label>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '15px', marginTop: '5px' }}>
              {!isStreaming ? (
                <button onClick={handleStartLive} className="gradient-btn" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                  <Play size={16} />
                  Inject Live Pipeline
                </button>
              ) : (
                <button onClick={handleStopLive} className="gradient-btn" style={{ flex: 1, background: 'rgba(255, 8, 68, 0.1)', color: 'var(--danger)', border: '1px solid rgba(255, 8, 68, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                  <Square size={16} />
                  Terminate Feed
                </button>
              )}
            </div>
          </div>

          {/* Screen Display Frame */}
          <div className="glass-panel" style={{
            position: 'relative',
            width: '100%',
            overflow: 'hidden',
            lineHeight: 0,
            padding: 0
          }}>
            {isStreaming ? (
              <img 
                src={`/api/cameras/${selectedCam}/stream?t=${Date.now()}`}
                alt="Live Camera Feed with annotations"
                style={{ width: '100%', height: 'auto', display: 'block' }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: '60px 20px', minHeight: '360px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <Video size={48} style={{ color: 'var(--border-glass)', marginBottom: '15px' }} />
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Live Stream Inactive.</p>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '5px' }}>Click "Inject Live Pipeline" to start camera verification.</p>
              </div>
            )}
            
            {isStreaming && (
              <div style={{
                position: 'absolute',
                bottom: '15px',
                left: '15px',
                background: 'rgba(7, 10, 19, 0.85)',
                border: '1px solid var(--primary)',
                boxShadow: '0 0 10px rgba(0, 242, 254, 0.3)',
                padding: '6px 12px',
                borderRadius: '6px',
                color: '#fff',
                fontSize: '0.85rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <span className="live-pulse" style={{ background: 'var(--primary)' }}></span>
                <span>Live Tire Count: {liveCount}</span>
              </div>
            )}
          </div>

        </div>
      )}

    </div>
  )
}

export default TireDetection
