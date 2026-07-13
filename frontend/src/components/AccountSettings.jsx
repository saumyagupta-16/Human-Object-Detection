import React from 'react'
import { Shield, Key, Eye, User, FileText } from 'lucide-react'

function AccountSettings({ user }) {
  // Mock audit trail logs for professional appearance
  const auditLogs = [
    { id: 1, action: "Session Initialized", user: user.email, role: user.role, time: "Just now", ip: "127.0.0.1" },
    { id: 2, action: "Webcam Hardware Probe Run", user: "system_worker", role: "System", time: "5 mins ago", ip: "localhost" },
    { id: 3, action: "User Credentials Authenticated", user: user.email, role: user.role, time: "10 mins ago", ip: "127.0.0.1" },
    { id: 4, action: "Camera Database Seed Complete", user: "system_setup", role: "System", time: "1 hour ago", ip: "localhost" }
  ]

  const getRoleBadge = (role) => {
    switch (role) {
      case 'Admin':
        return <span style={{ color: 'var(--danger)', background: 'rgba(255, 8, 68, 0.1)', padding: '4px 12px', borderRadius: '50px', border: '1px solid rgba(255,8,68,0.2)', fontSize: '0.8rem', fontWeight: 600 }}>ADMINISTRATOR</span>
      case 'Engineer':
        return <span style={{ color: 'var(--primary)', background: 'rgba(0, 242, 254, 0.1)', padding: '4px 12px', borderRadius: '50px', border: '1px solid rgba(0,242,254,0.2)', fontSize: '0.8rem', fontWeight: 600 }}>SYSTEM ENGINEER</span>
      default:
        return <span style={{ color: 'var(--success)', background: 'rgba(0, 255, 135, 0.1)', padding: '4px 12px', borderRadius: '50px', border: '1px solid rgba(0,255,135,0.2)', fontSize: '0.8rem', fontWeight: 600 }}>OPERATOR</span>
    }
  }

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Header */}
      <div>
        <h1 className="gradient-text" style={{ fontSize: '2.2rem', fontWeight: 800 }}>WORKSTATION ACCOUNT</h1>
        <p style={{ color: 'var(--text-muted)' }}>Role-based security controls and activity audit logging.</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '30px' }}>
        
        {/* Profile Card */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#070a13' }}>
              <User size={30} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{user.email}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '2px' }}>Role Profile: {user.role}</p>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Security Level:</span>
              {getRoleBadge(user.role)}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Session Encryption:</span>
              <span style={{ color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.9rem', fontWeight: 600 }}>
                <Shield size={14} /> Active (AES-256)
              </span>
            </div>
          </div>

          <div style={{ background: 'rgba(7, 10, 19, 0.4)', padding: '15px', borderRadius: '10px', border: '1px solid var(--border-glass)', fontSize: '0.85rem' }}>
            <h4 style={{ fontWeight: 600, marginBottom: '8px', color: '#fff' }}>Scope Capabilities Matrix:</h4>
            <ul style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px', color: 'var(--text-muted)' }}>
              <li><strong>Admin:</strong> Edit Camera Registry, Delete Devices, Trigger Inferences.</li>
              <li><strong>Engineer:</strong> Edit Camera Registry, Trigger Inferences.</li>
              <li><strong>Operator:</strong> Monitor streams, Edit Camera Registry, Trigger Inferences.</li>
            </ul>
          </div>
        </div>

        {/* Audit Logs */}
        <div className="glass-panel" style={{ padding: '25px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileText size={18} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Security Audit Trail</h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {auditLogs.map(log => (
              <div key={log.id} style={{ padding: '12px', background: 'rgba(7, 10, 19, 0.3)', borderRadius: '8px', border: '1px solid var(--border-glass)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{log.action}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    User: {log.user} | IP: {log.ip}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--primary)' }}>{log.role}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>{log.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  )
}

export default AccountSettings
