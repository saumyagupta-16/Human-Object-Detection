import React, { useState, useEffect } from 'react'
import { Video, UserCheck, HelpCircle, Cpu, RefreshCw, BarChart2, Clock } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts'

function DashboardHome({ user, stats, fetchStats }) {
  const [timeStr, setTimeStr] = useState('')
  const [dateStr, setDateStr] = useState('')

  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
      setDateStr(now.toLocaleDateString([], { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }))
    }
    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  const chartData = Object.entries(stats.detections.distribution).map(([name, value]) => ({
    name: name.replace('_', ' ').toUpperCase(),
    value
  }))

  const COLORS = ['#00f2fe', '#7f00ff', '#e100ff', '#00ff87', '#ff0844', '#fbc2eb']

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifySelf: 'stretch', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>SYSTEM OVERVIEW</h1>
          <p style={{ color: 'var(--text-muted)' }}>Real-time telemetry and task orchestration dashboard.</p>
        </div>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          {/* Live Clock Card */}
          <div className="glass-panel" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 18px', background: 'rgba(0, 242, 254, 0.04)', borderColor: 'rgba(0, 242, 254, 0.15)' }}>
            <Clock size={16} className="glow-active" style={{ color: 'var(--primary)' }} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <span style={{ fontSize: '1rem', fontWeight: 800, color: '#fff', lineHeight: 1.2 }}>{timeStr}</span>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{dateStr}</span>
            </div>
          </div>
          <button onClick={fetchStats} className="nav-link" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-glass)', padding: '10px 16px', display: 'flex', gap: '8px' }}>
            <RefreshCw size={16} />
            <span>Refresh Data</span>
          </button>
        </div>
      </div>

      {/* Metric Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>CAMERAS REGISTRY</span>
            <Video size={20} style={{ color: 'var(--primary)' }} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800 }}>{stats.cameras.active} <span style={{ fontSize: '1rem', color: 'var(--text-muted)', fontWeight: 400 }}>/ {stats.cameras.total} online</span></div>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>TOTAL INFERENCES</span>
            <Cpu size={20} style={{ color: 'var(--secondary)' }} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800 }}>{stats.detections.total}</div>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>HUMAN DETECTIONS</span>
            <UserCheck size={20} style={{ color: 'var(--success)' }} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800 }}>{stats.detections.human}</div>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>SHAPE/GEOMETRY MATCHES</span>
            <HelpCircle size={20} style={{ color: 'var(--accent)' }} />
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 800 }}>{stats.detections.shape}</div>
        </div>
      </div>

      {/* Grid: Charts & System Tasks */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '30px' }}>
        
        {/* Shape and Classification Chart */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarChart2 size={18} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Telemetry Classification Distribution</h3>
          </div>
          <div style={{ height: '240px', width: '100%' }}>
            {chartData.length === 0 ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                No active detections logged yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={10} tickLine={false} />
                  <YAxis stroke="var(--text-muted)" fontSize={10} tickLine={false} />
                  <Tooltip 
                    contentStyle={{ background: '#0b0f19', borderColor: 'var(--border-glass)', borderRadius: '8px' }} 
                    itemStyle={{ color: '#fff' }}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Section - Running and Connecting Tasks */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Active Platform Threads & Tasks</h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--primary)', padding: '2px 8px', background: 'rgba(0, 242, 254, 0.1)', borderRadius: '50px' }}>LIVE</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', maxHeight: '250px', overflowY: 'auto' }}>
            {stats.tasks.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px', fontSize: '0.9rem' }}>
                No background tasks registered.
              </div>
            ) : (
              stats.tasks.map(task => (
                <div key={task.id} style={{ padding: '12px', background: 'rgba(7, 10, 19, 0.4)', borderRadius: '8px', border: '1px solid var(--border-glass)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{task.name}</span>
                    <span style={{ 
                      fontSize: '0.7rem', 
                      padding: '2px 8px', 
                      borderRadius: '50px', 
                      background: task.status === 'running' ? 'rgba(0, 242, 254, 0.1)' : task.status === 'completed' ? 'rgba(0, 255, 135, 0.1)' : 'rgba(255, 8, 68, 0.1)',
                      color: task.status === 'running' ? 'var(--primary)' : task.status === 'completed' ? 'var(--success)' : 'var(--danger)'
                    }}>{task.status.toUpperCase()}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{task.details}</div>
                  
                  {/* Progress Bar */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ flex: 1, height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '50px', overflow: 'hidden' }}>
                      <div style={{ width: `${task.progress}%`, height: '100%', background: 'linear-gradient(to right, var(--primary), var(--secondary))', borderRadius: '50px' }}></div>
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{task.progress}%</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* Guide details of every section */}
      <div className="glass-panel" style={{ padding: '25px' }}>
        <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '20px' }}>Platform Capabilities Guideline</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
          <div>
            <h4 style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '0.95rem', marginBottom: '8px' }}>1. System Overview</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Consolidated health and inference counters, tracking real-time status of pipeline tasks.</p>
          </div>
          <div>
            <h4 style={{ color: 'var(--secondary)', fontWeight: 600, fontSize: '0.95rem', marginBottom: '8px' }}>2. Camera Registry</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Register legacy RTSP protocol streams or probe local USB laptop webcams directly.</p>
          </div>
          <div>
            <h4 style={{ color: 'var(--success)', fontWeight: 600, fontSize: '0.95rem', marginBottom: '8px' }}>3. Human Detection</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Identify full-body or half-body patterns, trigger alerts, and capture timestamped snapshots.</p>
          </div>
          <div>
            <h4 style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '0.95rem', marginBottom: '8px' }}>4. Object Shape CV</h4>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Tune target filters (circles, rectangles, squares, cubes) and run edge-detection overlays.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardHome
