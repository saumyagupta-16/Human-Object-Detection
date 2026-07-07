import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Image as ImageIcon, Filter, RefreshCw, Calendar, Eye, Trash2, CheckSquare, Square } from 'lucide-react'

function SavedShots({ user, active }) {
  const [logs, setLogs] = useState([])
  const [filterType, setFilterType] = useState('all') // all, human, shape
  const [loading, setLoading] = useState(false)
  const [selectedImage, setSelectedImage] = useState(null)

  // Selection states for batch deletions
  const [selectedLogIds, setSelectedLogIds] = useState([])
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  useEffect(() => {
    fetchLogs()
  }, [])

  useEffect(() => {
    if (active) {
      fetchLogs()
    }
  }, [active])

  const fetchLogs = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/analytics/logs', {
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.status === 401) {
        // Trigger global auth logout
        if (window.__authFetch) window.__authFetch('/api/analytics/logs')
        return
      }
      if (res.ok) {
        const data = await res.json()
        setLogs(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const parseLocalDate = (dateStr) => {
    if (!dateStr) return null
    const [year, month, day] = dateStr.split('-').map(Number)
    return new Date(year, month - 1, day)
  }

  // Filter logs based on selection
  const filteredLogs = logs.filter(log => {
    if (filterType !== 'all' && log.detection_type !== filterType) return false

    if (startDate) {
      const logDate = new Date(log.timestamp)
      const startLimit = parseLocalDate(startDate)
      if (startLimit) {
        startLimit.setHours(0, 0, 0, 0)
        if (logDate < startLimit) return false
      }
    }

    if (endDate) {
      const logDate = new Date(log.timestamp)
      const endLimit = parseLocalDate(endDate)
      if (endLimit) {
        endLimit.setHours(23, 59, 59, 999)
        if (logDate > endLimit) return false
      }
    }

    return true
  })

  // Delete handler (specific or batch)
  const handleDeleteLogs = async (logIdsString) => {
    if (!window.confirm("Are you sure you want to delete these snapshot(s)?")) return
    try {
      const res = await fetch(`/api/analytics/logs/delete?log_ids=${logIdsString}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${user.token}` }
      })
      if (res.ok) {
        setSelectedLogIds([])
        setSelectedImage(null)
        fetchLogs()
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleSelectAll = () => {
    if (selectedLogIds.length === filteredLogs.length) {
      setSelectedLogIds([])
    } else {
      setSelectedLogIds(filteredLogs.map(l => l.id))
    }
  }

  const toggleSelectLog = (id) => {
    setSelectedLogIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>SAVED SHOTS</h1>
          <p style={{ color: 'var(--text-muted)' }}>Browse, filter, and inspect AI detection telemetry snapshots.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button onClick={fetchLogs} className="nav-link" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', padding: '10px 16px', display: 'flex', gap: '8px' }} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            <span>Refresh shots</span>
          </button>
        </div>
      </div>

      {/* Control bar */}
      <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexWrap: 'wrap', gap: '15px', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Filter size={18} style={{ color: 'var(--primary)' }} />
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Filter Category:</span>
            <select 
              value={filterType} 
              onChange={e => {
                setFilterType(e.target.value)
                setSelectedLogIds([])
              }} 
              style={{ padding: '8px 16px', minWidth: '180px' }}
            >
              <option value="all">All Detections</option>
              <option value="human">Humans Only</option>
              <option value="shape">Objects / Shapes Only</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Calendar size={18} style={{ color: 'var(--primary)' }} />
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Date Range:</span>
            <input 
              type="date" 
              value={startDate}
              onChange={e => {
                setStartDate(e.target.value)
                setSelectedLogIds([])
              }}
              style={{ 
                padding: '8px 12px', 
                background: 'rgba(255,255,255,0.03)', 
                border: '1px solid var(--border-glass)', 
                borderRadius: '6px', 
                color: '#fff',
                fontSize: '0.85rem'
              }}
            />
            <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>to</span>
            <input 
              type="date" 
              value={endDate}
              onChange={e => {
                setEndDate(e.target.value)
                setSelectedLogIds([])
              }}
              style={{ 
                padding: '8px 12px', 
                background: 'rgba(255,255,255,0.03)', 
                border: '1px solid var(--border-glass)', 
                borderRadius: '6px', 
                color: '#fff',
                fontSize: '0.85rem'
              }}
            />
            {(startDate || endDate) && (
              <button
                onClick={() => {
                  setStartDate('')
                  setEndDate('')
                  setSelectedLogIds([])
                }}
                style={{
                  background: 'rgba(255, 8, 68, 0.1)',
                  border: '1px solid rgba(255, 8, 68, 0.3)',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  color: 'var(--danger)',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 600
                }}
              >
                Clear Dates
              </button>
            )}
          </div>

          {/* Selector delete controls */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button 
              onClick={handleSelectAll}
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border-glass)',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: '#fff'
              }}
            >
              {selectedLogIds.length === filteredLogs.length ? <CheckSquare size={14} style={{ color: 'var(--primary)' }} /> : <Square size={14} />}
              Select All
            </button>

            {selectedLogIds.length > 0 && (
              <button 
                onClick={() => handleDeleteLogs(selectedLogIds.join(','))}
                style={{
                  background: 'rgba(255, 8, 68, 0.15)',
                  border: '1px solid var(--danger)',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: 'var(--danger)',
                  fontWeight: 600
                }}
              >
                <Trash2 size={14} />
                Delete Selected ({selectedLogIds.length})
              </button>
            )}

            <button 
              onClick={() => handleDeleteLogs('all')}
              style={{
                background: 'rgba(255, 8, 68, 0.08)',
                border: '1px solid rgba(255, 8, 68, 0.3)',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: 'var(--danger)'
              }}
            >
              Clear Storage (Delete All)
            </button>
          </div>
        </div>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Showing <strong>{filteredLogs.length}</strong> of {logs.length} snapshots
        </div>
      </div>

      {/* Main Grid Content */}
      {filteredLogs.length === 0 ? (
        <div className="glass-panel" style={{ padding: '80px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <ImageIcon size={48} style={{ margin: '0 auto 15px', color: 'var(--text-muted)', opacity: 0.5 }} />
          <p style={{ fontSize: '1rem' }}>No snapshots match the selected criteria.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px' }}>
          {filteredLogs.map(log => {
            const isSel = selectedLogIds.includes(log.id)
            return (
              <div key={log.id} className="glass-panel card-hover" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', background: 'rgba(11, 15, 25, 0.4)', position: 'relative', border: isSel ? '1px solid var(--primary)' : '1px solid var(--border-glass)' }}>
                
                {/* Select Checkbox Box */}
                <div 
                  onClick={() => toggleSelectLog(log.id)}
                  style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 10, background: 'rgba(7, 10, 19, 0.8)', padding: '6px', borderRadius: '6px', cursor: 'pointer', border: '1px solid var(--border-glass)' }}
                >
                  {isSel ? <CheckSquare size={16} style={{ color: 'var(--primary)' }} /> : <Square size={16} style={{ color: 'var(--text-muted)' }} />}
                </div>

                {/* Image Container with Hover Effect */}
                <div 
                  style={{ position: 'relative', aspectRatio: '16/10', overflow: 'hidden', cursor: 'pointer', background: '#000' }}
                  onClick={() => setSelectedImage(log)}
                >
                  <img 
                    src={log.screenshot_path} 
                    alt="Detection Capture" 
                    style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s' }}
                    onMouseOver={e => e.currentTarget.style.transform = 'scale(1.05)'}
                    onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1557683316-973673baf926?q=80&w=300&auto=format&fit=crop';
                    }}
                  />
                  <div style={{ position: 'absolute', top: '10px', right: '10px', background: log.detection_type === 'human' ? 'rgba(0, 255, 135, 0.2)' : 'rgba(0, 242, 254, 0.2)', border: log.detection_type === 'human' ? '1px solid var(--success)' : '1px solid var(--primary)', padding: '2px 10px', borderRadius: '50px', fontSize: '0.7rem', fontWeight: 600, color: log.detection_type === 'human' ? 'var(--success)' : 'var(--primary)' }}>
                    {log.detection_type.toUpperCase()}
                  </div>
                </div>

                {/* Snapshot Metadata Details */}
                <div style={{ padding: '15px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#fff' }}>{log.camera_name}</span>
                    <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', color: 'var(--text-muted)' }}>
                      ID #{log.id}
                    </span>
                  </div>
                  
                  {/* Separated Date & Time display */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(255,255,255,0.02)', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.04)' }}>
                    <div style={{ fontSize: '0.8rem', color: '#00f2fe', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Time Detected:</span>
                      <strong style={{ color: '#fff' }}>{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Date Logged:</span>
                      <span>{new Date(log.timestamp).toLocaleDateString([], { year: 'numeric', month: 'short', day: '2-digit' })}</span>
                    </div>
                  </div>

                  <div style={{ marginTop: '5px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span>Target: <strong style={{ color: 'var(--accent)' }}>{log.appearance_type.replace('_', ' ').toUpperCase()}</strong></span>
                    <button 
                      onClick={() => setSelectedImage(log)} 
                      style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
                    >
                      <Eye size={12} /> Inspect
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Lightbox / Image Inspector Modal */}
      {selectedImage && createPortal(
        <div 
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(7, 10, 19, 0.95)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999, padding: '20px' }}
          onClick={() => setSelectedImage(null)}
        >
          <div 
            className="glass-panel animate-fade-in" 
            style={{ maxWidth: '900px', width: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '15px', padding: '20px', background: 'rgba(11, 15, 25, 0.95)', border: '1px solid var(--border-glass)', boxShadow: '0 8px 32px rgba(0,0,0,0.6)' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontWeight: 800, fontSize: '1.2rem' }}>{selectedImage.camera_name} Snapshot</h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Logged on {new Date(selectedImage.timestamp).toLocaleString()}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={() => handleDeleteLogs(selectedImage.id.toString())}
                  style={{
                    background: 'rgba(255, 8, 68, 0.15)',
                    border: '1px solid var(--danger)',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    color: 'var(--danger)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontWeight: 600
                  }}
                >
                  <Trash2 size={12} /> Delete Snapshot
                </button>
                <button 
                  onClick={() => setSelectedImage(null)} 
                  style={{ background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', color: '#fff', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  ✕
                </button>
              </div>
            </div>
            
            <div style={{ aspectRatio: '16/9', background: '#000', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-glass)' }}>
              <img 
                src={selectedImage.screenshot_path} 
                alt="Enlarged Telemetry Capture" 
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-glass)', paddingTop: '15px' }}>
              <span>Category: <strong style={{ color: '#fff' }}>{selectedImage.detection_type.toUpperCase()}</strong></span>
              <span>Classification Match: <strong style={{ color: 'var(--success)' }}>{selectedImage.appearance_type.replace('_', ' ').toUpperCase()}</strong></span>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

export default SavedShots
