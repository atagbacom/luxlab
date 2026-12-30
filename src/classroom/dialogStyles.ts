import type React from 'react'

// Styles communs aux fenêtres Classe et Atelier.
const notice: React.CSSProperties = { margin: 0, padding: '10px 12px', borderRadius: 8, fontSize: 14, lineHeight: 1.5 }

export const S: Record<string, React.CSSProperties> = {
  backdrop: { position: 'fixed', inset: 0, zIndex: 600, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 },
  dialog: { width: 'min(560px, 100%)', maxHeight: '88dvh', display: 'flex', flexDirection: 'column', background: 'var(--surface-1)', color: 'var(--text-primary)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'hidden' },
  head: { display: 'flex', borderBottom: '1px solid var(--border)' },
  tabs: { display: 'flex', flex: 1 },
  tab: { flex: 1, minHeight: 48, background: 'none', border: 0, borderBottom: '2px solid transparent', color: 'var(--text-secondary)', fontSize: 14, cursor: 'pointer' },
  tabOn: { color: 'var(--text-primary)', borderBottomColor: 'var(--text-accent)' },
  close: { width: 48, background: 'none', border: 0, color: 'var(--text-secondary)', fontSize: 22, cursor: 'pointer' },
  body: { padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 },
  stack: { display: 'flex', flexDirection: 'column', gap: 12 },
  field: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 },
  input: { width: '100%', padding: '10px 12px', background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 16, fontFamily: 'inherit' },
  code: { textTransform: 'uppercase', letterSpacing: '.2em', fontFamily: 'var(--font-mono)' },
  big: { margin: 0, fontSize: 40, fontFamily: 'var(--font-mono)', letterSpacing: '.15em' },
  text: { margin: 0, fontSize: 14, lineHeight: 1.5 },
  note: { ...notice, background: 'var(--surface-2)' },
  ok: { ...notice, background: 'var(--bg-success)', color: 'var(--text-success)' },
  warn: { ...notice, background: 'var(--bg-warning)', color: 'var(--text-warning)' },
  error: { ...notice, background: 'var(--bg-danger)', color: 'var(--text-danger)' },
  primary: { minHeight: 46, padding: '0 16px', background: 'var(--text-accent)', border: 0, borderRadius: 8, color: '#0b1520', fontSize: 15, fontWeight: 600, cursor: 'pointer' },
  secondary: { minHeight: 44, padding: '0 14px', background: 'transparent', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 14, cursor: 'pointer' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  cell: { textAlign: 'left', padding: '8px 6px', borderBottom: '1px solid var(--border)' },
  remove: { width: 36, height: 32, background: 'none', border: 0, color: 'var(--text-secondary)', fontSize: 16, cursor: 'pointer' },
  box: { border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px' },
  summary: { cursor: 'pointer', fontSize: 14 },
}
