import type React from 'react'

// Styles communs à la galerie de montages et à celle des TP.
export const galleryStyles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 500,
  },
  panel: {
    background: 'var(--surface-1)', border: '0.5px solid var(--border)',
    borderRadius: '12px', width: 'min(880px, 92vw)', maxHeight: '84vh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 18px', borderBottom: '0.5px solid var(--border)',
  },
  title: { fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' },
  closeBtn: {
    width: '26px', height: '26px', background: 'transparent', border: 'none',
    color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '14px', borderRadius: '6px',
  },
  search: {
    margin: '12px 18px 0', padding: '8px 12px', background: 'var(--surface-2)',
    border: '0.5px solid var(--border)', borderRadius: '8px', color: 'var(--text-primary)',
    fontSize: '13px', outline: 'none',
  },
  filters: { display: 'flex', gap: '6px', padding: '10px 18px 0', flexWrap: 'wrap', flexShrink: 0 },
  filter: {
    minHeight: '32px', padding: '0 12px', fontSize: '12px', borderRadius: '16px', cursor: 'pointer',
    background: 'transparent', border: '1px solid var(--border)', color: 'var(--text-secondary)',
  },
  filterOn: { background: 'var(--bg-accent)', borderColor: 'var(--text-accent)', color: 'var(--text-accent)' },
  empty: {
    padding: '32px 18px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px',
  },
  grid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
    gap: '12px', padding: '14px 18px 18px', overflowY: 'auto',
  },
  card: {
    display: 'flex', flexDirection: 'column', gap: '8px',
    background: 'var(--surface-2)', border: '0.5px solid var(--border)',
    borderRadius: '10px', padding: '12px',
  },
  cardTop: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' },
  cardTitle: { fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' },
  certBadge: {
    fontSize: '10px', color: 'var(--text-success)', background: 'var(--bg-success)',
    borderRadius: '50%', width: '16px', height: '16px', display: 'flex',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  cardDesc: { fontSize: '12px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 },
  tagRow: { display: 'flex', flexWrap: 'wrap', gap: '5px' },
  levelBadge: {
    fontSize: '10px', padding: '2px 7px', borderRadius: '5px',
    background: 'var(--bg-accent)', color: 'var(--text-accent)', textTransform: 'capitalize',
  },
  tag: {
    fontSize: '10px', padding: '2px 7px', borderRadius: '5px',
    background: 'var(--surface-3, var(--surface-2))', border: '0.5px solid var(--border)',
    color: 'var(--text-secondary)',
  },
  cardFooter: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' },
  compCount: { fontSize: '10px', color: 'var(--text-secondary)' },
  useBtn: {
    minHeight: '36px', padding: '5px 12px', fontSize: '12px', fontWeight: 500,
    background: 'var(--bg-accent)', color: 'var(--text-accent)',
    border: 'none', borderRadius: '6px', cursor: 'pointer',
  },
  confirmRow: { display: 'flex', alignItems: 'center', gap: '5px' },
  confirmText: { fontSize: '10px', color: 'var(--text-danger)' },
  confirmYes: {
    padding: '3px 7px', fontSize: '10px', background: 'var(--bg-danger)',
    border: 'none', borderRadius: '5px', color: 'var(--text-danger)', cursor: 'pointer',
  },
  confirmNo: {
    padding: '3px 7px', fontSize: '10px', background: 'transparent',
    border: '0.5px solid var(--border)', borderRadius: '5px',
    color: 'var(--text-secondary)', cursor: 'pointer',
  },
}
