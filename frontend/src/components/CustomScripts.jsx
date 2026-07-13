import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Play, Square, Code, Cpu, Sliders, Activity, Server, Sparkles, HelpCircle, ZoomIn, Eye, Sun, SlidersHorizontal, Camera, Maximize, Minimize, Smartphone } from 'lucide-react'

function CustomScripts({ user, onClosed }) {
  const [selectedCam, setSelectedCam] = useState('')
  const [cameras, setCameras] = useState([])
  const [scripts, setScripts] = useState([])
  const [selectedScript, setSelectedScript] = useState('canny_edge')
  
  const [isStreaming, setIsStreaming] = useState(false)
  const [isDetecting, setIsDetecting] = useState(false)
  const [streamKey, setStreamKey] = useState(Date.now())
  const [cameraStatus, setCameraStatus] = useState('disconnected')
  const [snapshotLoading, setSnapshotLoading] = useState(false)

  const [flipH, setFlipH] = useState(false)
  const [flipV, setFlipV] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [isFullscreenMode, setIsFullscreenMode] = useState(false)
  const [liveTime, setLiveTime] = useState('')

  useEffect(() => {
    const t = setInterval(() => {
      const now = new Date()
      setLiveTime(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    }, 1000)
    return () => clearInterval(t)
  }, [])

  // Use ref to throttle telemetry updates to once per second
  const lastTelemetryUpdateRef = useRef(0)

  // Parameter states for live video processing
  const [params, setParams] = useState({
    zoom_level: 1.0,
    blur_level: 50,
    blur_target: 'all',
    grayscale_ratio: 100,
    brightness: 50,
    contrast: 50,
    saturation: 50,
    exposure: 50,
    warmth: 50,
    clarity: 50,
    vignette: 0,
    tone_glowup: 0
  })

  // Real-time telemetry metrics
  const [telemetry, setTelemetry] = useState({
    fps: 0,
    latency: 0,
    throughput: 0,
    buffer_depth: 0,
    quality: 70
  })

  const [liveLogs, setLiveLogs] = useState([])

  // Script details metadata
  const scriptDetails = {
    canny_edge: {
      name: "Canny Edge Detection",
      desc: "Applies high-pass Canny filters to extract object edges and structural shapes in real-time.",
      complexity: "Medium",
      runtime: "Python + OpenCV",
      badge: "Edge Tracking"
    },
    color_inversion: {
      name: "Color Inversion",
      desc: "Inverts colors (RGB bitwise NOT) to highlight details in low light or x-ray mode.",
      complexity: "Low",
      runtime: "NumPy + OpenCV",
      badge: "Filter"
    },
    motion_detector: {
      name: "Motion Detector",
      desc: "Tracks movements between consecutive frames, overlays neon indicators on active segments.",
      complexity: "High",
      runtime: "Stateful Frame Difference",
      badge: "Security & Motion"
    },
    grayscale: {
      name: "Grayscale Converter",
      desc: "Converts the BGR image to single-channel gray for high-contrast industrial alignment.",
      complexity: "Low",
      runtime: "OpenCV standard conversion",
      badge: "Color Space"
    },
    sobel_edge: {
      name: "Sobel Filter",
      desc: "Calculates the gradient magnitude of frame intensity to map horizontal and vertical edges.",
      complexity: "Medium",
      runtime: "Derivative Gradients",
      badge: "Convolution"
    },
    gaussian_blur: {
      name: "Gaussian Blur",
      desc: "Smooths high-frequency noise from camera sensors to generate clean low-pass signals.",
      complexity: "Low",
      runtime: "Gaussian Blur Convolution",
      badge: "Smoothing"
    },
    brightness_adjust: {
      name: "Contrast & Brightness Adjuster",
      desc: "Applies scale multipliers and bias shifts to boost weak image exposure levels.",
      complexity: "Low",
      runtime: "Scale/Offset Mapping",
      badge: "Pixel Transform"
    }
  }

  const fallbackScripts = [
    { id: 'canny_edge', name: 'Canny Edge Detection', filename: 'canny_edge.py' },
    { id: 'color_inversion', name: 'Color Inversion', filename: 'color_inversion.py' },
    { id: 'motion_detector', name: 'Motion Detector', filename: 'motion_detector.py' },
    { id: 'grayscale', name: 'Grayscale Converter', filename: 'grayscale.py' },
    { id: 'sobel_edge', name: 'Sobel Filter', filename: 'sobel_edge.py' },
    { id: 'gaussian_blur', name: 'Gaussian Blur', filename: 'gaussian_blur.py' },
    { id: 'brightness_adjust', name: 'Contrast & Brightness Adjuster', filename: 'brightness_adjust.py' }
  ]

  const isStreamingRef = useRef(isStreaming)
  useEffect(() => {
    isStreamingRef.current = isStreaming
  }, [isStreaming])

  const camerasRef = useRef(cameras)
  useEffect(() => {
    camerasRef.current = cameras
  }, [cameras])

  useEffect(() => {
    fetchCameras()
    fetchScripts()
  }, [])

  useEffect(() => {
    const handleWsStatusUpdate = (e) => {
      fetchCameras()
    }
    window.addEventListener('camera_status_update', handleWsStatusUpdate)
    window.addEventListener('camera_registered', handleWsStatusUpdate)
    window.addEventListener('camera_deleted', handleWsStatusUpdate)
    return () => {
      window.removeEventListener('camera_status_update', handleWsStatusUpdate)
      window.removeEventListener('camera_registered', handleWsStatusUpdate)
      window.removeEventListener('camera_deleted', handleWsStatusUpdate)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (onClosed) onClosed()
    }
  }, [])

  // Sync state connection status when selection or cameras change
  useEffect(() => {
    const active = cameras.find(c => String(c.id) === String(selectedCam))
    if (active) {
      const isOccupied = active.status === 'connected' && active.stream_owner !== 'none' && active.stream_owner !== 'script'
      if (isOccupied) {
        const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'script'))
        if (firstUnoccupied) {
          setSelectedCam(String(firstUnoccupied.id))
        } else {
          setIsStreaming(false)
          setIsDetecting(false)
        }
      } else {
        setCameraStatus(active.status)
        setIsStreaming(active.status === 'connected' && active.stream_owner === 'script')
        setIsDetecting(active.detection_mode === 'custom')
        if (active.detection_mode === 'custom' && active.target_filter) {
          setSelectedScript(active.target_filter)
        }
      }
    } else if (cameras.length > 0 && !selectedCam) {
      const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'script'))
      if (firstUnoccupied) {
        setSelectedCam(String(firstUnoccupied.id))
      } else {
        setSelectedCam(String(cameras[0].id))
      }
    }
  }, [selectedCam, cameras])

  // Listen to WebSocket broadcasts
  useEffect(() => {
    const handleWsTelemetry = (e) => {
      const msg = e.detail
      if (msg && msg.event === 'telemetry' && String(msg.camera_id) === String(selectedCam)) {
        const now = Date.now()
        // Throttle telemetry UI updates to once per 1000ms
        if (now - lastTelemetryUpdateRef.current >= 1000) {
          lastTelemetryUpdateRef.current = now
          setTelemetry({
            fps: msg.fps,
            latency: msg.latency,
            throughput: msg.throughput,
            buffer_depth: msg.buffer_depth,
            quality: msg.quality
          })
        }
      }
    }

    const handleWsDetection = (e) => {
      const msg = e.detail
      if (msg && String(msg.camera_id) === String(selectedCam)) {
        setLiveLogs(prev => [
          {
            text: `[DETECTION] Indicator triggered: ${msg.appearance_type} (${msg.detection_type})`,
            time: new Date().toLocaleTimeString()
          },
          ...prev
        ].slice(0, 15))
      }
    }

    const handleStatusUpdate = (e) => {
      const msg = e.detail
      if (msg && String(msg.camera_id) === String(selectedCam)) {
        setCameraStatus(msg.status)
        if (msg.status === 'disconnected' || msg.status === 'error') {
          if (isStreamingRef.current) {
            const camObj = camerasRef.current.find(c => String(c.id) === String(selectedCam))
            const camName = camObj ? camObj.name : 'WebCam'
            const customEvent = new CustomEvent('custom_script_alert', {
              detail: {
                message: `In Custom Script the respective device(${camName}) is disconnected and streaming is stopped and task terminated`
              }
            })
            window.dispatchEvent(customEvent)
          }
          setIsStreaming(false)
          setIsDetecting(false)
        }
      }
    }

    window.addEventListener('telemetry_update', handleWsTelemetry)
    window.addEventListener('detection', handleWsDetection)
    window.addEventListener('camera_status_update', handleStatusUpdate)

    return () => {
      window.removeEventListener('telemetry_update', handleWsTelemetry)
      window.removeEventListener('detection', handleWsDetection)
      window.removeEventListener('camera_status_update', handleStatusUpdate)
    }
  }, [selectedCam])

  // Auto-propagate target dynamic script toggle
  useEffect(() => {
    if (isStreaming && isDetecting && selectedScript) {
      updateScriptParamsOnServer(selectedScript, params)
    }
  }, [selectedScript])

  const fetchCameras = async () => {
    try {
      const res = await fetch('/api/cameras', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setCameras(data)
        if (data.length > 0 && !selectedCam) {
          const firstUnoccupied = data.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'script'))
          if (firstUnoccupied) {
            setSelectedCam(String(firstUnoccupied.id))
          } else {
            setSelectedCam(String(data[0].id))
          }
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  const fetchScripts = async () => {
    try {
      const res = await fetch('/api/cameras/custom-scripts', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        if (data && data.length > 0) {
          setScripts(data)
          setSelectedScript(data[0].id)
        } else {
          setScripts(fallbackScripts)
        }
      } else {
        setScripts(fallbackScripts)
      }
    } catch (e) {
      console.error(e)
      setScripts(fallbackScripts)
    }
  }

  const handleStartStream = async () => {
    if (!selectedCam) return
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/start?owner=script`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        setIsStreaming(true)
        setCameraStatus('connected')
        setStreamKey(Date.now())
        setLiveLogs([
          { text: `[SYSTEM] Stream initialized successfully.`, time: new Date().toLocaleTimeString() }
        ])
        // Send initial parameters
        await sendScriptParams(params)
        if (onClosed) onClosed()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleStopStream = async () => {
    if (!selectedCam) return
    try {
      await fetch(`/api/cameras/${selectedCam}/stop`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      setIsStreaming(false)
      setIsDetecting(false)
      setCameraStatus('disconnected')
      setLiveLogs(prev => [
        { text: `[SYSTEM] Stream stopped.`, time: new Date().toLocaleTimeString() },
        ...prev
      ])
      if (onClosed) onClosed()
    } catch (e) {
      console.error(e)
    }
  }

  const handleToggleDetection = async (start) => {
    if (!selectedCam) return
    try {
      const mode = start ? 'custom' : 'none'
      const target = start ? selectedScript : 'all'
      
      const res = await fetch(`/api/cameras/${selectedCam}/detection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ mode, target })
      })

      if (res.ok) {
        setIsDetecting(start)
        if (start) {
          // Push current parameters configuration immediately
          await sendScriptParams(params)
        }
        setLiveLogs(prev => [
          { 
            text: start ? `[SYSTEM] Custom Script AI Running: ${selectedScript}` : `[SYSTEM] Script execution stopped.`, 
            time: new Date().toLocaleTimeString() 
          },
          ...prev
        ])
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleTakeSnapshot = async () => {
    if (!selectedCam || snapshotLoading) return
    setSnapshotLoading(true)
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/snapshot`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        setLiveLogs(prev => [
          { text: `[SYSTEM] Frame captured manually and saved to shots database.`, time: new Date().toLocaleTimeString() },
          ...prev
        ])
      } else {
        setLiveLogs(prev => [
          { text: `[ERROR] Failed to save snapshot frame.`, time: new Date().toLocaleTimeString() },
          ...prev
        ])
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSnapshotLoading(false)
    }
  }

  const handleFlipMobileCamera = async () => {
    if (!selectedCam) return
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/flip-mobile`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setLiveLogs(prev => [
          { text: `[SYSTEM] Toggled mobile camera (front: ${data.front ? 'ON' : 'OFF'}). Status: ${data.status}`, time: new Date().toLocaleTimeString() },
          ...prev
        ])
        setStreamKey(Date.now())
      }
    } catch (e) {
      console.error(e)
    }
  }

  const updateScriptParamsOnServer = async (scriptId, currentParams) => {
    try {
      await fetch(`/api/cameras/${selectedCam}/detection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ mode: 'custom', target: scriptId })
      })
      await sendScriptParams(currentParams)
      setLiveLogs(prev => [
        { text: `[SYSTEM] Switched script target to: ${scriptId}`, time: new Date().toLocaleTimeString() },
        ...prev
      ])
    } catch (e) {
      console.error(e)
    }
  }

  const sendScriptParams = async (targetParams) => {
    try {
      await fetch(`/api/cameras/${selectedCam}/script-params`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ params: targetParams })
      })
    } catch (e) {
      console.error("Error setting custom script params:", e)
    }
  }

  const handleParamChange = (name, value) => {
    const updated = { ...params, [name]: value }
    setParams(updated)
    if (isStreaming) {
      sendScriptParams(updated)
    }
  }

  const selectedCamObj = cameras.find(c => String(c.id) === String(selectedCam))
  const connectionStatus = selectedCamObj ? selectedCamObj.status : 'disconnected'

  const activeScriptInfo = scriptDetails[selectedScript] || {
    name: selectedScript,
    desc: "Runs standard user-defined frame operations dynamically in the detection thread loop.",
    complexity: "Unknown",
    runtime: "Python Sandbox",
    badge: "External Script"
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header section */}
      <div>
        <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>CUSTOM SCRIPT INTEGRATION</h1>
        <p style={{ color: 'var(--text-muted)' }}>Dynamically run, evaluate, and monitor custom vision algorithms over connected camera streams.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '30px' }}>
        
        {/* Stream & Control Panel */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Controls row */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center', justifyContent: 'space-between' }}>
            
            {/* Stream Select & Toggle */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <select 
                value={selectedCam} 
                onChange={e => setSelectedCam(e.target.value)} 
                style={{ padding: '8px' }}
              >
                {cameras.map(c => {
                  const isOccupied = c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'script';
                  const label = isOccupied ? `${c.name} (In Use - ${c.stream_owner === 'human' ? 'Human' : c.stream_owner === 'object' ? 'Object CV' : c.stream_owner === 'mixture' ? 'Mixture' : 'Another Tab'})` : c.name;
                  return (
                    <option key={c.id} value={c.id} disabled={isOccupied}>{label}</option>
                  );
                })}
              </select>
              
              {!isStreaming ? (
                <button onClick={handleStartStream} className="gradient-btn" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}>
                  <Play size={14} /> Start Stream
                </button>
              ) : (
                <button onClick={handleStopStream} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 14px', background: 'rgba(255, 8, 68, 0.1)', color: 'var(--danger)', border: '1px solid rgba(255,8,68,0.2)', borderRadius: '8px', cursor: 'pointer' }}>
                  <Square size={14} /> Stop
                </button>
              )}
            </div>

            {/* Script Selection & AI Toggle */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select 
                value={selectedScript} 
                onChange={e => setSelectedScript(e.target.value)}
                style={{ padding: '8px' }}
              >
                {scripts.map(s => (
                  <option key={s.id} value={s.id}>{s.name || s.id}</option>
                ))}
              </select>
              
              {isStreaming && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  {!isDetecting ? (
                    <button onClick={() => handleToggleDetection(true)} style={{ background: 'var(--success)', color: '#070a13', border: 'none', borderRadius: '8px', padding: '8px 12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
                      <Sparkles size={14} /> Run Script
                    </button>
                  ) : (
                    <button onClick={() => handleToggleDetection(false)} style={{ background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-glass)', borderRadius: '8px', padding: '8px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
                      Stop Script
                    </button>
                  )}
                  
                  <button 
                    onClick={handleTakeSnapshot} 
                    disabled={snapshotLoading}
                    style={{ 
                      background: 'rgba(0, 242, 254, 0.1)', 
                      color: 'var(--primary)', 
                      border: '1px solid rgba(0, 242, 254, 0.25)', 
                      borderRadius: '8px', 
                      padding: '8px 12px', 
                      fontWeight: 600, 
                      cursor: 'pointer', 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '6px',
                      fontSize: '0.85rem',
                      opacity: snapshotLoading ? 0.6 : 1
                    }}
                  >
                    <Camera size={14} /> Snapshot
                  </button>
                </div>
              )}
            </div>

          </div>

          {/* Connection status indicator */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(255,255,255,0.02)',
            border: '1px solid var(--border-glass)',
            borderRadius: '10px',
            padding: '10px 16px',
            fontSize: '0.85rem'
          }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>DEVICE SIGNAL:</span>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(0,0,0,0.3)',
              border: `1px solid ${cameraStatus === 'connected' ? 'var(--success)' : 'var(--danger)'}`,
              borderRadius: '6px',
              padding: '3px 8px',
              fontSize: '0.75rem',
              fontWeight: 700
            }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: cameraStatus === 'connected' ? 'var(--success)' : 'var(--danger)', animation: cameraStatus === 'connected' ? 'pulse-glow 1s infinite' : 'none' }}></span>
              <span style={{ color: cameraStatus === 'connected' ? 'var(--success)' : 'var(--danger)' }}>
                {cameraStatus === 'connected' ? 'CONNECTED' : 'DISCONNECTED'}
              </span>
            </div>
          </div>

          {/* Video stream container */}
          <div style={{ 
            aspectRatio: '16/9', 
            background: '#070a13', 
            borderRadius: '12px', 
            border: '1px solid var(--border-glass)', 
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            boxShadow: '0 0 20px rgba(0, 242, 254, 0.05)'
          }}>
            {isStreaming ? (
              <>
                <img 
                  src={`/api/cameras/${selectedCam}/stream?t=${streamKey}`} 
                  alt="Active Custom Script Stream Feed" 
                  style={{ 
                    width: '100%', 
                    height: '100%', 
                    objectFit: 'contain',
                    transform: `scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1}) rotate(${rotation}deg)`,
                    transition: 'transform 0.3s ease'
                  }}
                />
                
                {/* Float Controls Toolbar */}
                <div style={{
                  position: 'absolute',
                  bottom: '15px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: 'rgba(7, 10, 19, 0.85)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  zIndex: 5
                }}>
                  <button onClick={() => setFlipH(!flipH)} title="Flip Horizontally" style={{ background: 'none', border: 'none', color: flipH ? 'var(--primary)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg>
                  </button>
                  <button onClick={() => setFlipV(!flipV)} title="Flip Vertically" style={{ background: 'none', border: 'none', color: flipV ? 'var(--primary)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></svg>
                  </button>
                  <button onClick={() => setRotation(r => (r - 90 + 360) % 360)} title="Rotate Left" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
                  </button>
                  <button onClick={() => setRotation(r => (r + 90) % 360)} title="Rotate Right" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 2v6h6M2.66 15.57a10 10 0 1 0 .57-8.38L8.9 1.52"/></svg>
                  </button>
                  {selectedCamObj && (selectedCamObj.source?.startsWith('http') || selectedCamObj.name?.toLowerCase().includes('mobile')) && (
                    <button onClick={handleFlipMobileCamera} title="Flip Mobile Camera" style={{ background: 'none', border: 'none', color: 'var(--success)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                      <Smartphone size={16} />
                    </button>
                  )}
                  <button onClick={() => setIsFullscreenMode(true)} title="Open Fullscreen" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <Maximize size={16} />
                  </button>
                </div>
              </>
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                <HelpCircle size={40} style={{ marginBottom: '10px', color: 'var(--text-muted)' }} />
                <p style={{ fontSize: '0.9rem' }}>Select camera and start stream to evaluate scripts.</p>
              </div>
            )}

            {/* Running Script Mode tag */}
            {isStreaming && isDetecting && (
              <div style={{
                position: 'absolute',
                top: '15px',
                right: '15px',
                background: 'rgba(7, 10, 19, 0.85)',
                border: '1px solid var(--primary)',
                borderRadius: '6px',
                padding: '4px 10px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.75rem',
                fontFamily: 'monospace'
              }}>
                <span style={{ color: 'var(--primary)' }}>RUNNING: {selectedScript.toUpperCase()}</span>
              </div>
            )}
          </div>

          {/* Telemetry panel */}
          {isStreaming && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
              gap: '15px',
              background: 'rgba(0,0,0,0.2)',
              padding: '15px',
              borderRadius: '10px',
              border: '1px solid var(--border-glass)'
            }}>
              <div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>LATENCY</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{telemetry.latency} ms</div>
              </div>
              <div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>PROCESSED FPS</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--success)' }}>{telemetry.fps} FPS</div>
              </div>
              <div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>THROUGHPUT</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{telemetry.throughput} kbps</div>
              </div>
              <div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>JPEG QUALITY</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--primary)' }}>{telemetry.quality}%</div>
              </div>
            </div>
          )}

        </div>

        {/* Adjustments & Specifications Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          {/* Zoom and Dynamic Settings Sliders */}
          <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px' }}>
              <SlidersHorizontal size={20} />
              <span>DYNAMIC PIPELINE PARAMETERS</span>
            </h3>

            {/* Always Visible: Zoom Control */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}><ZoomIn size={14} /> Digital Zoom</span>
                <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{params.zoom_level.toFixed(1)}x</span>
              </div>
              <input 
                type="range" 
                min="1.0" 
                max="3.0" 
                step="0.1" 
                value={params.zoom_level} 
                onChange={e => handleParamChange('zoom_level', parseFloat(e.target.value))} 
                style={{ width: '100%', accentColor: 'var(--primary)' }}
              />
            </div>

            {/* Conditional Settings Panel: Grayscale */}
            {selectedScript === 'grayscale' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '15px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid rgba(0, 242, 254, 0.1)' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.5px' }}>GRAYSCALE PARAMETERS</span>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginTop: '5px' }}>
                  <span>Desaturation Ratio</span>
                  <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{params.grayscale_ratio}%</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={params.grayscale_ratio} 
                  onChange={e => handleParamChange('grayscale_ratio', parseInt(e.target.value))} 
                  style={{ width: '100%', accentColor: 'var(--primary)' }}
                />
              </div>
            )}

            {/* Conditional Settings Panel: Gaussian Blur */}
            {selectedScript === 'gaussian_blur' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '15px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid rgba(0, 242, 254, 0.1)' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.5px' }}>BLUR FILTER PARAMETERS</span>
                
                {/* Blur Target */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Focus Mask/Target</label>
                  <select 
                    value={params.blur_target} 
                    onChange={e => handleParamChange('blur_target', e.target.value)}
                    style={{ padding: '6px 10px', fontSize: '0.85rem' }}
                  >
                    <option value="all">Blur Entire Image</option>
                    <option value="background">Bokeh (Blur Background / Focus on Human)</option>
                    <option value="human">Privacy Shield (Blur Human / Focus Background)</option>
                  </select>
                </div>

                {/* Blur Level */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span>Blur Strength</span>
                    <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{params.blur_level}</span>
                  </div>
                  <input 
                    type="range" 
                    min="1" 
                    max="100" 
                    value={params.blur_level} 
                    onChange={e => handleParamChange('blur_level', parseInt(e.target.value))} 
                    style={{ width: '100%', accentColor: 'var(--primary)' }}
                  />
                </div>
              </div>
            )}

            {/* Conditional Settings Panel: Brightness & Contrast Adjustment */}
            {selectedScript === 'brightness_adjust' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', padding: '15px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid rgba(0, 242, 254, 0.1)' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.5px' }}>ADVANCED IMAGE TRANSFORMS</span>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                  
                  {/* Brightness */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Brightness</span>
                      <span style={{ color: 'var(--primary)' }}>{params.brightness}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.brightness} 
                      onChange={e => handleParamChange('brightness', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Contrast */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Contrast</span>
                      <span style={{ color: 'var(--primary)' }}>{params.contrast}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.contrast} 
                      onChange={e => handleParamChange('contrast', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Saturation */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Saturation</span>
                      <span style={{ color: 'var(--primary)' }}>{params.saturation}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.saturation} 
                      onChange={e => handleParamChange('saturation', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Exposure */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Exposure</span>
                      <span style={{ color: 'var(--primary)' }}>{params.exposure}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.exposure} 
                      onChange={e => handleParamChange('exposure', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Warmth */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Warmth</span>
                      <span style={{ color: 'var(--primary)' }}>{params.warmth}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.warmth} 
                      onChange={e => handleParamChange('warmth', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Clarity */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Clarity / Sharpen</span>
                      <span style={{ color: 'var(--primary)' }}>{params.clarity}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.clarity} 
                      onChange={e => handleParamChange('clarity', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Vignette */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Vignette Edge</span>
                      <span style={{ color: 'var(--primary)' }}>{params.vignette}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.vignette} 
                      onChange={e => handleParamChange('vignette', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                  {/* Tone Glowup */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                      <span>Tone Glowup</span>
                      <span style={{ color: 'var(--primary)' }}>{params.tone_glowup}%</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={params.tone_glowup} 
                      onChange={e => handleParamChange('tone_glowup', parseInt(e.target.value))} 
                      style={{ accentColor: 'var(--primary)' }}
                    />
                  </div>

                </div>
              </div>
            )}

          </div>

          {/* Script Details Card */}
          <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
              <Code size={20} />
              <span>SCRIPT SPECIFICATION</span>
            </h3>
            
            <div style={{ background: 'rgba(0,0,0,0.25)', padding: '15px', borderRadius: '10px', border: '1px solid var(--border-glass)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '1rem', fontWeight: 700, color: '#fff' }}>{activeScriptInfo.name}</span>
                <span className="gradient-bg" style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', color: '#070a13' }}>
                  {activeScriptInfo.badge}
                </span>
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                {activeScriptInfo.desc}
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px', fontSize: '0.8rem' }}>
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-glass)' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: 600 }}>COMPLEXITY</span>
                <div style={{ fontWeight: 700, color: '#fff', marginTop: '2px' }}>{activeScriptInfo.complexity}</div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px', borderRadius: '6px', border: '1px solid var(--border-glass)' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: 600 }}>RUNTIME ENGINE</span>
                <div style={{ fontWeight: 700, color: '#fff', marginTop: '2px' }}>{activeScriptInfo.runtime}</div>
              </div>
            </div>
          </div>

          {/* Running Console Logs */}
          <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Server size={20} style={{ color: 'var(--success)' }} />
              <span>PIPELINE LOGS CONSOLE</span>
            </h3>

            <div style={{
              height: '140px',
              background: 'rgba(0, 0, 0, 0.45)',
              borderRadius: '10px',
              padding: '15px',
              fontSize: '0.8rem',
              overflowY: 'auto',
              fontFamily: 'monospace',
              color: 'var(--success)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              border: '1px solid rgba(0, 255, 135, 0.15)'
            }}>
              {liveLogs.length === 0 ? (
                <span style={{ color: 'var(--text-muted)' }}>[SYSTEM] Ready. Select configuration and start stream to monitor pipeline logs.</span>
              ) : (
                liveLogs.map((log, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{log.text}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

      {isFullscreenMode && createPortal(
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: '#070a13',
          zIndex: 99999,
          display: 'flex',
          flexDirection: 'row',
          overflow: 'hidden',
          color: '#fff',
          fontFamily: 'Inter, sans-serif'
        }}>
          {/* Main Feed Section */}
          <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            height: '100%'
          }}>
            {/* Live Clock with Date in a Single Premium Box (Top Left Corner) */}
            <div style={{
              position: 'absolute',
              top: '25px',
              left: '25px',
              background: 'rgba(7, 10, 19, 0.95)',
              backdropFilter: 'blur(15px)',
              border: '1px solid rgba(0, 242, 254, 0.35)',
              padding: '12px 20px',
              borderRadius: '10px',
              zIndex: 10,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6), 0 0 15px rgba(0, 242, 254, 0.1)',
              minWidth: '170px'
            }}>
              <span style={{ 
                fontSize: '2rem', 
                fontWeight: 800, 
                color: 'var(--primary)', 
                fontFamily: 'monospace', 
                letterSpacing: '1px',
                lineHeight: 1.1,
                textShadow: '0 0 8px rgba(0, 242, 254, 0.6)'
              }}>
                {liveTime}
              </span>
              <span style={{ 
                fontSize: '0.7rem', 
                color: '#fff', 
                opacity: 0.8,
                marginTop: '6px',
                fontWeight: 600,
                letterSpacing: '0.5px',
                textTransform: 'uppercase'
              }}>
                {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>

            {/* Live Telemetry Panel (Top Center) */}
            <div style={{
              position: 'absolute',
              top: '25px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '450px',
              background: 'rgba(7, 10, 19, 0.85)',
              backdropFilter: 'blur(10px)',
              border: '1px solid var(--border-glass)',
              padding: '15px 20px',
              borderRadius: '12px',
              zIndex: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              boxShadow: '0 4px 30px rgba(0,0,0,0.5)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.5px' }}>LIVE SCRIPT TELEMETRY SIGNAL</span>
                <span style={{ color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 'bold' }}>{activeScriptInfo.name}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', fontSize: '0.75rem', textAlign: 'center' }}>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>FPS</div>
                  <div style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--success)' }}>{telemetry.fps}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>LATENCY</div>
                  <div style={{ fontSize: '1rem', fontWeight: 'bold' }}>{telemetry.latency} ms</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>THROUGHPUT</div>
                  <div style={{ fontSize: '1rem', fontWeight: 'bold' }}>{telemetry.throughput} kbps</div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>QUALITY</div>
                  <div style={{ fontSize: '1rem', fontWeight: 'bold', color: 'var(--primary)' }}>{telemetry.quality}%</div>
                </div>
              </div>
            </div>

            {/* Main Fullscreen Video Feed */}
            <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
              <img 
                src={`/api/cameras/${selectedCam}/stream?t=${streamKey}`} 
                alt="Fullscreen Stream Feed" 
                style={{ 
                  maxWidth: '100%', 
                  maxHeight: '100%', 
                  objectFit: 'contain',
                  transform: `scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1}) rotate(${rotation}deg)`,
                  transition: 'transform 0.3s ease'
                }} 
              />
            </div>

            {/* Float Transformation Controls (Bottom Center) */}
            <div style={{
              position: 'absolute',
              bottom: '25px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(7, 10, 19, 0.9)',
              backdropFilter: 'blur(10px)',
              border: '1px solid var(--border-glass)',
              borderRadius: '8px',
              padding: '8px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              zIndex: 10
            }}>
              <button onClick={() => setFlipH(!flipH)} title="Flip Horizontally" style={{ background: 'none', border: 'none', color: flipH ? 'var(--primary)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg>
              </button>
              <button onClick={() => setFlipV(!flipV)} title="Flip Vertically" style={{ background: 'none', border: 'none', color: flipV ? 'var(--primary)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/></svg>
              </button>
              <button onClick={() => setRotation(r => (r - 90 + 360) % 360)} title="Rotate Left" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
              </button>
              <button onClick={() => setRotation(r => (r + 90) % 360)} title="Rotate Right" style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 2v6h6M2.66 15.57a10 10 0 1 0 .57-8.38L8.9 1.52"/></svg>
              </button>
              {selectedCamObj && (selectedCamObj.source?.startsWith('http') || selectedCamObj.name?.toLowerCase().includes('mobile')) && (
                <button onClick={handleFlipMobileCamera} title="Flip Mobile Camera" style={{ background: 'none', border: 'none', color: 'var(--success)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                  <Smartphone size={16} />
                </button>
              )}
              <button onClick={() => setIsFullscreenMode(false)} style={{ background: 'var(--danger)', color: '#fff', border: 'none', borderRadius: '4px', padding: '4px 10px', fontSize: '0.8rem', cursor: 'pointer', fontWeight: 600 }}>
                Exit Fullscreen
              </button>
            </div>

          </div>

          {/* Fullscreen Sidebar - Logs & Specs */}
          <div style={{
            width: '320px',
            background: 'rgba(16, 22, 37, 0.95)',
            borderLeft: '1px solid var(--border-glass)',
            padding: '25px',
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            height: '100%'
          }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px' }}>Active Logs Console</h3>
            <div style={{
              flex: 1,
              background: 'rgba(0,0,0,0.3)',
              borderRadius: '8px',
              padding: '12px',
              fontFamily: 'monospace',
              fontSize: '0.75rem',
              color: 'var(--success)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              {liveLogs.length === 0 ? (
                <span style={{ color: 'var(--text-muted)' }}>[SYSTEM] Awaiting logs...</span>
              ) : (
                liveLogs.map((log, idx) => (
                  <div key={idx} style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>{log.time}</span>
                    <span>{log.text}</span>
                  </div>
                ))
              )}
            </div>
            <div style={{ background: 'rgba(0,0,0,0.2)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border-glass)', fontSize: '0.8rem' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '5px', color: 'var(--primary)' }}>{activeScriptInfo.name}</div>
              <div style={{ color: 'var(--text-muted)' }}>{activeScriptInfo.desc}</div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

export default CustomScripts
