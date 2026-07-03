import React, { useState, useEffect, useRef } from 'react'
import { LayoutDashboard, Video, UserCheck, Settings, LogOut, Radio, Bell, Sliders, Image, Sparkles, Code } from 'lucide-react'
import DashboardHome from './components/DashboardHome'
import CamerasSection from './components/CamerasSection'
import HumanDetection from './components/HumanDetection'
import ObjectDetection from './components/ObjectDetection'
import MixtureDetection from './components/MixtureDetection'
import AccountSettings from './components/AccountSettings'
import ControlTower from './components/ControlTower'
import SavedShots from './components/SavedShots'
import CustomScripts from './components/CustomScripts'

function App() {
  const [user, setUser] = useState(null)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [activeTab, setActiveTab] = useState('home')
  
  // Real-time telemetry/notifications
  const [notifications, setNotifications] = useState([])
  const [wsStatus, setWsStatus] = useState('disconnected')
  const [dashboardStats, setDashboardStats] = useState({
    cameras: { total: 0, active: 0 },
    detections: { total: 0, human: 0, shape: 0, distribution: {} },
    tasks: []
  })
  
  const wsRef = useRef(null)
  const audioRef = useRef(null)

  // Load user from localStorage on init
  useEffect(() => {
    const savedUser = localStorage.getItem('user')
    if (savedUser) {
      setUser(JSON.parse(savedUser))
    }
  }, [])

  // Fetch stats when home tab becomes active
  useEffect(() => {
    if (activeTab === 'home') {
      fetchStats()
    }
  }, [activeTab])

  // Create a silent audio alarm element
  useEffect(() => {
    const audioObj = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-700.wav')
    audioObj.volume = 0.5
    audioRef.current = audioObj
  }, [])

  // Disconnected camera warnings
  const [disconnectAlerts, setDisconnectAlerts] = useState([])

  useEffect(() => {
    const handleCustomScriptAlert = (e) => {
      const alertItem = {
        id: Date.now(),
        message: e.detail.message
      }
      setDisconnectAlerts(prev => [alertItem, ...prev])
    }
    window.addEventListener('custom_script_alert', handleCustomScriptAlert)
    return () => {
      window.removeEventListener('custom_script_alert', handleCustomScriptAlert)
    }
  }, [])

  // Manage Websocket connection when logged in
  useEffect(() => {
    if (!user) {
      if (wsRef.current) wsRef.current.close()
      return
    }

    const connectWs = () => {
      const loc = window.location
      const protocol = loc.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsUrl = `${protocol}//${loc.hostname}:${loc.port}/ws`
      
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        setWsStatus('connected')
        console.log('Telemetry pipeline open.')
      }

      ws.onclose = () => {
        setWsStatus('disconnected')
        setTimeout(connectWs, 3000) // Autoreconnect
      }

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data)
        
        if (msg.event === 'detection') {
          // Play detection notification audio
          if (audioRef.current) {
            audioRef.current.play().catch(e => console.log("Audio play blocked by browser config", e))
          }
          
          setNotifications(prev => [msg, ...prev].slice(0, 20))
          
          // Dispatch custom event for components to listen to
          const customEvent = new CustomEvent('detection', { detail: msg })
          window.dispatchEvent(customEvent)
          
          // Increment counters in real-time
          setDashboardStats(prev => {
            const isHuman = msg.type === 'human'
            return {
              ...prev,
              detections: {
                ...prev.detections,
                total: prev.detections.total + 1,
                human: prev.detections.human + (isHuman ? 1 : 0),
                shape: prev.detections.shape + (isHuman ? 0 : 1),
                distribution: {
                  ...prev.detections.distribution,
                  [msg.details]: (prev.detections.distribution[msg.details] || 0) + 1
                }
              }
            }
          })
        } else if (msg.event === 'task_update') {
          setDashboardStats(prev => {
            const filteredTasks = prev.tasks.filter(t => t.id !== msg.task.id)
            return {
              ...prev,
              tasks: [msg.task, ...filteredTasks]
            }
          })
        } else if (msg.event === 'telemetry') {
          const customEvent = new CustomEvent('telemetry_update', { detail: msg })
          window.dispatchEvent(customEvent)
        } else if (msg.event === 'camera_status_update' || msg.event === 'camera_registered' || msg.event === 'camera_deleted') {
          fetchStats()
          if (msg.event === 'camera_status_update') {
            const customEvent = new CustomEvent('camera_status_update', { detail: msg })
            window.dispatchEvent(customEvent)
            
            // Add custom disconnect alert popup
            if (msg.status === 'disconnected') {
              // Fetch camera name
              const camObj = dashboardStats?.cameras?.list?.find(c => Number(c.id) === Number(msg.camera_id))
              const camName = camObj ? camObj.name : `Camera #${msg.camera_id}`
              const alertItem = {
                id: Date.now(),
                message: `WORKSTATION ALERT: ${camName} got disconnected.`
              }
              setDisconnectAlerts(prev => [alertItem, ...prev])
            }
          }
        }
      }
    }

    connectWs()
    fetchStats()

    return () => {
      if (wsRef.current) wsRef.current.close()
    }
  }, [user])

  // Global auth-aware fetch: auto-logout on 401
  const authFetch = async (url, options = {}) => {
    const res = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        'Authorization': `Bearer ${user?.token || ''}`
      }
    })
    if (res.status === 401) {
      console.warn('[AUTH] Token expired or invalid – forcing re-login')
      handleLogout()
      return null
    }
    return res
  }

  // Expose authFetch globally so child components can call it
  useEffect(() => {
    if (user) {
      window.__authFetch = authFetch
    } else {
      window.__authFetch = null
    }
  }, [user])

  const fetchStats = async () => {
    if (!user) return
    try {
      const res = await authFetch('/api/analytics/dashboard')
      if (res && res.ok) {
        const data = await res.json()
        setDashboardStats(data)
      }
    } catch (e) {
      console.error(e)
    }
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoginError('')
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword })
      })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || 'Login failed')
      }
      const data = await res.json()
      const userData = { email: data.email, role: data.role, token: data.access_token }
      setUser(userData)
      localStorage.setItem('user', JSON.stringify(userData))
    } catch (err) {
      setLoginError(err.message)
    }
  }

  const handleLogout = () => {
    setUser(null)
    localStorage.removeItem('user')
    setActiveTab('home')
    setNotifications([])
  }

  if (!user) {
    return (
      <div style={{
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        minHeight: '100vh',
        padding: '20px'
      }}>
        <div className="glass-panel animate-fade-in" style={{ padding: '40px', width: '100%', maxWidth: '420px' }}>
          <div style={{ textAlign: 'center', marginBottom: '30px' }}>
            <Radio size={48} className="gradient-text" style={{ animation: 'pulse-glow 2s infinite', marginBottom: '15px' }} />
            <h2 className="gradient-text" style={{ fontSize: '1.8rem', fontWeight: 800 }}>CAMERA AI PORTAL</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '5px' }}>Industrial Monitoring & Shape Analytics</p>
          </div>
          
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>Workstation Email</label>
              <input 
                type="email" 
                placeholder="e.g. admin@industry.com" 
                value={loginEmail}
                onChange={e => setLoginEmail(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>Security Password</label>
              <input 
                type="password" 
                placeholder="••••••••" 
                value={loginPassword}
                onChange={e => setLoginPassword(e.target.value)}
                required
              />
            </div>

            {loginError && (
              <div style={{ color: 'var(--danger)', fontSize: '0.85rem', padding: '10px', background: 'rgba(255, 8, 68, 0.08)', borderRadius: '6px', border: '1px solid rgba(255, 8, 68, 0.2)' }}>
                {loginError}
              </div>
            )}

            <button type="submit" className="gradient-btn" style={{ padding: '12px', fontSize: '1rem', marginTop: '10px' }}>
              Authenticate Workstation
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <div className="sidebar glass-panel" style={{ borderRadius: 0, borderTop: 'none', borderBottom: 'none', borderLeft: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
          <Radio size={28} style={{ color: 'var(--primary)' }} />
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, letterSpacing: '0.5px' }}>SECURE GATEWAY</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: wsStatus === 'connected' ? 'var(--success)' : 'var(--danger)' }}></span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>TELEMETRY {wsStatus.toUpperCase()}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
          <div className={`nav-link ${activeTab === 'home' ? 'active' : ''}`} onClick={() => setActiveTab('home')}>
            <LayoutDashboard size={20} />
            <span>Overview & Tasks</span>
          </div>
          <div className={`nav-link ${activeTab === 'cameras' ? 'active' : ''}`} onClick={() => setActiveTab('cameras')}>
            <Video size={20} />
            <span>Camera Registry</span>
          </div>
          <div className={`nav-link ${activeTab === 'human' ? 'active' : ''}`} onClick={() => setActiveTab('human')}>
            <UserCheck size={20} />
            <span>Human Detection</span>
          </div>
          <div className={`nav-link ${activeTab === 'object' ? 'active' : ''}`} onClick={() => setActiveTab('object')}>
            <Radio size={20} />
            <span>Object Shape CV</span>
          </div>
          <div className={`nav-link ${activeTab === 'mixture' ? 'active' : ''}`} onClick={() => setActiveTab('mixture')}>
            <Sparkles size={20} />
            <span>Mixture Detection</span>
          </div>
          <div className={`nav-link ${activeTab === 'custom_scripts' ? 'active' : ''}`} onClick={() => setActiveTab('custom_scripts')}>
            <Code size={20} />
            <span>Custom Scripts</span>
          </div>
           <div className={`nav-link ${activeTab === 'control' ? 'active' : ''}`} onClick={() => setActiveTab('control')}>
            <Sliders size={20} />
            <span>Control Tower</span>
          </div>
          <div className={`nav-link ${activeTab === 'saved_shots' ? 'active' : ''}`} onClick={() => setActiveTab('saved_shots')}>
            <Image size={20} />
            <span>Saved Shots</span>
          </div>
          <div className={`nav-link ${activeTab === 'account' ? 'active' : ''}`} onClick={() => setActiveTab('account')}>
            <Settings size={20} />
            <span>Workstation Logs</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', borderTop: '1px solid var(--border-glass)', paddingTop: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '0.9rem', color: '#070a13' }}>
              {user.role[0]}
            </div>
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{user.email}</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--primary)' }}>Role: {user.role}</div>
            </div>
          </div>
          <button onClick={handleLogout} className="nav-link" style={{ background: 'rgba(255, 8, 68, 0.08)', color: 'var(--danger)', border: '1px solid rgba(255, 8, 68, 0.15)', justifyContent: 'center' }}>
            <LogOut size={16} />
            <span>Terminate Session</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="main-content">
        {/* Hacker Style Red Disconnect Banner */}
        {disconnectAlerts.map(alert => (
          <div key={alert.id} className="animate-fade-in" style={{
            background: 'rgba(7, 10, 19, 0.95)',
            border: '2px solid var(--danger)',
            boxShadow: '0 0 20px rgba(255, 8, 68, 0.4), inset 0 0 10px rgba(255, 8, 68, 0.2)',
            borderRadius: '8px',
            padding: '16px 20px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: 'monospace'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--danger)', animation: 'pulse-glow 1s infinite' }}></span>
              <span style={{ color: 'var(--danger)', fontWeight: 800, fontSize: '0.9rem', letterSpacing: '1px' }}>
                [SYSTEM FAULT] {alert.message}
              </span>
            </div>
            <button 
              onClick={() => setDisconnectAlerts(prev => prev.filter(a => a.id !== alert.id))}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--danger)',
                cursor: 'pointer',
                fontSize: '1.2rem',
                fontWeight: 'bold',
                padding: '0 8px'
              }}
            >
              ✕
            </button>
          </div>
        ))}

        {/* Real-time Toast Alerts Header */}
        {notifications.length > 0 && (
          <div className="glass-panel animate-fade-in" style={{ display: 'flex', alignItems: 'center', gap: '15px', padding: '12px 20px', marginBottom: '25px', borderColor: 'var(--primary)', background: 'rgba(0, 242, 254, 0.05)', position: 'relative' }}>
            <Bell size={20} className="glow-active" style={{ color: 'var(--primary)', borderRadius: '50%' }} />
            <div style={{ flex: 1 }}>
              <span style={{ fontWeight: 600, color: '#fff' }}>[ALERT] {notifications[0].camera_name}:</span> Detected {notifications[0].details} ({notifications[0].count} match)
            </div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginRight: '25px' }}>{new Date(notifications[0].timestamp).toLocaleTimeString()}</span>
            <button 
              onClick={() => setNotifications([])} 
              style={{
                position: 'absolute',
                right: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '1rem'
              }}
            >
              ✕
            </button>
          </div>
        )}

        <div style={{ display: activeTab === 'home' ? 'block' : 'none' }}>
          <DashboardHome user={user} stats={dashboardStats} fetchStats={fetchStats} />
        </div>
        <div style={{ display: activeTab === 'cameras' ? 'block' : 'none' }}>
          <CamerasSection user={user} setActiveTab={setActiveTab} active={activeTab === 'cameras'} />
        </div>
        <div style={{ display: activeTab === 'human' ? 'block' : 'none' }}>
          <HumanDetection user={user} />
        </div>
        <div style={{ display: activeTab === 'object' ? 'block' : 'none' }}>
          <ObjectDetection user={user} onClosed={fetchStats} />
        </div>
        <div style={{ display: activeTab === 'mixture' ? 'block' : 'none' }}>
          <MixtureDetection user={user} />
        </div>
        <div style={{ display: activeTab === 'custom_scripts' ? 'block' : 'none' }}>
          <CustomScripts user={user} onClosed={fetchStats} />
        </div>
        <div style={{ display: activeTab === 'control' ? 'block' : 'none' }}>
          <ControlTower user={user} active={activeTab === 'control'} />
        </div>
        <div style={{ display: activeTab === 'saved_shots' ? 'block' : 'none' }}>
          <SavedShots user={user} active={activeTab === 'saved_shots'} />
        </div>
        <div style={{ display: activeTab === 'account' ? 'block' : 'none' }}>
          <AccountSettings user={user} />
        </div>
      </div>
    </div>
  )
}

export default App
