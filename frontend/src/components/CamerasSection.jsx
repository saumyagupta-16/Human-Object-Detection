import React, { useState, useEffect } from 'react'
import { Video, Plus, Trash2, ShieldAlert, CheckCircle2, AlertTriangle, Search } from 'lucide-react'

function CamerasSection({ user, setActiveTab }) {
  const [cameras, setCameras] = useState([])
  const [scannedCameras, setScannedCameras] = useState([])
  const [scanning, setScanning] = useState(false)
  
  // Add camera fields
  const [name, setName] = useState('')
  const [type, setType] = useState('usb')
  const [source, setSource] = useState('0')
  const [errorMsg, setErrorMsg] = useState('')

  // Advanced section states
  const [activeTabLocal, setActiveTabLocal] = useState('usb') // 'usb' or 'network'
  const [selectedProtocol, setSelectedProtocol] = useState('rtsp')
  const [useBuilder, setUseBuilder] = useState(true)

  // Builder individual fields
  const [ipAddress, setIpAddress] = useState('')
  const [port, setPort] = useState('554')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [streamPath, setStreamPath] = useState('live')

  // Port defaults mapping
  const protocolPortDefaults = {
    rtsp: '554',
    rtmp: '1935',
    srt: '9710',
    webrtc: '8554',
    http: '80',
    gige: '3956',
    usb3: '0',
    onvif: '80',
    mqtt: '1883'
  }

  // Update default port when protocol changes
  const handleProtocolChange = (proto) => {
    setSelectedProtocol(proto)
    setPort(protocolPortDefaults[proto] || '')
    // Default paths
    if (proto === 'rtsp') setStreamPath('live')
    else if (proto === 'rtmp') setStreamPath('live/stream')
    else if (proto === 'webrtc') setStreamPath('stream')
    else if (proto === 'http') setStreamPath('mjpeg')
    else setStreamPath('')
  }

  // Get preview or constructed source URL
  const getConstructedSource = () => {
    if (activeTabLocal === 'usb') {
      return source || '0'
    }

    if (!useBuilder) {
      return source
    }

    const host = ipAddress || '192.168.1.50'
    const portStr = port ? `:${port}` : ''
    const pathStr = streamPath ? (streamPath.startsWith('/') ? streamPath : `/${streamPath}`) : ''
    const authStr = (username || password) ? `${username}:${password}@` : ''

    switch (selectedProtocol) {
      case 'rtsp':
        return `rtsp://${authStr}${host}${portStr}${pathStr}`
      case 'rtmp':
        return `rtmp://${authStr}${host}${portStr}${pathStr}`
      case 'srt':
        return `srt://${host}${portStr}`
      case 'webrtc':
        return `webrtc://${host}${portStr}${pathStr}`
      case 'http':
        return `http://${host}${portStr}${pathStr}`
      case 'gige':
        return `gige://${host}`
      case 'usb3':
        return `usb3://${port || '0'}`
      case 'onvif':
        return `onvif://${authStr}${host}${portStr}`
      case 'mqtt':
        return `mqtt://${host}${portStr}`
      default:
        return `${selectedProtocol}://${host}${portStr}${pathStr}`
    }
  }

  useEffect(() => {
    fetchCameras()
    
    // Listen for status updates in real-time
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
      if (res.status === 401) {
        // Token expired - global handler will log out
        if (window.__authFetch) window.__authFetch('/api/cameras')
        return
      }
      if (res.ok) {
        const data = await res.json()
        setCameras(data)
        // Auto-register built-in webcam (index 0) if no cameras exist yet
        if (data.length === 0 && user.role !== 'Operator') {
          await autoRegisterBuiltInWebcam()
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  const autoRegisterBuiltInWebcam = async () => {
    try {
      const res = await fetch('/api/cameras', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({
          name: 'Built-In Webcam',
          type: 'usb',
          source: '0'
        })
      })
      if (res.ok) {
        fetchCameras()
      }
    } catch (e) {
      console.error('Auto-register failed:', e)
    }
  }

  const handleToggleConnect = async (camId, isConnected) => {
    setErrorMsg('')
    try {
      const endpoint = isConnected ? `/api/cameras/${camId}/stop` : `/api/cameras/${camId}/start`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (!res.ok) {
        setErrorMsg('Failed to update camera stream status.')
      }
    } catch (e) {
      setErrorMsg('Connection error.')
    }
  }

  const scanLocalCameras = async () => {
    setScanning(true)
    setErrorMsg('')
    try {
      const res = await fetch('/api/cameras/scan', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.status === 401) {
        setErrorMsg('Session expired. Please log out and log back in.')
        if (window.__authFetch) window.__authFetch('/api/cameras/scan')
        return
      }
      if (res.ok) {
        const data = await res.json()
        if (data.length === 0) {
          setErrorMsg('No webcams detected on indices 0-4. Your camera may be in use by another app, or try restarting the system.')
        } else {
          setScannedCameras(data)
          setErrorMsg('')
        }
      } else {
        let detail = `Scan failed (HTTP ${res.status})`
        try {
          const errJson = await res.json()
          if (errJson.detail) detail = errJson.detail
        } catch (_) {}
        setErrorMsg(detail)
      }
    } catch (e) {
      setErrorMsg('Network error: could not reach backend to scan cameras.')
    } finally {
      setScanning(false)
    }
  }

  const handleAddCamera = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    if (user.role === 'Operator') {
      setErrorMsg('Forbidden: Operators cannot add cameras.')
      return
    }

    try {
      const targetSource = getConstructedSource()
      const res = await fetch('/api/cameras', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({
          name,
          type: activeTabLocal === 'usb' ? 'usb' : selectedProtocol,
          source: targetSource
        })
      })
      if (res.status === 401) {
        setErrorMsg('Session expired. Please log out and log back in.')
        if (window.__authFetch) window.__authFetch('/api/cameras')
        return
      }
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || 'Failed to register camera')
      }
      setName('')
      setSource('0')
      fetchCameras()
    } catch (err) {
      setErrorMsg(err.message)
    }
  }

  const handleAddDiscovered = async (scannedCam) => {
    if (user.role === 'Operator') {
      setErrorMsg('Forbidden: Operators cannot add cameras.')
      return
    }
    
    try {
      const res = await fetch('/api/cameras', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({
          name: scannedCam.name,
          type: scannedCam.type,
          source: scannedCam.source
        })
      })
      if (res.ok) {
        fetchCameras()
        setScannedCameras(prev => prev.filter(c => c.source !== scannedCam.source))
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleDeleteCamera = async (id) => {
    if (user.role !== 'Admin') {
      setErrorMsg('Forbidden: Only Administrators can delete registered devices.')
      return
    }

    try {
      const res = await fetch(`/api/cameras/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        fetchCameras()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case 'connected':
        return (
          <span className="badge badge-connected">
            <CheckCircle2 size={12} /> Connected
          </span>
        )
      case 'error':
        return (
          <span className="badge badge-error">
            <ShieldAlert size={12} /> Stream Error
          </span>
        )
      default:
        return (
          <span className="badge badge-disconnected">
            <AlertTriangle size={12} /> Disconnected
          </span>
        )
    }
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div>
        <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>CAMERA REGISTRY</h1>
        <p style={{ color: 'var(--text-muted)' }}>Configure local USB devices and remote streaming feeds (RTSP/HTTP/Industrial Protocols).</p>
      </div>

      {/* Grid: Camera List & Add Form */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '30px' }}>
        
        {/* Device Registry list */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Registered Workstation Inputs</h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {cameras.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '30px' }}>
                No registered camera feeds found.
              </div>
            ) : (
              cameras.map(cam => (
                <div key={cam.id} style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px', background: 'rgba(7, 10, 19, 0.4)', borderRadius: '10px', border: '1px solid var(--border-glass)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: 'rgba(0, 242, 254, 0.1)', display: 'flex', alignItems: 'center', justifyValue: 'center', justifyContent: 'center' }}>
                        <Video size={18} style={{ color: 'var(--primary)' }} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>{cam.name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', wordBreak: 'break-all', maxWidth: '180px' }}>
                          Type: {cam.type.toUpperCase()} | Source: {cam.source}
                        </div>
                      </div>
                    </div>
                    <div>
                      {getStatusBadge(cam.status)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '10px' }}>
                    {cam.status === 'connected' && setActiveTab && (
                      <button
                        onClick={() => setActiveTab('mixture')}
                        style={{
                          padding: '6px 12px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          borderRadius: '6px',
                          cursor: 'pointer',
                          background: 'rgba(0, 255, 135, 0.1)',
                          color: 'var(--success)',
                          border: '1px solid rgba(0, 255, 135, 0.2)'
                        }}
                      >
                        Go to Stream
                      </button>
                    )}
                    <button 
                      onClick={() => handleToggleConnect(cam.id, cam.status === 'connected')}
                      style={{
                        padding: '6px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        borderRadius: '6px',
                        cursor: 'pointer',
                        background: cam.status === 'connected' ? 'rgba(255, 8, 68, 0.15)' : 'rgba(0, 242, 254, 0.15)',
                        color: cam.status === 'connected' ? 'var(--danger)' : 'var(--primary)',
                        border: cam.status === 'connected' ? '1px solid rgba(255, 8, 68, 0.25)' : '1px solid rgba(0, 242, 254, 0.25)'
                      }}
                    >
                      {cam.status === 'connected' ? 'Disconnect' : 'Connect'}
                    </button>
                    {user.role === 'Admin' && (
                      <button onClick={() => handleDeleteCamera(cam.id)} style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '5px' }}>
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Add camera & Scanning area */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
          
          {/* Add Camera Form */}
          <div className="glass-panel" style={{ padding: '25px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '20px' }}>Add Security Protocol Feed</h3>
            
            <form onSubmit={handleAddCamera} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Feed Name</label>
                <input 
                  type="text" 
                  placeholder="e.g. Workshop Entrance" 
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                  disabled={user.role === 'Operator'}
                />
              </div>

              {/* Selector Tabs */}
              <div style={{ display: 'flex', gap: '10px', background: 'rgba(7, 10, 19, 0.6)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-glass)' }}>
                <button
                  type="button"
                  onClick={() => setActiveTabLocal('usb')}
                  style={{
                    flex: 1,
                    padding: '8px',
                    borderRadius: '6px',
                    border: 'none',
                    background: activeTabLocal === 'usb' ? 'var(--primary)' : 'transparent',
                    color: activeTabLocal === 'usb' ? '#070a13' : 'var(--text-muted)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}
                >
                  Local USB Webcam
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTabLocal('network')}
                  style={{
                    flex: 1,
                    padding: '8px',
                    borderRadius: '6px',
                    border: 'none',
                    background: activeTabLocal === 'network' ? 'var(--primary)' : 'transparent',
                    color: activeTabLocal === 'network' ? '#070a13' : 'var(--text-muted)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}
                >
                  Other Options (Advanced)
                </button>
              </div>

              {/* USB webcam option */}
              {activeTabLocal === 'usb' && (
                <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Webcam Input Index</label>
                  <input 
                    type="text" 
                    placeholder="e.g. 0" 
                    value={source}
                    onChange={e => setSource(e.target.value)}
                    required
                    disabled={user.role === 'Operator'}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Typically 0 for internal camera, or 1, 2 for external USB webcams.</span>
                </div>
              )}

              {/* Network / Advanced options */}
              {activeTabLocal === 'network' && (
                <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {/* Protocol Selector */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Choose Camera Network Protocol</label>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', background: 'rgba(0, 0, 0, 0.2)', padding: '12px', borderRadius: '10px', border: '1px solid var(--border-glass)' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 700, marginBottom: '6px', letterSpacing: '0.05em' }}>VIDEO STREAMING PROTOCOLS</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {[
                            { id: 'rtsp', name: 'RTSP (Real-Time)', desc: 'Absolute industry standard for AI object detection (low latency).' },
                            { id: 'rtmp', name: 'RTMP (Messaging)', desc: 'Legacy streaming protocol for cloud media servers/YouTube.' },
                            { id: 'srt', name: 'SRT (Secure Transport)', desc: 'Secure high-quality video streaming over unstable connections.' },
                            { id: 'webrtc', name: 'WebRTC (Ultra-low)', desc: 'Browser-focused sub-second latency streaming.' },
                            { id: 'http', name: 'HTTP / HTTPS (MJPEG)', desc: 'Sequence of JPEG frames. Simple for AI scripts.' }
                          ].map(proto => (
                            <button
                              key={proto.id}
                              type="button"
                              title={proto.desc}
                              onClick={() => handleProtocolChange(proto.id)}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid',
                                borderColor: selectedProtocol === proto.id ? 'var(--primary)' : 'var(--border-glass)',
                                background: selectedProtocol === proto.id ? 'rgba(0, 242, 254, 0.1)' : 'transparent',
                                color: selectedProtocol === proto.id ? 'var(--primary)' : 'var(--text-muted)',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: 600
                              }}
                            >
                              {proto.name.split(' ')[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 700, marginBottom: '6px', letterSpacing: '0.05em' }}>HARDWARE INTERFACING (MACHINE VISION)</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {[
                            { id: 'gige', name: 'GigE Vision', desc: 'Industrial machine vision standard over Ethernet cables.' },
                            { id: 'usb3', name: 'USB3 Vision', desc: 'Short-distance high-bandwidth standard via USB 3.0.' }
                          ].map(proto => (
                            <button
                              key={proto.id}
                              type="button"
                              title={proto.desc}
                              onClick={() => handleProtocolChange(proto.id)}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid',
                                borderColor: selectedProtocol === proto.id ? 'var(--primary)' : 'var(--border-glass)',
                                background: selectedProtocol === proto.id ? 'rgba(0, 242, 254, 0.1)' : 'transparent',
                                color: selectedProtocol === proto.id ? 'var(--primary)' : 'var(--text-muted)',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: 600
                              }}
                            >
                              {proto.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 700, marginBottom: '6px', letterSpacing: '0.05em' }}>INDUSTRY INTEGRATION STANDARDS</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {[
                            { id: 'onvif', name: 'ONVIF (Commercial)', desc: 'Universal security brand standard for discovery & stream pulling.' },
                            { id: 'mqtt', name: 'MQTT (Text Alerts)', desc: 'Lightweight IoT alerts for Edge AI automation.' }
                          ].map(proto => (
                            <button
                              key={proto.id}
                              type="button"
                              title={proto.desc}
                              onClick={() => handleProtocolChange(proto.id)}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid',
                                borderColor: selectedProtocol === proto.id ? 'var(--primary)' : 'var(--border-glass)',
                                background: selectedProtocol === proto.id ? 'rgba(0, 242, 254, 0.1)' : 'transparent',
                                color: selectedProtocol === proto.id ? 'var(--primary)' : 'var(--text-muted)',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: 600
                              }}
                            >
                              {proto.name.split(' ')[0]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 1. Core Connection Information */}
                  <div style={{ background: 'rgba(0, 0, 0, 0.15)', padding: '16px', borderRadius: '10px', border: '1px solid var(--border-glass)', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff' }}>1. Core Connection Information</span>
                      <button
                        type="button"
                        onClick={() => setUseBuilder(!useBuilder)}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}
                      >
                        {useBuilder ? 'Use Custom URL String' : 'Use Connection Builder'}
                      </button>
                    </div>

                    {!useBuilder ? (
                      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Connection URL</label>
                        <input 
                          type="text" 
                          placeholder={`${selectedProtocol}://192.168.1.50/live`} 
                          value={source}
                          onChange={e => setSource(e.target.value)}
                          required
                          disabled={user.role === 'Operator'}
                        />
                      </div>
                    ) : (
                      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Camera IP Address</label>
                            <input 
                              type="text" 
                              placeholder="e.g. 192.168.1.50" 
                              value={ipAddress}
                              onChange={e => setIpAddress(e.target.value)}
                              required={useBuilder}
                              disabled={user.role === 'Operator'}
                            />
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Port</label>
                            <input 
                              type="text" 
                              placeholder={protocolPortDefaults[selectedProtocol] || '554'} 
                              value={port}
                              onChange={e => setPort(e.target.value)}
                              disabled={user.role === 'Operator'}
                            />
                          </div>
                        </div>

                        {['rtsp', 'rtmp', 'onvif'].includes(selectedProtocol) && (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Username (Optional)</label>
                              <input 
                                type="text" 
                                placeholder="username" 
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                                disabled={user.role === 'Operator'}
                              />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Password (Optional)</label>
                              <input 
                                type="password" 
                                placeholder="password" 
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                disabled={user.role === 'Operator'}
                              />
                            </div>
                          </div>
                        )}

                        {!['srt', 'gige', 'usb3', 'mqtt'].includes(selectedProtocol) && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Stream Path (Stream Name)</label>
                            <input 
                              type="text" 
                              placeholder="e.g. live/ch0 or h264Preview_01_main" 
                              value={streamPath}
                              onChange={e => setStreamPath(e.target.value)}
                              disabled={user.role === 'Operator'}
                            />
                          </div>
                        )}

                        {/* Constructed URL Preview */}
                        <div style={{ padding: '8px 12px', background: 'rgba(7, 10, 19, 0.7)', borderRadius: '6px', border: '1px solid var(--border-glass)', fontSize: '0.75rem' }}>
                          <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Constructed Target URL: </span>
                          <span style={{ color: 'var(--primary)', fontFamily: 'monospace', wordBreak: 'break-all' }}>{getConstructedSource()}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. Camera Configuration & Network Info */}
                  <div style={{ background: 'rgba(251, 194, 235, 0.04)', padding: '16px', borderRadius: '10px', border: '1px solid rgba(251, 194, 235, 0.15)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--warning)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <AlertTriangle size={14} />
                      <span>2. Camera Configuration & Network Info</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                      <p><strong>• RTSP Activation:</strong> Ensure network video streaming is enabled in the camera's local web panel (some vendors disable it by default).</p>
                      <p><strong>• Codec Compatibility:</strong> Verify your camera outputs H.264 stream. Newer H.265 streams are supported depending on host decode capabilities.</p>
                      <p><strong>• Network Subnet:</strong> Server and camera must occupy the same local subnet to directly communicate. If in cloud, configure Port Forwarding (e.g. Port 554) on your router.</p>
                      <p><strong>• Authentication:</strong> Ensure matching Basic/Digest security authentication credentials between camera and server connection settings.</p>
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div style={{ color: 'var(--danger)', fontSize: '0.85rem', padding: '10px', background: 'rgba(255, 8, 68, 0.08)', borderRadius: '6px', border: '1px solid rgba(255, 8, 68, 0.2)' }}>
                  {errorMsg}
                </div>
              )}

              <button type="submit" className="gradient-btn" style={{ width: '100%', marginTop: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} disabled={user.role === 'Operator'}>
                <Plus size={18} />
                <span>Establish Connection</span>
              </button>
            </form>
          </div>

          {/* Autodetect / Scan section */}
          <div className="glass-panel" style={{ padding: '25px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Auto-Detect Local Cameras</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Probes standard hardware indices (built-in laptop webcams).</p>
              </div>
              <button 
                onClick={scanLocalCameras} 
                disabled={scanning}
                className="nav-link" 
                style={{ background: 'rgba(0, 242, 254, 0.1)', color: 'var(--primary)', border: '1px solid rgba(0, 242, 254, 0.2)', padding: '8px 12px', display: 'flex', gap: '6px' }}
              >
                <Search size={14} />
                <span>{scanning ? 'Scanning...' : 'Scan'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {scannedCameras.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '10px' }}>
                  {scanning ? 'Running hardware probes...' : 'No newly discovered laptop cameras. Click scan to search.'}
                </div>
              ) : (
                scannedCameras.map((scanCam, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px', background: 'rgba(0, 255, 135, 0.05)', border: '1px solid rgba(0, 255, 135, 0.15)', borderRadius: '8px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{scanCam.name}</span>
                    <button 
                      onClick={() => handleAddDiscovered(scanCam)}
                      style={{ background: 'var(--success)', color: '#070a13', border: 'none', borderRadius: '4px', padding: '4px 10px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                      disabled={user.role === 'Operator'}
                    >
                      Add Registry
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  )
}

export default CamerasSection
