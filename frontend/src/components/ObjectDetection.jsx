import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Play, Square, HelpCircle, ShieldAlert, Sparkles, RefreshCw, Maximize, Image, Smartphone } from 'lucide-react'

function ObjectDetection({ user, onClosed }) {
  const [selectedCam, setSelectedCam] = useState('')
  const [cameras, setCameras] = useState([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [targetShape, setTargetShape] = useState('all') // all, circle, square, rectangle, cube, triangle, pentagon
  const [isDetecting, setIsDetecting] = useState(false)
  const [historyLogs, setHistoryLogs] = useState([])
  const [count, setCount] = useState(0)
  const [disconnectNotice, setDisconnectNotice] = useState(false)

  // Fullscreen Live Detection Mode states
  const [isFullscreenMode, setIsFullscreenMode] = useState(false)
  const [isSidepanelOpen, setIsSidepanelOpen] = useState(true)
  const [liveLogs, setLiveLogs] = useState([])
  const [liveTime, setLiveTime] = useState(new Date().toLocaleTimeString())
  const [sessionSnapshots, setSessionSnapshots] = useState([])

  const [flipH, setFlipH] = useState(false)
  const [flipV, setFlipV] = useState(false)
  const [rotation, setRotation] = useState(0)

  useEffect(() => {
    const active = cameras.find(c => String(c.id) === String(selectedCam))
    if (active) {
      const isOccupied = active.status === 'connected' && active.stream_owner !== 'none' && active.stream_owner !== 'object'
      if (isOccupied) {
        const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'object'))
        if (firstUnoccupied) {
          setSelectedCam(String(firstUnoccupied.id))
        } else {
          setIsStreaming(false)
          setIsDetecting(false)
        }
      } else {
        setIsStreaming(active.status === 'connected' && active.stream_owner === 'object')
        setIsDetecting(active.detection_mode === 'shape' || active.detection_mode === 'orb')
        if ((active.detection_mode === 'shape' || active.detection_mode === 'orb') && active.target_filter) {
          setTargetShape(active.target_filter)
        }
      }
    } else if (cameras.length > 0 && !selectedCam) {
      const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'object'))
      if (firstUnoccupied) {
        setSelectedCam(String(firstUnoccupied.id))
      } else {
        setSelectedCam(String(cameras[0].id))
      }
    }
  }, [selectedCam, cameras])

  const handleFlipMobileCamera = async () => {
    if (!selectedCam) return
    try {
      await fetch(`/api/cameras/${selectedCam}/flip-mobile`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    fetchCameras()
    fetchLogs()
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

  // Call onClosed when we unmount or toggle off streaming/detecting
  // to make sure dashboard updates in parallel!
  useEffect(() => {
    return () => {
      if (onClosed) onClosed()
    }
  }, [])

  const fetchCameras = async () => {
    try {
      const res = await fetch('/api/cameras', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setCameras(data)
        if (data.length > 0 && !selectedCam) {
          const firstUnoccupied = data.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'object'))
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

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/analytics/logs', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setHistoryLogs(data.filter(l => l.detection_type === 'shape'))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleStartStream = async () => {
    if (!selectedCam) return
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/start?owner=object`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        setIsStreaming(true)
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
      if (onClosed) onClosed() // Update dashboard info immediately
    } catch (e) {
      console.error(e)
    }
  }

  const handleToggleDetection = async (start) => {
    if (!selectedCam) return
    try {
      const mode = start ? (targetShape === 'orb' ? 'orb' : 'shape') : 'none'
      const target = start ? targetShape : 'all'
      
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
        if (!start) {
          setCount(0)
          if (onClosed) onClosed() // Parallel dashboard update
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Reload history logs on WebSocket events
  useEffect(() => {
    const handleWsAlert = (e) => {
      fetchLogs()
      setCount(prev => prev + 1)
      if (e && e.detail) {
        const det = e.detail
        if (det.type === 'shape' || det.type === 'orb') {
          const matchesFilter = targetShape === 'all' || det.details.toLowerCase().includes(targetShape.toLowerCase())
          if (matchesFilter) {
            const detailStr = det.details.toUpperCase()
            setLiveLogs(prev => [
              { text: `${detailStr} detected`, time: new Date(det.timestamp).toLocaleTimeString() },
              ...prev
            ].slice(0, 10))
            setSessionSnapshots(prev => [det, ...prev].slice(0, 30))
          }
        }
      }
    }
    window.addEventListener('detection', handleWsAlert)
    return () => window.removeEventListener('detection', handleWsAlert)
  }, [targetShape])

  // Timer for live clock
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString())
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  // Listen for remote disconnect events
  useEffect(() => {
    const handleRemoteDisconnect = (e) => {
      const msg = e.detail
      if (msg && Number(msg.camera_id) === Number(selectedCam) && (msg.status === 'disconnected' || msg.status === 'error')) {
        setIsStreaming(false)
        setIsDetecting(false)
        setDisconnectNotice(true)
      }
    }
    window.addEventListener('camera_status_update', handleRemoteDisconnect)
    return () => window.removeEventListener('camera_status_update', handleRemoteDisconnect)
  }, [selectedCam])

  const selectedCamObj = cameras.find(c => String(c.id) === String(selectedCam))

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div>
        <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>OBJECT & GEOMETRY DETECTION</h1>
        <p style={{ color: 'var(--text-muted)' }}>Detect geometric objects like circles, squares, rectangles, cubes, and other shapes.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '30px' }}>
        
        {/* Stream Panel */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Controls Header */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <select value={selectedCam} onChange={e => setSelectedCam(e.target.value)} style={{ padding: '8px' }}>
                {cameras.map(c => {
                  const isOccupied = c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'object';
                  const label = isOccupied ? `${c.name} (In Use - ${c.stream_owner === 'human' ? 'Human' : c.stream_owner === 'mixture' ? 'Mixture' : c.stream_owner === 'script' ? 'Custom Script' : 'Another Tab'})` : c.name;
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

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select value={targetShape} onChange={e => setTargetShape(e.target.value)} disabled={isDetecting} style={{ padding: '8px' }}>
                <option value="all">Detect All Shapes</option>
                <option value="circle">Circle</option>
                <option value="square">Square</option>
                <option value="rectangle">Rectangle</option>
                <option value="cube">Cube</option>
                <option value="triangle">Triangle</option>
                <option value="pentagon">Pentagon</option>
                <option value="orb">Custom Target (ORB Matching)</option>
              </select>
              
              {isStreaming && (
                !isDetecting ? (
                  <button onClick={() => handleToggleDetection(true)} style={{ background: 'var(--success)', color: '#070a13', border: 'none', borderRadius: '8px', padding: '8px 14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Sparkles size={14} /> Run AI
                  </button>
                ) : (
                  <button onClick={() => handleToggleDetection(false)} style={{ background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-glass)', borderRadius: '8px', padding: '8px 14px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    Stop AI
                  </button>
                )
              )}
            </div>
          </div>

          {/* Screen Video Container */}
          <div style={{ 
            aspectRatio: '16/9', 
            background: '#070a13', 
            borderRadius: '12px', 
            border: '1px solid var(--border-glass)', 
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative'
          }}>
            {isStreaming ? (
              <>
                <img 
                  src={`/api/cameras/${selectedCam}/stream?t=${Date.now()}`} 
                  alt="Active Shape Stream Feed" 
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
                <p style={{ fontSize: '0.9rem' }}>Select camera and start stream to monitor shapes.</p>
              </div>
            )}
            
            {isDetecting && (
              <div style={{ position: 'absolute', top: '15px', right: '15px', background: 'rgba(0, 242, 254, 0.15)', border: '1px solid var(--primary)', padding: '4px 12px', borderRadius: '50px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--primary)', animation: 'pulse-glow 1.5s infinite' }}>
                SHAPE DETECTION ACTIVE
              </div>
            )}

            {disconnectNotice && (
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(7, 10, 19, 0.95)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px', textAlign: 'center', zIndex: 10 }}>
                <ShieldAlert size={48} style={{ color: 'var(--danger)', marginBottom: '15px', animation: 'pulse-glow 2s infinite' }} />
                <h3 style={{ color: '#fff', fontWeight: 700, marginBottom: '8px' }}>Camera Disconnected</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '300px', marginBottom: '20px', lineHeight: 1.4 }}>
                  Streaming is over and detection is off now. Kindly contact camera registry.
                </p>
                <button 
                  onClick={() => setDisconnectNotice(false)} 
                  className="gradient-btn" 
                  style={{ padding: '8px 20px', fontSize: '0.85rem' }}
                >
                  Dismiss Notice
                </button>
              </div>
            )}
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            <span>Active Session Detections: <strong>{count}</strong></span>
            <button 
              onClick={() => {
                setIsFullscreenMode(true);
                setSessionSnapshots([]);
                setLiveLogs([]);
              }}
              className="gradient-btn"
              style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px' }}
              disabled={!isStreaming}
            >
              <Maximize size={12} /> Open Live Detection Mode
            </button>
            <span>Target Geometry: <strong>{targetShape.toUpperCase()}</strong></span>
          </div>

        </div>

        {/* History / Snapshot Logs */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Shape Snapshot Log</h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Auto updates on detection</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', maxHeight: '380px', overflowY: 'auto', paddingRight: '5px' }}>
            {historyLogs.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '30px', fontSize: '0.9rem' }}>
                No snapshots captured yet.
              </div>
            ) : (
              historyLogs.map(log => (
                <div key={log.id} style={{ display: 'flex', gap: '15px', padding: '12px', background: 'rgba(7, 10, 19, 0.3)', borderRadius: '10px', border: '1px solid var(--border-glass)' }}>
                  <img 
                    src={log.screenshot_path} 
                    alt="Alert Shape Capture" 
                    style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-glass)' }}
                  />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{log.camera_name}</span>
                      <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '50px', background: 'rgba(0, 242, 254, 0.1)', color: 'var(--primary)', border: '1px solid rgba(0, 242, 254, 0.2)' }}>
                        {log.appearance_type.toUpperCase()}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Timestamp: {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))
            )}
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
                <span style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.5px' }}>LIVE OBJECT TELEMETRY SIGNAL ({targetShape.toUpperCase()})</span>
                
                {/* AI Toggle Button */}
                {!isDetecting ? (
                  <button 
                    onClick={() => handleToggleDetection(true)}
                    style={{
                      background: 'var(--success)',
                      color: '#070a13',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '6px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <Sparkles size={12} /> Start AI
                  </button>
                ) : (
                  <button 
                    onClick={() => handleToggleDetection(false)}
                    style={{
                      background: 'rgba(255,255,255,0.05)',
                      color: '#fff',
                      border: '1px solid var(--border-glass)',
                      borderRadius: '6px',
                      padding: '6px 12px',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    Stop AI
                  </button>
                )}
              </div>

              {/* Running telemetry outputs */}
              <div style={{
                height: '100px',
                background: 'rgba(0, 0, 0, 0.4)',
                borderRadius: '8px',
                padding: '8px 12px',
                fontSize: '0.8rem',
                overflowY: 'auto',
                fontFamily: 'monospace',
                color: 'var(--primary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                border: '1px solid rgba(0, 242, 254, 0.1)'
              }}>
                {liveLogs.length === 0 ? (
                  <span style={{ color: 'var(--text-muted)' }}>[SYSTEM] Waiting for AI detections...</span>
                ) : (
                  liveLogs.map((log, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', animation: 'fade-in 0.3s' }}>
                      <span>• {log.text}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Controls / Toggles (Top Right Corner) */}
            <div style={{
              position: 'absolute',
              top: '25px',
              right: '25px',
              display: 'flex',
              gap: '10px',
              zIndex: 10
            }}>
              <button 
                onClick={() => setIsSidepanelOpen(!isSidepanelOpen)}
                style={{
                  background: isSidepanelOpen ? 'var(--primary)' : 'rgba(7, 10, 19, 0.85)',
                  color: isSidepanelOpen ? '#070a13' : '#fff',
                  border: '1px solid var(--border-glass)',
                  padding: '10px 16px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
                }}
              >
                <Image size={14} /> Snapshots {isSidepanelOpen ? 'ON' : 'OFF'}
              </button>

              <button 
                onClick={() => setIsFullscreenMode(false)}
                style={{
                  background: 'rgba(255, 8, 68, 0.1)',
                  color: 'var(--danger)',
                  border: '1px solid rgba(255,8,68,0.2)',
                  padding: '10px 16px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
                }}
              >
                Exit Mode
              </button>
            </div>

            {/* Video Feed */}
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#020408',
              position: 'relative'
            }}>
              {isStreaming ? (
                <>
                  <img 
                    src={`/api/cameras/${selectedCam}/stream?t=${Date.now()}`} 
                    alt="Fullscreen Stream Feed" 
                    style={{ 
                      maxWidth: '100%', 
                      maxHeight: '100%', 
                      objectFit: 'contain',
                      transform: `scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1}) rotate(${rotation}deg)`,
                      transition: 'transform 0.3s ease'
                    }}
                  />
                  
                  {/* Float Controls Toolbar */}
                  <div style={{
                    position: 'absolute',
                    bottom: '25px',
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
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  <ShieldAlert size={60} style={{ marginBottom: '15px' }} />
                  <p>Stream not active. Exit mode to restart stream.</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar for Session Snapshots */}
          {isSidepanelOpen && (
            <div style={{
              width: '350px',
              borderLeft: '1px solid var(--border-glass)',
              background: 'rgba(7, 10, 19, 0.95)',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
              padding: '25px',
              overflowY: 'auto'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Live Saved Shots</h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Session duration only</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {sessionSnapshots.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '30px', fontSize: '0.9rem' }}>
                    No snapshots captured during this session.
                  </div>
                ) : (
                  sessionSnapshots.map((log, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '12px', padding: '10px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
                      <img 
                        src={log.screenshot || log.screenshot_path} 
                        alt="Live Capture" 
                        style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '6px' }}
                      />
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.8rem' }}>{log.camera_name}</span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--primary)', margin: '2px 0' }}>
                          {log.details ? log.details.replace(/_/g, ' ').toUpperCase() : log.appearance_type.replace(/_/g, ' ').toUpperCase()}
                        </span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  )
}

export default ObjectDetection
