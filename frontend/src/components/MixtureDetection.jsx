import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Play, Square, UserCheck, ShieldAlert, Sparkles, Maximize, Image, HelpCircle, Smartphone } from 'lucide-react'

function MixtureDetection({ user }) {
  const [selectedCam, setSelectedCam] = useState('')
  const [cameras, setCameras] = useState([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [isDetecting, setIsDetecting] = useState(false)
  const [historyLogs, setHistoryLogs] = useState([])
  const [disconnectNotice, setDisconnectNotice] = useState(false)

  // Selector for which objects/shapes/human identifiers we want to focus on
  const [activeIndicators, setActiveIndicators] = useState({
    human: true,
    circle: true,
    square: true,
    rectangle: true,
    triangle: true,
    pentagon: true,
    cube: true
  })

  // Live telemetry panel selection: 'human' or 'object'
  const [telemetryTab, setTelemetryTab] = useState('human')

  // Sidebar panel for saved snapshots for current streaming session: 'human' or 'object'
  const [snapshotSidebarTab, setSnapshotSidebarTab] = useState('human')

  // Fullscreen states
  const [isFullscreenMode, setIsFullscreenMode] = useState(false)
  const [isSidepanelOpen, setIsSidepanelOpen] = useState(true)
  
  // Running telemetry logs
  const [liveHumanLogs, setLiveHumanLogs] = useState([])
  const [liveObjectLogs, setLiveObjectLogs] = useState([])
  
  // Saved snapshots during this streaming session
  const [sessionHumanSnapshots, setSessionHumanSnapshots] = useState([])
  const [sessionObjectSnapshots, setSessionObjectSnapshots] = useState([])

  const [liveTime, setLiveTime] = useState(new Date().toLocaleTimeString())

  const [flipH, setFlipH] = useState(false)
  const [flipV, setFlipV] = useState(false)
  const [rotation, setRotation] = useState(0)

  const [savedPolygons, setSavedPolygons] = useState([])
  const [isBreached, setIsBreached] = useState(false)
  const [lastBreachTime, setLastBreachTime] = useState(null)

  useEffect(() => {
    const active = cameras.find(c => String(c.id) === String(selectedCam))
    if (active) {
      const isOccupied = active.status === 'connected' && active.stream_owner !== 'none' && active.stream_owner !== 'mixture'
      if (isOccupied) {
        const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'mixture'))
        if (firstUnoccupied) {
          setSelectedCam(String(firstUnoccupied.id))
        } else {
          setIsStreaming(false)
          setIsDetecting(false)
        }
      } else {
        setIsStreaming(active.status === 'connected' && active.stream_owner === 'mixture')
        setIsDetecting(active.detection_mode === 'mixture')
        if (active.detection_mode === 'mixture' && active.target_filter) {
          const filters = active.target_filter.split(',')
          const updated = {
            human: filters.includes('human'),
            circle: filters.includes('circle'),
            square: filters.includes('square'),
            rectangle: filters.includes('rectangle'),
            triangle: filters.includes('triangle'),
            pentagon: filters.includes('pentagon'),
            cube: filters.includes('cube')
          }
          setActiveIndicators(updated)
        }
      }
    } else if (cameras.length > 0 && !selectedCam) {
      const firstUnoccupied = cameras.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'mixture'))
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
          const firstUnoccupied = data.find(c => !(c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'mixture'))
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
        setHistoryLogs(data)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleStartStream = async () => {
    if (!selectedCam) return
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/start?owner=mixture`, {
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
      const mode = start ? 'mixture' : 'none'
      // Construct targets from active indicators
      const activeTargets = Object.keys(activeIndicators).filter(k => activeIndicators[k])
      const target = activeTargets.length > 0 ? activeTargets.join(',') : 'none'
      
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
      }
    } catch (e) {
      console.error(e)
    }
  }

  // Automatically update active indicators on the live backend streamer if running
  useEffect(() => {
    if (isDetecting && isStreaming) {
      handleToggleDetection(true)
    }
  }, [activeIndicators])

  // Handle incoming WebSocket messages
  useEffect(() => {
    const handleWsAlert = (e) => {
      fetchLogs()
      if (e && e.detail) {
        const det = e.detail
        const matchesIndicator = Object.keys(activeIndicators).some(key => {
          if (!activeIndicators[key]) return false;
          if (key === 'human' && det.type === 'human') return true;
          return det.details.toLowerCase().includes(key);
        })

        if (!matchesIndicator) return

        let logMsg = `${det.details.replace(/_/g, ' ').toUpperCase()} detected`
        if (det.breach) {
          logMsg = `⚠️ EXCLUSION BREACH: ${det.details.replace(/_/g, ' ').toUpperCase()}`
          setIsBreached(true)
          setLastBreachTime(new Date(det.timestamp).toLocaleTimeString())
        } else if (det.type === 'human' && (!det.helmet || !det.vest)) {
          logMsg = `🦺 PPE WARNING: Missing ${!det.helmet ? 'Helmet' : ''} ${!det.vest ? 'Vest' : ''}`
        }

        const logItem = {
          text: logMsg,
          time: new Date(det.timestamp).toLocaleTimeString()
        }

        if (det.type === 'human') {
          setLiveHumanLogs(prev => [logItem, ...prev].slice(0, 20))
          setSessionHumanSnapshots(prev => [det, ...prev].slice(0, 30))
        } else if (det.type === 'shape' || det.type === 'orb') {
          setLiveObjectLogs(prev => [logItem, ...prev].slice(0, 20))
          setSessionObjectSnapshots(prev => [det, ...prev].slice(0, 30))
        }
      }
    }
    window.addEventListener('detection', handleWsAlert)
    return () => window.removeEventListener('detection', handleWsAlert)
  }, [activeIndicators])

  // Clock timer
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

  const toggleIndicator = (ind) => {
    setActiveIndicators(prev => {
      const updated = { ...prev, [ind]: !prev[ind] };
      // Dynamically switch active panels/sidebars to match selection if possible
      if (ind === 'human') {
        if (updated.human) {
          setTelemetryTab('human');
          setSnapshotSidebarTab('human');
        } else {
          setTelemetryTab('object');
          setSnapshotSidebarTab('object');
        }
      } else {
        const shapeKeys = ['circle', 'square', 'rectangle', 'triangle', 'pentagon', 'cube'];
        const isAnyShapeSelected = shapeKeys.some(k => updated[k]);
        if (isAnyShapeSelected) {
          setTelemetryTab('object');
          setSnapshotSidebarTab('object');
        } else if (updated.human) {
          setTelemetryTab('human');
          setSnapshotSidebarTab('human');
        }
      }
      return updated;
    })
  }

  const currentCameraObj = cameras.find(c => Number(c.id) === Number(selectedCam))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '25px' }} className="animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 className="gradient-text" style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.5px' }}>
            MIXTURE DETECTION PIPELINE
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '4px' }}>
            Simultaneous Human & Shape classification algorithms in a single frame.
          </p>
        </div>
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

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '25px' }}>
        {/* Stream & Live Controls Panel */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active Workstation Feed</label>
              <select value={selectedCam} onChange={e => setSelectedCam(e.target.value)}>
                {cameras.map(c => {
                  const isOccupied = c.status === 'connected' && c.stream_owner !== 'none' && c.stream_owner !== 'mixture';
                  const label = isOccupied ? `${c.name} (In Use - ${c.stream_owner === 'human' ? 'Human' : c.stream_owner === 'object' ? 'Object CV' : c.stream_owner === 'script' ? 'Custom Script' : 'Another Tab'})` : `${c.name} (${c.type.toUpperCase()})`;
                  return (
                    <option key={c.id} value={c.id} disabled={isOccupied}>{label}</option>
                  );
                })}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '10px', alignSelf: 'flex-end' }}>
              {!isStreaming ? (
                <button onClick={handleStartStream} className="gradient-btn" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px' }}>
                  <Play size={16} /> Start Stream
                </button>
              ) : (
                <button onClick={handleStopStream} className="gradient-btn" style={{ background: 'rgba(255, 8, 68, 0.1)', color: 'var(--danger)', border: '1px solid rgba(255, 8, 68, 0.25)', boxShadow: 'none', display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px' }}>
                  <Square size={16} /> Terminate
                </button>
              )}
            </div>
          </div>

          {/* DYNAMIC SELECTED CAMERA SPECIFICS DISPLAY */}
          {currentCameraObj && (
            <div style={{
              background: 'rgba(255, 255, 255, 0.03)',
              borderRadius: '8px',
              padding: '12px 16px',
              border: '1px solid var(--border-glass)',
              fontSize: '0.85rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Connection Type: </span>
                <strong style={{ color: 'var(--primary)', textTransform: 'uppercase' }}>{currentCameraObj.type}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Source Info: </span>
                <strong style={{ color: '#fff' }}>
                  {currentCameraObj.type === 'usb' ? `Local Web Video Port ${currentCameraObj.source}` : currentCameraObj.source}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Pipeline Status: </span>
                <span className={`badge ${currentCameraObj.status === 'connected' ? 'badge-connected' : 'badge-disconnected'}`}>
                  {currentCameraObj.status}
                </span>
              </div>
            </div>
          )}

          {/* AI toggler and indicator mixtures */}
          <div style={{
            background: 'rgba(7, 10, 19, 0.4)',
            border: '1px solid var(--border-glass)',
            borderRadius: '10px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700 }}>Identifier Mixture Settings</h4>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>Choose which tags or shapes to actively filter in live alerts</p>
              </div>
              <div>
                {isStreaming && (
                  !isDetecting ? (
                    <button onClick={() => handleToggleDetection(true)} className="gradient-btn" style={{ padding: '6px 14px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Sparkles size={12} /> Activate Mixture AI
                    </button>
                  ) : (
                    <button onClick={() => handleToggleDetection(false)} style={{ background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-glass)', padding: '6px 14px', borderRadius: '8px', fontSize: '0.8rem', cursor: 'pointer' }}>
                      Disable AI
                    </button>
                  )
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', margin: '4px 0 8px' }}>
              <button
                type="button"
                onClick={() => {
                  const updated = {};
                  Object.keys(activeIndicators).forEach(k => updated[k] = true);
                  setActiveIndicators(updated);
                  setTelemetryTab('human');
                  setSnapshotSidebarTab('human');
                }}
                style={{ background: 'rgba(0, 242, 254, 0.1)', color: 'var(--primary)', border: '1px solid rgba(0, 242, 254, 0.2)', padding: '4px 10px', borderRadius: '4px', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => {
                  const updated = {};
                  Object.keys(activeIndicators).forEach(k => updated[k] = false);
                  setActiveIndicators(updated);
                }}
                style={{ background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-muted)', border: '1px solid var(--border-glass)', padding: '4px 10px', borderRadius: '4px', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
              >
                Clear All
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '6px' }}>
              {Object.keys(activeIndicators).map(key => (
                <button
                  key={key}
                  onClick={() => toggleIndicator(key)}
                  style={{
                    background: activeIndicators[key] ? 'rgba(0, 242, 254, 0.15)' : 'rgba(255,255,255,0.02)',
                    color: activeIndicators[key] ? 'var(--primary)' : 'var(--text-muted)',
                    border: activeIndicators[key] ? '1px solid var(--primary)' : '1px solid var(--border-glass)',
                    borderRadius: '50px',
                    padding: '6px 12px',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                    textTransform: 'uppercase',
                    fontWeight: 600
                  }}
                >
                  {key}
                </button>
              ))}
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
                  alt="Active Dual Camera Feed" 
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
                  {currentCameraObj && (currentCameraObj.source?.startsWith('http') || currentCameraObj.name?.toLowerCase().includes('mobile')) && (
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
                DUAL DETECTION PIPELINE ACTIVE
              </div>
            )}

            {disconnectNotice && (
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(7, 10, 19, 0.95)', display: 'flex', flexDirection: 'column', alignItems: 'center', textalign: 'center', justifyContent: 'center', padding: '20px', zIndex: 10 }}>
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
            <span>Active Indicators Triggered</span>
            <button 
              onClick={() => {
                setIsFullscreenMode(true);
                setLiveHumanLogs([]);
                setLiveObjectLogs([]);
                setSessionHumanSnapshots([]);
                setSessionObjectSnapshots([]);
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

        {/* Telemetry & Snapshot Logs Sidebars */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
          
          {/* Live Telemetry Info Panel */}
          <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.5px' }}>LIVE TELEMETRY PANEL</span>
            </div>

            {/* Switch buttons side by side */}
            <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
              <button 
                onClick={() => setTelemetryTab('human')}
                style={{
                  flex: 1,
                  background: telemetryTab === 'human' ? 'rgba(0, 242, 254, 0.15)' : 'transparent',
                  color: telemetryTab === 'human' ? 'var(--primary)' : 'var(--text-muted)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 0',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: '0.2s'
                }}
              >
                Human Information
              </button>
              <button 
                onClick={() => setTelemetryTab('object')}
                style={{
                  flex: 1,
                  background: telemetryTab === 'object' ? 'rgba(0, 242, 254, 0.15)' : 'transparent',
                  color: telemetryTab === 'object' ? 'var(--primary)' : 'var(--text-muted)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 0',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: '0.2s'
                }}
              >
                Object Information
              </button>
            </div>

            <div style={{
              height: '140px',
              background: 'rgba(0, 0, 0, 0.4)',
              borderRadius: '8px',
              padding: '10px',
              fontSize: '0.8rem',
              overflowY: 'auto',
              fontFamily: 'monospace',
              color: 'var(--success)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}>
              {telemetryTab === 'human' ? (
                liveHumanLogs.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', marginTop: '40px' }}>Waiting for Human signals...</div>
                ) : (
                  liveHumanLogs.map((log, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>&gt; {log.text}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                    </div>
                  ))
                )
              ) : (
                liveObjectLogs.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', marginTop: '40px' }}>Waiting for Object shapes...</div>
                ) : (
                  liveObjectLogs.map((log, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>&gt; {log.text}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                    </div>
                  ))
                )
              )}
            </div>
          </div>

          {/* Saved Snapshots Sidebar Panel (Current Stream) */}
          <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>SESSION SNAPSHOTS</span>
            </div>

            {/* Sidebar toggle buttons for snapshots */}
            <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
              <button 
                onClick={() => setSnapshotSidebarTab('human')}
                style={{
                  flex: 1,
                  background: snapshotSidebarTab === 'human' ? 'rgba(0, 242, 254, 0.1)' : 'transparent',
                  color: snapshotSidebarTab === 'human' ? 'var(--primary)' : 'var(--text-muted)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 0',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Human Snapshots
              </button>
              <button 
                onClick={() => setSnapshotSidebarTab('object')}
                style={{
                  flex: 1,
                  background: snapshotSidebarTab === 'object' ? 'rgba(0, 242, 254, 0.1)' : 'transparent',
                  color: snapshotSidebarTab === 'object' ? 'var(--primary)' : 'var(--text-muted)',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 0',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Object Snapshots
              </button>
            </div>

            <div style={{ maxHeight: '250px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {snapshotSidebarTab === 'human' ? (
                sessionHumanSnapshots.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: '20px' }}>No session human snapshots.</div>
                ) : (
                  sessionHumanSnapshots.map((shot, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '6px', borderRadius: '6px', border: '1px solid var(--border-glass)' }}>
                      <img src={shot.screenshot} alt="Human Capture" style={{ width: '60px', height: '45px', objectFit: 'cover', borderRadius: '4px' }} />
                      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{shot.details.toUpperCase()}</span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{new Date(shot.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))
                )
              ) : (
                sessionObjectSnapshots.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: '20px' }}>No session object snapshots.</div>
                ) : (
                  sessionObjectSnapshots.map((shot, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '10px', background: 'rgba(255,255,255,0.02)', padding: '6px', borderRadius: '6px', border: '1px solid var(--border-glass)' }}>
                      <img src={shot.screenshot} alt="Object Capture" style={{ width: '60px', height: '45px', objectFit: 'cover', borderRadius: '4px' }} />
                      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{shot.details.toUpperCase()}</span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{new Date(shot.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))
                )
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Global / Historical Telemetry Snapshot Log */}
      <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Telemetry Snapshot Log</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', maxHeight: '380px', overflowY: 'auto' }}>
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
                    <span style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '50px', background: log.detection_type === 'human' ? 'rgba(0, 255, 135, 0.1)' : 'rgba(0, 242, 254, 0.1)', color: log.detection_type === 'human' ? 'var(--success)' : 'var(--primary)', border: '1px solid' }}>
                      {log.appearance_type.replace('_', ' ').toUpperCase()} ({log.detection_type.toUpperCase()})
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

      {/* Full Screen Live Detection Portal */}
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
                <span style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.5px' }}>LIVE MIXTURE SIGNAL TELEMETRY</span>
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

              {/* Toggle panels in fullscreen mode */}
              <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '2px', borderRadius: '6px', border: '1px solid var(--border-glass)' }}>
                <button onClick={() => setTelemetryTab('human')} style={{ flex: 1, background: telemetryTab === 'human' ? 'rgba(0,242,254,0.1)' : 'transparent', color: telemetryTab === 'human' ? 'var(--primary)' : '#fff', border: 'none', padding: '4px 0', fontSize: '0.75rem', borderRadius: '4px', cursor: 'pointer' }}>Human Info</button>
                <button onClick={() => setTelemetryTab('object')} style={{ flex: 1, background: telemetryTab === 'object' ? 'rgba(0,242,254,0.1)' : 'transparent', color: telemetryTab === 'object' ? 'var(--primary)' : '#fff', border: 'none', padding: '4px 0', fontSize: '0.75rem', borderRadius: '4px', cursor: 'pointer' }}>Object Info</button>
              </div>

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
                gap: '4px'
              }}>
                {telemetryTab === 'human' ? (
                  liveHumanLogs.length === 0 ? (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '25px' }}>Waiting for signals...</div>
                  ) : (
                    liveHumanLogs.map((log, i) => <div key={i}>&gt; {log.text} ({log.time})</div>)
                  )
                ) : (
                  liveObjectLogs.length === 0 ? (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '25px' }}>Waiting for signals...</div>
                  ) : (
                    liveObjectLogs.map((log, i) => <div key={i}>&gt; {log.text} ({log.time})</div>)
                  )
                )}
              </div>
            </div>

            {/* Video Feed viewport */}
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000', position: 'relative' }}>
              {isStreaming ? (
                <>
                  <img 
                    src={`/api/cameras/${selectedCam}/stream?t=${Date.now()}`}
                    alt="Fullscreen Feed" 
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
                    {currentCameraObj && (currentCameraObj.source?.startsWith('http') || currentCameraObj.name?.toLowerCase().includes('mobile')) && (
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

            {/* Close / Action controls bar at the bottom */}
            <div style={{
              position: 'absolute',
              bottom: '25px',
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              gap: '15px',
              zIndex: 10
            }}>
              <button 
                onClick={() => setIsSidepanelOpen(!isSidepanelOpen)}
                style={{
                  background: 'rgba(7, 10, 19, 0.9)',
                  color: '#fff',
                  border: '1px solid var(--border-glass)',
                  padding: '10px 20px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  backdropFilter: 'blur(10px)'
                }}
              >
                <Image size={16} /> {isSidepanelOpen ? 'Hide Snapshots' : 'Show Snapshots'}
              </button>
              <button 
                onClick={() => setIsFullscreenMode(false)}
                style={{
                  background: 'var(--danger)',
                  color: '#fff',
                  border: 'none',
                  padding: '10px 25px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  boxShadow: '0 4px 15px rgba(255, 8, 68, 0.3)'
                }}
              >
                Exit Fullscreen
              </button>
            </div>
          </div>

          {/* Right Snapshots Sidepanel in Fullscreen */}
          {isSidepanelOpen && (
            <div style={{
              width: '320px',
              background: 'rgba(7, 10, 19, 0.95)',
              borderLeft: '1px solid var(--border-glass)',
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              zIndex: 10,
              backdropFilter: 'blur(20px)'
            }}>
              <div style={{ padding: '25px 20px', borderBottom: '1px solid var(--border-glass)' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, letterSpacing: '0.5px' }}>STREAM CAPTURES</h4>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Real-time verified snapshots</p>
                
                {/* Toggles */}
                <div style={{ display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '2px', borderRadius: '6px', border: '1px solid var(--border-glass)', marginTop: '12px' }}>
                  <button onClick={() => setSnapshotSidebarTab('human')} style={{ flex: 1, background: snapshotSidebarTab === 'human' ? 'rgba(0,242,254,0.1)' : 'transparent', color: snapshotSidebarTab === 'human' ? 'var(--primary)' : '#fff', border: 'none', padding: '4px 0', fontSize: '0.7rem', borderRadius: '4px', cursor: 'pointer' }}>Human</button>
                  <button onClick={() => setSnapshotSidebarTab('object')} style={{ flex: 1, background: snapshotSidebarTab === 'object' ? 'rgba(0,242,254,0.1)' : 'transparent', color: snapshotSidebarTab === 'object' ? 'var(--primary)' : '#fff', border: 'none', padding: '4px 0', fontSize: '0.7rem', borderRadius: '4px', cursor: 'pointer' }}>Object</button>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {snapshotSidebarTab === 'human' ? (
                  sessionHumanSnapshots.length === 0 ? (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '50px', fontSize: '0.85rem' }}>No snapshots yet</div>
                  ) : (
                    sessionHumanSnapshots.map((shot, idx) => (
                      <div key={idx} className="glass-panel" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <img src={shot.screenshot} alt="Captured Event" style={{ width: '100%', height: '140px', objectFit: 'cover', borderRadius: '6px' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{shot.details.replace(/_/g, ' ').toUpperCase()}</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{new Date(shot.timestamp).toLocaleTimeString()}</span>
                        </div>
                      </div>
                    ))
                  )
                ) : (
                  sessionObjectSnapshots.length === 0 ? (
                    <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '50px', fontSize: '0.85rem' }}>No snapshots yet</div>
                  ) : (
                    sessionObjectSnapshots.map((shot, idx) => (
                      <div key={idx} className="glass-panel" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <img src={shot.screenshot} alt="Captured Event" style={{ width: '100%', height: '140px', objectFit: 'cover', borderRadius: '6px' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{shot.details.toUpperCase()}</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{new Date(shot.timestamp).toLocaleTimeString()}</span>
                        </div>
                      </div>
                    ))
                  )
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

export default MixtureDetection
