import React, { useState, useEffect } from 'react'
import { Link2, Users, RefreshCw, Clock, ArrowRight, Video } from 'lucide-react'

function ReIDSection({ user }) {
  const [tracks, setTracks] = useState([])
  const [loading, setLoading] = useState(false)
  const [reidTransitions, setReidTransitions] = useState([])

  useEffect(() => {
    fetchTracks()
    const interval = setInterval(fetchTracks, 2000) // Poll every 2 seconds
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    // Listen to real-time Re-ID transitions from WebSocket
    const handleReidTransition = (e) => {
      if (e && e.detail) {
        const trans = e.detail
        if (trans.event === 'reid_transition') {
          setReidTransitions(prev => [trans, ...prev].slice(0, 30))
        }
      }
    }
    // Listen to WebSocket events forwarded to window
    const handleWsMessage = (e) => {
      const msg = e.detail
      if (msg && msg.event === 'reid_transition') {
        setReidTransitions(prev => [msg, ...prev].slice(0, 30))
      }
    }
    window.addEventListener('detection', handleWsMessage)
    return () => window.removeEventListener('detection', handleWsMessage)
  }, [])

  const fetchTracks = async () => {
    try {
      const res = await fetch('/api/analytics/reid/tracks', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        const data = await res.json()
        setTracks(data)
      }
    } catch (e) {
      console.error(e)
    }
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div>
        <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>MULTI-CAMERA RE-IDENTIFICATION</h1>
        <p style={{ color: 'var(--text-muted)' }}>Track people and objects across non-overlapping camera feeds in real-time using deep correlation embeddings.</p>
      </div>

      {/* Overview stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
        <div className="glass-panel" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '15px' }}>
          <div style={{ padding: '12px', background: 'rgba(0, 242, 254, 0.1)', color: 'var(--primary)', borderRadius: '12px' }}>
            <Users size={24} />
          </div>
          <div>
            <h4 style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase' }}>Active Global Tracks</h4>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: '2px 0 0 0' }}>{tracks.length}</h2>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '15px' }}>
          <div style={{ padding: '12px', background: 'rgba(0, 255, 135, 0.1)', color: 'var(--success)', borderRadius: '12px' }}>
            <Link2 size={24} />
          </div>
          <div>
            <h4 style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase' }}>Cross-Camera Links</h4>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 700, margin: '2px 0 0 0' }}>
              {tracks.filter(t => t.history.length > 1).length}
            </h2>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '30px' }}>
        {/* Left: Active Global Tracks List */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Personnel Track Registry</h3>
            <button onClick={fetchTracks} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          {tracks.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Users size={40} style={{ marginBottom: '12px', opacity: 0.5 }} />
              <p>No active personnel or objects tracked in the last 30 seconds.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {tracks.map(track => {
                const age = Math.round(Date.now() / 1000 - track.last_seen_time)
                return (
                  <div key={track.global_id} style={{
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid var(--border-glass)',
                    borderRadius: '12px',
                    padding: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ background: 'var(--primary)', color: '#070a13', fontWeight: 700, padding: '3px 8px', borderRadius: '6px', fontSize: '0.8rem' }}>
                          ID {track.global_id}
                        </span>
                        <span style={{ fontSize: '0.9rem', color: '#fff', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <Video size={14} style={{ color: 'var(--primary)' }} />
                          Current Location: {track.last_seen_camera_name}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} /> Seen {age < 1 ? 'Just now' : `${age}s ago`}
                      </span>
                    </div>

                    {/* Timeline History */}
                    <div>
                      <h5 style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px' }}>Spatiotemporal Pathway</h5>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {track.history.map((h, idx) => (
                          <React.Fragment key={idx}>
                            <div style={{
                              background: 'rgba(255,255,255,0.04)',
                              border: '1px solid var(--border-glass)',
                              padding: '6px 12px',
                              borderRadius: '8px',
                              fontSize: '0.8rem',
                              display: 'flex',
                              flexDirection: 'column'
                            }}>
                              <span style={{ fontWeight: 600, color: '#fff' }}>{h.camera_name}</span>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{new Date(h.timestamp * 1000).toLocaleTimeString()}</span>
                            </div>
                            {idx < track.history.length - 1 && (
                              <ArrowRight size={14} style={{ color: 'var(--primary)' }} />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Live Transition Stream */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px', height: 'fit-content' }}>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Real-Time Handovers</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto' }}>
            {reidTransitions.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Waiting for cross-camera handovers...
              </div>
            ) : (
              reidTransitions.map((t, idx) => (
                <div key={idx} style={{
                  padding: '10px 14px',
                  background: 'rgba(0, 255, 135, 0.05)',
                  borderLeft: '3px solid var(--success)',
                  borderRadius: '0 8px 8px 0',
                  fontSize: '0.82rem'
                }}>
                  <div style={{ fontWeight: 600, color: '#fff', marginBottom: '2px' }}>{t.details}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{new Date(t.timestamp * 1000).toLocaleTimeString()}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ReIDSection
