/**
 * src/ui/components/collab/CollabPanel.jsx
 *
 * Panneau de collaboration LAN
 * Mis à jour pour utiliser y-websocket au lieu de y-webrtc
 */

import { useState, useEffect } from 'react'
import { useCollab }            from '../../../collaboration/useCollab'
import {
  getSignalingURL,
  setSignalingURL,
} from '../../../collaboration/collabSession'

export default function CollabPanel({ onClose }) {
  const [tab,      setTab]      = useState('session')
  const [name,     setName]     = useState('')
  const [room,     setRoom]     = useState('')
  const [serverURL,setServerURL]= useState(getSignalingURL())
  const [showServer,setShowServer]=useState(false)
  const [messages, setMessages] = useState([
    {
      from:'Système', color:'#7f8c8d',
      text:'Bienvenue. Lance le serveur LAN pour collaborer.',
      time:'--:--',
    },
  ])
  const [msg, setMsg] = useState('')

  const {
    join, leave, status, users,
    roomId, localUser, isConnected,
  } = useCollab()

  const statusColors = {
    offline:     '#bdc3c7',
    connecting:  '#f39c12',
    connected:   '#27ae60',
    disconnected:'#e74c3c',
  }

  const statusLabels = {
    offline:     'Hors ligne',
    connecting:  'Connexion...',
    connected:   'Connecté',
    disconnected:'Serveur inaccessible',
  }

  const handleJoin = () => {
    if (!name.trim() || !room.trim()) return
    if (serverURL !== getSignalingURL()) setSignalingURL(serverURL)
    join(room.trim(), name.trim())
  }

  const sendMessage = () => {
    if (!msg.trim()) return
    const time = new Date().toLocaleTimeString('fr-FR', {
      hour:'2-digit', minute:'2-digit',
    })
    setMessages(m => [...m, {
      from:  localUser?.name || name,
      color: localUser?.color || '#2c3e50',
      text:  msg.trim(),
      time,
    }])
    setMsg('')
  }

  return (
    <div style={panelStyle}>

      {/* Header drag */}
      <div style={headerStyle}>
        <div style={{
          width:8, height:8, borderRadius:'50%',
          background: statusColors[status], flexShrink:0,
        }}/>
        <span style={{ fontSize:11, fontWeight:600,
          color:'var(--lb-text)', flex:1 }}>
          Collaboration LAN
        </span>
        {isConnected && (
          <span style={{
            fontSize:9, padding:'1px 6px', borderRadius:3,
            background:'#eafaf1', color:'#27ae60',
            border:'1px solid #a9dfbf',
          }}>
            {roomId}
          </span>
        )}
        <button onClick={onClose} style={closeBtn}>✕</button>
      </div>

      {/* Tabs */}
      <div style={{ display:'flex', borderBottom:'1px solid var(--lb-border)' }}>
        {['session','chat','serveur'].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            flex:1, padding:'6px 2px',
            background:'transparent', border:'none',
            borderBottom:`2px solid ${tab===t ? 'var(--lb-text)' : 'transparent'}`,
            color: tab===t ? 'var(--lb-text)' : 'var(--lb-muted)',
            cursor:'pointer', fontSize:9, fontFamily:'var(--font-ui)',
            textTransform:'capitalize',
          }}>
            {t}
          </button>
        ))}
      </div>

      <div style={{ flex:1, overflowY:'auto' }}>

        {/* ── SESSION ── */}
        {tab === 'session' && (
          <div style={{ padding:12 }}>
            {!isConnected ? (
              <>
                {/* Statut du serveur */}
                <div style={{
                  padding:'8px 10px', borderRadius:6, marginBottom:12,
                  background: status==='disconnected'
                    ? '#fef2f2' : 'var(--lb-bg)',
                  border: `1px solid ${status==='disconnected'
                    ? '#fecaca' : 'var(--lb-border)'}`,
                  fontSize:9,
                  color: status==='disconnected' ? '#dc2626' : 'var(--lb-muted)',
                }}>
                  {status === 'disconnected'
                    ? `✗ Serveur inaccessible (${serverURL})`
                    : status === 'connecting'
                    ? `⟳ Connexion à ${serverURL}...`
                    : `Serveur : ${serverURL}`}
                  <button
                    onClick={() => setTab('serveur')}
                    style={{
                      marginLeft:6, background:'transparent',
                      border:'none', color:'#3498db',
                      cursor:'pointer', fontSize:9, padding:0,
                      fontFamily:'var(--font-ui)',
                    }}
                  >
                    Configurer →
                  </button>
                </div>

                <div style={{
                  fontSize:10, color:'var(--lb-muted)',
                  marginBottom:12, lineHeight:1.6,
                }}>
                  Rejoins une salle pour collaborer en temps réel
                  sur le même réseau local.
                </div>

                <Field label="Ton nom" value={name}
                  onChange={setName} placeholder="Prénom Nom"/>
                <Field label="ID de la salle" value={room}
                  onChange={setRoom} placeholder="tp-optique-2025"
                  onEnter={handleJoin}/>

                <button
                  onClick={handleJoin}
                  disabled={!name.trim() || !room.trim()}
                  style={{
                    ...primaryBtnStyle,
                    opacity: (!name.trim() || !room.trim()) ? 0.5 : 1,
                  }}
                >
                  Rejoindre / Créer la salle
                </button>

                {/* Infos */}
                <div style={{
                  marginTop:12, padding:10,
                  background:'var(--lb-bg)',
                  border:'1px solid var(--lb-border)',
                  borderRadius:6, fontSize:9,
                  color:'var(--lb-muted)', lineHeight:1.8,
                }}>
                  ✓ WebSocket local (réseau LAN)<br/>
                  ✓ Fonctionne sans internet<br/>
                  ✓ Sync en temps réel<br/>
                  ✓ Curseurs nommés des participants
                </div>
              </>
            ) : (
              <>
                <div style={{
                  display:'flex', justifyContent:'space-between',
                  alignItems:'center', marginBottom:12,
                }}>
                  <span style={{ fontSize:10, color:'var(--lb-muted)' }}>
                    {users.length + 1} participant(s)
                  </span>
                  <button onClick={leave} style={dangerBtnStyle}>
                    Quitter
                  </button>
                </div>

                <UserRow
                  name={`${localUser?.name || name} (moi)`}
                  color={localUser?.color}
                  role="Hôte"
                  status="actif"
                />

                {users.map(u => (
                  <UserRow
                    key={u.clientId}
                    name={u.name}
                    color={u.color}
                    role="Participant"
                    status={u.cursor ? 'actif' : 'inactif'}
                  />
                ))}

                {users.length === 0 && (
                  <div style={{
                    padding:12, textAlign:'center',
                    fontSize:9, color:'var(--lb-hint)',
                  }}>
                    En attente d'autres participants...
                    <br/>Partage l'ID de salle : <strong>{roomId}</strong>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── CHAT ── */}
        {tab === 'chat' && (
          <div style={{ display:'flex', flexDirection:'column', height:300 }}>
            <div style={{ flex:1, overflowY:'auto', padding:10 }}>
              {messages.map((m, i) => (
                <div key={i} style={{ marginBottom:8 }}>
                  <div style={{
                    display:'flex', gap:5,
                    alignItems:'center', marginBottom:2,
                  }}>
                    <div style={{
                      width:14, height:14, borderRadius:'50%',
                      background:m.color, flexShrink:0,
                      display:'flex', alignItems:'center',
                      justifyContent:'center',
                      fontSize:7, color:'#fff', fontWeight:700,
                    }}>
                      {m.from?.[0]?.toUpperCase()}
                    </div>
                    <span style={{
                      fontSize:9, color:m.color, fontWeight:600,
                    }}>
                      {m.from}
                    </span>
                    <span style={{
                      fontSize:8, color:'var(--lb-hint)', marginLeft:'auto',
                    }}>
                      {m.time}
                    </span>
                  </div>
                  <div style={{
                    fontSize:10, color:'var(--lb-text)',
                    background:'var(--lb-bg)',
                    borderRadius:4, padding:'5px 8px',
                    marginLeft:19,
                    border:'1px solid var(--lb-border)',
                    lineHeight:1.5,
                  }}>
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
            <div style={{
              display:'flex', gap:5, padding:10,
              borderTop:'1px solid var(--lb-border)',
            }}>
              <input
                value={msg}
                onChange={e => setMsg(e.target.value)}
                onKeyDown={e => e.key==='Enter' && sendMessage()}
                placeholder={isConnected ? 'Message...' : 'Rejoins une salle d\'abord'}
                disabled={!isConnected}
                style={{ ...inputStyle, flex:1 }}
              />
              <button
                onClick={sendMessage}
                disabled={!isConnected}
                style={{
                  padding:'5px 8px', borderRadius:4,
                  background:'var(--lb-text)', border:'none',
                  color:'#fff', cursor:'pointer', fontSize:12,
                  opacity: isConnected ? 1 : 0.4,
                }}
              >
                ↑
              </button>
            </div>
          </div>
        )}

        {/* ── SERVEUR ── */}
        {tab === 'serveur' && (
          <div style={{ padding:12 }}>
            <div style={{
              fontSize:10, fontWeight:600,
              color:'var(--lb-text)', marginBottom:8,
            }}>
              Configuration du serveur LAN
            </div>

            <div style={{
              fontSize:9, color:'var(--lb-muted)',
              lineHeight:1.7, marginBottom:12,
            }}>
              LuxLab nécessite un serveur de signaling
              sur le réseau local pour synchroniser les sessions.
            </div>

            <Field
              label="URL du serveur WebSocket"
              value={serverURL}
              onChange={setServerURL}
              placeholder="ws://192.168.1.42:1234"
              onEnter={() => {
                setSignalingURL(serverURL)
                setTab('session')
              }}
            />

            <button
              onClick={() => {
                setSignalingURL(serverURL)
                setTab('session')
              }}
              style={primaryBtnStyle}
            >
              Enregistrer et retourner
            </button>

            {/* Instructions serveur */}
            <div style={{
              marginTop:14,
              padding:'10px 12px',
              background:'var(--lb-bg)',
              border:'1px solid var(--lb-border)',
              borderRadius:6,
            }}>
              <div style={{
                fontSize:9, fontWeight:600,
                color:'var(--lb-text)', marginBottom:8,
              }}>
                Lancer le serveur
              </div>

              <div style={{ fontSize:9, color:'var(--lb-muted)', marginBottom:6 }}>
                Option A — Sans installation (npx) :
              </div>
              <pre style={{
                background:'#1a1a2e', color:'#4ecca3',
                padding:'6px 8px', borderRadius:4,
                fontSize:8, fontFamily:'var(--font-mono)',
                overflow:'auto', marginBottom:10,
              }}>
                npx y-websocket-server --port 1234
              </pre>

              <div style={{ fontSize:9, color:'var(--lb-muted)', marginBottom:6 }}>
                Option B — Serveur LuxLab inclus :
              </div>
              <pre style={{
                background:'#1a1a2e', color:'#4ecca3',
                padding:'6px 8px', borderRadius:4,
                fontSize:8, fontFamily:'var(--font-mono)',
                overflow:'auto', marginBottom:10,
              }}>
                node src/collaboration/server.js
              </pre>

              <div style={{ fontSize:9, color:'var(--lb-muted)', marginBottom:6 }}>
                Trouver votre IP locale :
              </div>
              <pre style={{
                background:'#1a1a2e', color:'#4ecca3',
                padding:'6px 8px', borderRadius:4,
                fontSize:8, fontFamily:'var(--font-mono)',
                overflow:'auto',
              }}>
                {`Linux/Mac : hostname -I | cut -d" " -f1\nWindows   : ipconfig`}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Composants UI ─────────────────────────────────────────────

function UserRow({ name, color, role, status }) {
  return (
    <div style={{
      display:'flex', alignItems:'center', gap:8,
      padding:'6px 0', borderBottom:'1px solid var(--lb-border)',
    }}>
      <div style={{
        width:22, height:22, borderRadius:'50%',
        background: color || '#2c3e50',
        display:'flex', alignItems:'center', justifyContent:'center',
        fontSize:9, fontWeight:700, color:'#fff', flexShrink:0,
      }}>
        {name?.[0]?.toUpperCase()}
      </div>
      <div style={{ flex:1 }}>
        <div style={{ fontSize:10, color:'var(--lb-text)' }}>{name}</div>
        <div style={{ fontSize:9, color:'var(--lb-muted)' }}>{role}</div>
      </div>
      <span style={{
        fontSize:8, padding:'1px 5px', borderRadius:3,
        background: status==='actif' ? '#eafaf1' : 'var(--lb-bg)',
        color:      status==='actif' ? '#27ae60' : 'var(--lb-muted)',
        border:`1px solid ${status==='actif' ? '#a9dfbf' : 'var(--lb-border)'}`,
      }}>
        {status}
      </span>
    </div>
  )
}

function Field({ label, value, onChange, placeholder, onEnter }) {
  return (
    <div style={{ marginBottom:8 }}>
      <label style={{
        display:'block', fontSize:9,
        color:'var(--lb-muted)', marginBottom:3,
      }}>
        {label}
      </label>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key==='Enter' && onEnter?.()}
        placeholder={placeholder}
        style={inputStyle}
      />
    </div>
  )
}

// ─── Styles ───────────────────────────────────────────────────

const panelStyle = {
  position:      'fixed',
  top:           60,
  right:         12,
  width:         270,
  maxHeight:     'calc(100vh - 80px)',
  background:    'var(--lb-surface)',
  border:        '1px solid var(--lb-border)',
  borderRadius:  10,
  zIndex:        40,
  display:       'flex',
  flexDirection: 'column',
  boxShadow:     '0 4px 20px rgba(0,0,0,.1)',
}

const headerStyle = {
  padding:      '10px 12px',
  borderBottom: '1px solid var(--lb-border)',
  display:      'flex',
  alignItems:   'center',
  gap:          8,
  flexShrink:   0,
}

const closeBtn = {
  background:'transparent', border:'none',
  color:'var(--lb-muted)', cursor:'pointer', fontSize:14,
}

const inputStyle = {
  width:'100%', padding:'6px 8px',
  background:'var(--lb-bg)',
  border:'1px solid var(--lb-border)',
  borderRadius:4, color:'var(--lb-text)',
  fontSize:10, fontFamily:'var(--font-ui)',
  outline:'none', boxSizing:'border-box',
}

const primaryBtnStyle = {
  width:'100%', padding:'7px 0', marginTop:4,
  borderRadius:4, border:'none',
  background:'var(--lb-text)', color:'#fff',
  fontSize:10, fontWeight:600, cursor:'pointer',
  fontFamily:'var(--font-ui)',
}

const dangerBtnStyle = {
  padding:'4px 10px', borderRadius:4,
  border:'1px solid #fecaca',
  background:'transparent', color:'#dc2626',
  fontSize:9, cursor:'pointer', fontFamily:'var(--font-ui)',
}