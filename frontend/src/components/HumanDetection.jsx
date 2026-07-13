import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Play, Square, UserCheck, ShieldAlert, Sparkles, Maximize, Image, Smartphone } from 'lucide-react'

function HumanDetection({ user }) {
  const [selectedCam, setSelectedCam] = useState('')
  const [cameras, setCameras] = useState([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [detectionType, setDetectionType] = useState('all') // all, full_body, half_body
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

  const [isDrawingMode, setIsDrawingMode] = useState(false)
  const [currentPolygon, setCurrentPolygon] = useState([])
  const [savedPolygons, setSavedPolygons] = useState([])
  const [isBreached, setIsBreached] = useState(false)
  const [lastBreachTime, setLastBreachTime] = useState(null)

  const [ppeActive, setPpeActive] = useState(false)
  const [geofenceActive, setGeofenceActive] = useState(false)
  const [reidActive, setReidActive] = useState(false)

  useEffect(() => {
    const active = cameras.find(c => String(c.id) === String(selectedCam))
    if (active) {
      const isOccupied = active.status === 'connected' && active.stream_owner !== 'none' && active.stream_owner !== 'human'
      if (isOccupied) {
        const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'human'))
        if (firstUnoccupied) {
          setSelectedCam(String(firstUnoccupied.id))
        } else {
          setIsStreaming(false)
          setIsDetecting(false)
        }
      } else {
        setIsStreaming(active.status === 'connected' && active.stream_owner === 'human')
        setIsDetecting(active.detection_mode === 'human')
        if (active.detection_mode === 'human' && active.target_filter) {
          setDetectionType(active.target_filter)
        }
      }
    } else if (cameras.length > 0 && !selectedCam) {
      const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'human'))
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
    if (selectedCam) {
      fetchGeofence()
    }
  }, [selectedCam])

  const fetchGeofence = async () => {
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/geofence`, {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        if (data.exclusion_zones) {
          setSavedPolygons(JSON.parse(data.exclusion_zones))
        } else {
          setSavedPolygons([])
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleCanvasClick = (e) => {
    if (!isDrawingMode) return
    const rect = e.target.getBoundingClientRect()
    const x = (e.clientX - rect.left) / rect.width
    const y = (e.clientY - rect.top) / rect.height
    setCurrentPolygon(prev => [...prev, [x, y]])
  }

  const handleSavePolygon = async () => {
    if (currentPolygon.length < 3) {
      alert("Exclusion zones must have at least 3 points to form a polygon.")
      return
    }
    const newPolygons = [...savedPolygons, currentPolygon]
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/geofence`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ exclusion_zones: JSON.stringify(newPolygons) })
      })
      if (res.ok) {
        setSavedPolygons(newPolygons)
        setCurrentPolygon([])
        setIsDrawingMode(false)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleClearPolygons = async () => {
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/geofence`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ exclusion_zones: JSON.stringify([]) })
      })
      if (res.ok) {
        setSavedPolygons([])
        setCurrentPolygon([])
        setIsDrawingMode(false)
      }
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

  const fetchCameras = async () => {
    try {
      const res = await fetch('/api/cameras', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setCameras(data)
        if (data.length > 0 && !selectedCam) {
          const firstUnoccupied = data.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'human'))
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
        // Filter logs specifically for 'human' detections
        setHistoryLogs(data.filter(l => l.detection_type === 'human'))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleStartStream = async () => {
    if (!selectedCam) return
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/start?owner=human`, {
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
    } catch (e) {
      console.error(e)
    }
  }

  const handleToggleDetection = async (start) => {
    if (!selectedCam) return
    try {
      const mode = start ? 'human' : 'none'
      const target = start ? detectionType : 'all'
      
      const res = await fetch(`/api/cameras/${selectedCam}/detection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ 
          mode, 
          target,
          ppe_enabled: ppeActive,
          geofence_enabled: geofenceActive,
          reid_enabled: reidActive
        })
      })
      if (res.ok) {
        setIsDetecting(start)
        if (!start) setCount(0)
      }
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    if (isDetecting && isStreaming) {
      handleToggleDetection(true)
    }
  }, [ppeActive, geofenceActive, reidActive])

  // Reload history logs when WebSocket reports detection
  useEffect(() => {
    const handleWsAlert = (e) => {
      fetchLogs()
      setCount(prev => prev + 1)
      if (e && e.detail) {
        const det = e.detail
        if (det.type === 'human') {
          const detailStr = det.details.replace(/_/g, ' ').toUpperCase()
          
          let logText = `${detailStr} detected`
          if (det.breach) {
            logText = `⚠️ RESTRICTED BREACH: ${detailStr}`
            setIsBreached(true)
            setLastBreachTime(new Date(det.timestamp).toLocaleTimeString())
          } else if (!det.helmet || !det.vest) {
            logText = `🦺 PPE WARNING: ${detailStr} (Missing ${!det.helmet ? 'Helmet' : ''} ${!det.vest ? 'Vest' : ''})`
          }

          setLiveLogs(prev => [
            { text: logText, time: new Date(det.timestamp).toLocaleTimeString() },
            ...prev
          ].slice(0, 10))
          setSessionSnapshots(prev => [det, ...prev].slice(0, 30))
        }
      }
    }
    window.addEventListener('detection', handleWsAlert)
    return () => window.removeEventListener('detection', handleWsAlert)
  }, [])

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
        <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>HUMAN DETECTION PIPELINE</h1>
        <p style={{ color: 'var(--text-muted)' }}>Identify full-body or half-body patterns, validate PPE safety gear compliance, draw hazard exclusion zones, and track globally.</p>
      </div>

      {isBreached && (
        <div className="glass-panel" style={{ 
          background: 'rgba(255, 8, 68, 0.15)', 
          border: '2px solid var(--danger)', 
          padding: '15px 25px', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          borderRadius: '12px', 
          boxShadow: '0 0 20px rgba(255, 8, 68, 0.3)',
          animation: 'pulse-red 2.0s infinite' 
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <ShieldAlert size={28} style={{ color: 'var(--danger)' }} />
            <div>
              <h3 style={{ color: '#fff', margin: 0, fontWeight: 700 }}>RESTRICTED ZONE BREACH DETECTED</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>An unauthorized operator or entity has entered a designated hazard zone. Last breach logged at {lastBreachTime}.</p>
            </div>
          </div>
          <button onClick={() => setIsBreached(false)} style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255, 255, 255, 0.2)', borderRadius: '6px', color: '#fff', padding: '6px 12px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>Acknowledge Alarm</button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '30px' }}>
        
        {/* Stream Panel */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Controls Header */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <select value={selectedCam} onChange={e => setSelectedCam(e.target.value)} style={{ padding: '8px' }}>
                {cameras.map(c => {
                  const isOccupied = c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'human';
                  const label = isOccupied ? `${c.name} (In Use - ${c.stream_owner === 'object' ? 'Object CV' : c.stream_owner === 'mixture' ? 'Mixture' : c.stream_owner === 'script' ? 'Custom Script' : 'Another Tab'})` : c.name;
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
              <select value={detectionType} onChange={e => setDetectionType(e.target.value)} disabled={isDetecting} style={{ padding: '8px' }}>
                <option value="all">Detect All Body Types</option>
                <option value="full_body">Full Body Only</option>
                <option value="half_body">Half Body Only</option>
              </select>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  onClick={() => setPpeActive(!ppeActive)}
                  style={{
                    background: ppeActive ? 'rgba(0, 242, 254, 0.15)' : 'rgba(255, 255, 255, 0.02)',
                    color: ppeActive ? 'var(--primary)' : 'var(--text-muted)',
                    border: ppeActive ? '1px solid var(--primary)' : '1px solid var(--border-glass)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.2s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="Toggle PPE Safety Gear Detection Add-on"
                >
                  🦺 PPE
                </button>
                <button
                  onClick={() => setGeofenceActive(!geofenceActive)}
                  style={{
                    background: geofenceActive ? 'rgba(0, 242, 254, 0.15)' : 'rgba(255, 255, 255, 0.02)',
                    color: geofenceActive ? 'var(--primary)' : 'var(--text-muted)',
                    border: geofenceActive ? '1px solid var(--primary)' : '1px solid var(--border-glass)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.2s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="Toggle Geofencing Alert Add-on"
                >
                  🚧 Geofence
                </button>
                <button
                  onClick={() => setReidActive(!reidActive)}
                  style={{
                    background: reidActive ? 'rgba(0, 242, 254, 0.15)' : 'rgba(255, 255, 255, 0.02)',
                    color: reidActive ? 'var(--primary)' : 'var(--text-muted)',
                    border: reidActive ? '1px solid var(--primary)' : '1px solid var(--border-glass)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    fontWeight: 600,
                    transition: 'all 0.2s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="Toggle Global Re-ID Tracking Add-on"
                >
                  👥 Re-ID
                </button>
              </div>
              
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

          {isDrawingMode && (
            <div className="glass-panel" style={{
              background: 'rgba(0, 242, 254, 0.05)',
              border: '1px solid rgba(0, 242, 254, 0.2)',
              borderRadius: '8px',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}>
              <span style={{ color: '#fff', fontSize: '0.85rem' }}>
                <strong>Exclusion Zone Creator:</strong> Click on the video screen below to draw boundary points. Need at least 3 points.
              </span>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={handleSavePolygon} className="gradient-btn" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>Save Zone</button>
                <button onClick={() => { setIsDrawingMode(false); setCurrentPolygon([]); }} style={{ background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid var(--border-glass)', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer', fontSize: '0.8rem' }}>Cancel</button>
              </div>
            </div>
          )}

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
                  alt="Active Camera Feed" 
                  style={{ 
                    width: '100%', 
                    height: '100%', 
                    objectFit: 'contain',
                    transform: `scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1}) rotate(${rotation}deg)`,
                    transition: 'transform 0.3s ease'
                  }}
                />

                {/* Interactive Geofencing Canvas Layer */}
                <canvas
                  onClick={handleCanvasClick}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    cursor: isDrawingMode ? 'crosshair' : 'default',
                    zIndex: 2,
                    pointerEvents: isDrawingMode ? 'auto' : 'none'
                  }}
                  ref={(canvas) => {
                    if (canvas) {
                      const ctx = canvas.getContext('2d')
                      const rect = canvas.getBoundingClientRect()
                      canvas.width = rect.width
                      canvas.height = rect.height
                      ctx.clearRect(0, 0, canvas.width, canvas.height)
                      
                      // Draw Saved Polygons
                      ctx.strokeStyle = 'rgba(255, 8, 68, 0.8)'
                      ctx.lineWidth = 2
                      ctx.fillStyle = 'rgba(255, 8, 68, 0.12)'
                      savedPolygons.forEach((poly, pIdx) => {
                        if (poly.length < 2) return
                        ctx.beginPath()
                        ctx.moveTo(poly[0][0] * canvas.width, poly[0][1] * canvas.height)
                        for (let i = 1; i < poly.length; i++) {
                          ctx.lineTo(poly[i][0] * canvas.width, poly[i][1] * canvas.height)
                        }
                        ctx.closePath()
                        ctx.stroke()
                        ctx.fill()
                      })

                      // Draw Current Polygon
                      if (currentPolygon.length > 0) {
                        ctx.strokeStyle = 'rgba(0, 242, 254, 0.9)'
                        ctx.lineWidth = 2
                        ctx.fillStyle = 'rgba(0, 242, 254, 0.2)'
                        ctx.beginPath()
                        ctx.moveTo(currentPolygon[0][0] * canvas.width, currentPolygon[0][1] * canvas.height)
                        for (let i = 1; i < currentPolygon.length; i++) {
                          ctx.lineTo(currentPolygon[i][0] * canvas.width, currentPolygon[i][1] * canvas.height)
                        }
                        ctx.stroke()
                        currentPolygon.forEach(pt => {
                          ctx.beginPath()
                          ctx.arc(pt[0] * canvas.width, pt[1] * canvas.height, 4, 0, 2 * Math.PI)
                          ctx.fillStyle = '#00f2fe'
                          ctx.fill()
                        })
                      }
                    }
                  }}
                />



                {savedPolygons.length > 0 && !isDrawingMode && (
                  <div style={{
                    position: 'absolute',
                    top: '15px',
                    left: '15px',
                    zIndex: 5
                  }}>
                    <button onClick={handleClearPolygons} style={{ background: 'rgba(255,8,68,0.15)', color: 'var(--danger)', border: '1px solid rgba(255,8,68,0.2)', borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}>Clear All Hazard Zones</button>
                  </div>
                )}
                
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
                  <button onClick={() => { setIsDrawingMode(!isDrawingMode); setCurrentPolygon([]); }} title="Draw Exclusion Zone" style={{ background: 'none', border: 'none', color: isDrawingMode ? 'var(--primary)' : '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  </button>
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
                <ShieldAlert size={40} style={{ marginBottom: '10px', color: 'var(--text-muted)' }} />
                <p style={{ fontSize: '0.9rem' }}>Select camera and start stream to monitor.</p>
              </div>
            )}
            
            {isDetecting && (
              <div style={{ position: 'absolute', top: '15px', right: '15px', background: 'rgba(0, 255, 135, 0.15)', border: '1px solid var(--success)', padding: '4px 12px', borderRadius: '50px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--success)', animation: 'pulse-glow 1.5s infinite' }}>
                AI PIPELINE ACTIVE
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
            <span>Streaming Frame Rate: ~25 FPS</span>
          </div>

        </div>

        {/* History / Snapshot Logs */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Telemetry Snapshot Log</h3>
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
                    alt="Alert Capture" 
                    style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-glass)' }}
                  />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{log.camera_name}</span>
                      <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '50px', background: 'rgba(0, 255, 135, 0.1)', color: 'var(--success)', border: '1px solid rgba(0,255,135,0.2)' }}>
                        {log.appearance_type.replace('_', ' ').toUpperCase()}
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
                <span style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.5px' }}>LIVE HUMAN TELEMETRY SIGNAL</span>
                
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
                color: 'var(--success)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                border: '1px solid rgba(0, 255, 135, 0.1)'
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
                        <span style={{ fontSize: '0.7rem', color: 'var(--success)', margin: '2px 0' }}>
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

export default HumanDetection
