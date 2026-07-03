import React, { useState, useEffect } from 'react'
import { Cpu, Gauge, Sliders, Settings2, RefreshCw, BarChart2 } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts'

function ControlTower({ user, active }) {
  const [cameras, setCameras] = useState([])
  const [selectedCam, setSelectedCam] = useState('')
  const [activeWorker, setActiveWorker] = useState(null)
  
  // Real-time telemetry metrics
  const [telemetry, setTelemetry] = useState({
    fps: 0,
    latency: 0,
    throughput: 0,
    buffer_depth: 0,
    quality: 70
  })

  // History tracking for charts
  const [metricHistory, setMetricHistory] = useState([])

  // Pipeline adjustment fields
  const [quality, setQuality] = useState(70)
  const [bufferSize, setBufferSize] = useState(15)
  const [loading, setLoading] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')

  // Watch for active tab switch
  useEffect(() => {
    if (active) {
      fetchCameras()
    }
  }, [active])

  // Listen to camera status changes or registry events to keep in sync
  useEffect(() => {
    fetchCameras()
    
    const handleWsStatusUpdate = () => {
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

  // Dynamic status/telemetry reset on select or status update
  useEffect(() => {
    const activeCamObj = cameras.find(c => String(c.id) === String(selectedCam))
    if (!activeCamObj || activeCamObj.status !== 'connected') {
      setTelemetry({
        fps: 0,
        latency: 0,
        throughput: 0,
        buffer_depth: 0,
        quality: 70
      })
      setMetricHistory([])
    }
  }, [selectedCam, cameras])

  // Listen to WebSocket broadcasts for telemetry events
  useEffect(() => {
    const handleWsTelemetry = (e) => {
      const msg = e.detail
      if (msg && msg.event === 'telemetry' && String(msg.camera_id) === String(selectedCam)) {
        // Only set telemetry if the camera is actually reported as connected in the local list
        const activeCamObj = cameras.find(c => String(c.id) === String(selectedCam))
        if (activeCamObj && activeCamObj.status === 'connected') {
          setTelemetry({
            fps: msg.fps,
            latency: msg.latency,
            throughput: msg.throughput,
            buffer_depth: msg.buffer_depth,
            quality: msg.quality
          })
          
          setMetricHistory(prev => {
            const newHistory = [...prev, {
              time: new Date().toLocaleTimeString().slice(-8),
              latency: msg.latency,
              fps: msg.fps,
              throughput: msg.throughput
            }]
            // Keep last 30 data points
            return newHistory.slice(-30)
          })
        }
      }
    }

    // Custom browser event mapping from App.jsx ws listener
    window.addEventListener('telemetry_update', handleWsTelemetry)
    return () => window.removeEventListener('telemetry_update', handleWsTelemetry)
  }, [selectedCam, cameras])

  const fetchCameras = async () => {
    try {
      const res = await fetch('/api/cameras', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setCameras(data)
        const activeOnes = data.filter(c => c.status === 'connected')
        if (activeOnes.length > 0) {
          setSelectedCam(activeOnes[0].id)
        } else if (data.length > 0) {
          setSelectedCam(data[0].id)
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleApplyParams = async (e) => {
    e.preventDefault()
    setLoading(true)
    setSuccessMsg('')
    try {
      const res = await fetch(`/api/cameras/${selectedCam}/params`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({ quality: parseInt(quality), buffer_size: parseInt(bufferSize) })
      })
      if (res.ok) {
        setSuccessMsg('Pipeline parameters updated successfully!')
      } else {
        setSuccessMsg('Failed to update: stream may be offline.')
      }
    } catch (err) {
      setSuccessMsg('Network error.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>ORCHESTRATION CONTROL TOWER</h1>
          <p style={{ color: 'var(--text-muted)' }}>Monitor and tune streaming pipeline compression, ring buffer depth, and latencies.</p>
        </div>
        <button onClick={fetchCameras} className="nav-link" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', padding: '10px 16px', display: 'flex', gap: '8px' }}>
          <RefreshCw size={16} />
          <span>Reload Streams</span>
        </button>
      </div>

      {/* Selector banner */}
      <div className="glass-panel" style={{ padding: '15px 25px', display: 'flex', alignItems: 'center', gap: '15px' }}>
        <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}>Active Stream Node:</span>
        <select value={selectedCam} onChange={e => {
          setSelectedCam(e.target.value)
          setMetricHistory([])
        }} style={{ padding: '8px 14px' }}>
          {cameras.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.status.toUpperCase()})</option>
          ))}
        </select>
      </div>

      {/* Grid: Telemetry Gauges */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
        <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
          <Gauge size={24} style={{ color: 'var(--primary)', marginBottom: '10px' }} />
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>PIPELINE LATENCY</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>{telemetry.latency} <span style={{ fontSize: '0.9rem', fontWeight: 400 }}>ms</span></div>
        </div>

        <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
          <Cpu size={24} style={{ color: 'var(--success)', marginBottom: '10px' }} />
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>PROCESSED FRAME RATE</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>{telemetry.fps} <span style={{ fontSize: '0.9rem', fontWeight: 400 }}>FPS</span></div>
        </div>

        <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
          <Sliders size={24} style={{ color: 'var(--accent)', marginBottom: '10px' }} />
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>NETWORK THROUGHPUT</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>{telemetry.throughput} <span style={{ fontSize: '0.9rem', fontWeight: 400 }}>Kbps</span></div>
        </div>

        <div className="glass-panel" style={{ padding: '20px', textAlign: 'center' }}>
          <Settings2 size={24} style={{ color: 'var(--secondary)', marginBottom: '10px' }} />
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>RING BUFFER DEPTH</div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '8px' }}>{telemetry.buffer_depth} <span style={{ fontSize: '0.9rem', fontWeight: 400 }}>frames</span></div>
        </div>
      </div>

      {/* Diagnostics charts and Tuning forms */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '30px' }}>
        
        {/* Latency History Chart */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarChart2 size={18} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Real-Time Inference Latency Log (ms)</h3>
          </div>
          <div style={{ height: '230px', width: '100%' }}>
            {metricHistory.length === 0 ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Waiting for streaming data to build latency logs...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={metricHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="time" stroke="var(--text-muted)" fontSize={8} tickLine={false} />
                  <YAxis stroke="var(--text-muted)" fontSize={10} tickLine={false} />
                  <Tooltip 
                    contentStyle={{ background: '#0b0f19', borderColor: 'var(--border-glass)', borderRadius: '8px' }} 
                    itemStyle={{ color: '#fff' }}
                  />
                  <Area type="monotone" dataKey="latency" stroke="var(--primary)" fill="rgba(0, 242, 254, 0.1)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Dynamic Parameter Tuning Form */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Adaptive Compression & Buffer Tuning</h3>
          
          <form onSubmit={handleApplyParams} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>JPEG Streaming Quality</span>
                <span style={{ color: 'var(--primary)', fontWeight: 'bold' }}>{quality}%</span>
              </div>
              <input 
                type="range" 
                min="10" 
                max="95" 
                value={quality}
                onChange={e => setQuality(e.target.value)}
                style={{ width: '100%', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Lower qualities save network bandwidth but reduce AI inference accuracy.</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Ring Buffer Capacity</span>
                <span style={{ color: 'var(--secondary)', fontWeight: 'bold' }}>{bufferSize} frames</span>
              </div>
              <input 
                type="range" 
                min="2" 
                max="50" 
                value={bufferSize}
                onChange={e => setBufferSize(e.target.value)}
                style={{ width: '100%', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Discards older frames when full to guarantee 0-latency live streaming.</span>
            </div>

            {successMsg && (
              <div style={{ color: 'var(--primary)', fontSize: '0.85rem', padding: '10px', background: 'rgba(0, 242, 254, 0.08)', borderRadius: '6px', border: '1px solid rgba(0, 242, 254, 0.2)' }}>
                {successMsg}
              </div>
            )}

            <button type="submit" className="gradient-btn" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }} disabled={loading}>
              <span>Apply Calibration Parameters</span>
            </button>

          </form>
        </div>

      </div>
    </div>
  )
}

export default ControlTower
