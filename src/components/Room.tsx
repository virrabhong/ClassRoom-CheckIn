import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { isTable, SEAT } from '../lib/plan'
import type { Plan, RoomObject, SeatType } from '../lib/types'
import { Icon } from './icons'

const WOOD = { fill: '#EBCFA2', stroke: '#C6A274', strokeWidth: 1.5 }
const DOTS = ['#E9BDC8', '#C3D6BD', '#F2D77F', '#F9EDF0']
const BINS = ['#E9BDC8', '#C3D6BD', '#F2D77F', '#CFC6E6']
const BOOKS = ['#C96E6E', '#7C9CB8', '#F2D77F', '#789B72', '#B7A9D6']
const range = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => i)

function Art({ o: { kind, w, h, x } }: { o: RoomObject }) {
  switch (kind) {
    case 'table': return <rect width={w} height={h} rx="8" {...WOOD} filter="url(#sh)" />
    case 'round': return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...WOOD} filter="url(#sh)" />
    case 'kidney': return (
      <g transform={`scale(${w / 144} ${h / 96})`}>
        <path d="M0 72A72 72 0 0 1 144 72A23 23 0 0 1 98 72A26 26 0 0 0 46 72A23 23 0 0 1 0 72z" {...WOOD} filter="url(#sh)" />
      </g>)
    case 'teacher': return <><rect x={w / 2 - 22} width="44" height="30" rx="10" fill="#5E6B72" /><rect y="32" width={w} height={h - 32} rx="6" {...WOOD} filter="url(#sh)" /></>
    case 'board': return <rect width={w} height={h} rx="5" fill="#26352D" filter="url(#sh)" />
    case 'rug': return <><rect width={w} height={h} rx="10" fill="#DCD6EA" />{range(Math.floor(w / 26)).flatMap((c) => range(Math.floor(h / 24)).map((r) =>
      <circle key={`${c}-${r}`} cx={c * 26 + 20} cy={r * 24 + 12} r="6" fill={DOTS[(c * 3 + r * 5 + ((c * r) % 3)) % 4]} />))}</>
    case 'circle': return <><ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill="#F3D5DC" /><ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 10} ry={h / 2 - 10} fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="4 6" /></>
    case 'zone': return <rect width={w} height={h} rx="14" fill={x + w / 2 > 388 ? '#F8EBBE' : '#E3DDF0'} />
    case 'shelf': {
      const tall = h >= w, n = Math.floor(((tall ? h : w) - 8) / 30)
      return <><rect width={w} height={h} rx="4" {...WOOD} filter="url(#sh)" />{range(n).map((i) =>
        <rect key={i} x={tall ? 4 : 8 + i * 30} y={tall ? 8 + i * 30 : 4} width={tall ? w - 8 : 22} height={tall ? 22 : h - 8} rx="3" fill={BINS[i % 4]} />)}</>
    }
    case 'books': return <><rect width={w} height={h} rx="4" {...WOOD} filter="url(#sh)" />{range(Math.floor((w - 10) / 11)).map((i) =>
      <rect key={i} x={7 + i * 11} y="6" width="8" height={h - 12} rx="1" fill={BOOKS[i % 5]} />)}</>
    case 'cart': return <><rect width={w} height={h} rx="6" fill="#6B757A" filter="url(#sh)" /><rect x="8" y="8" width={w * 0.33} height="18" rx="3" fill="#CFE0EA" /><rect x={w * 0.53} y="8" width={w * 0.36} height="18" rx="3" fill="#F2D77F" /></>
    case 'sink': return <><rect width={w} height={h} rx="6" fill="#C9D2D3" filter="url(#sh)" /><rect x="8" y={h * 0.2} width={w - 16} height={h * 0.4} rx="6" fill="#EEF3F3" /></>
    case 'lockers': return <>{range(Math.floor(w / 34)).map((i) => <rect key={i} x={i * 34} width="32" height={h} rx="3" fill="#EBCFA2" stroke="#C6A274" />)}</>
    case 'door': return <rect width={w} height={h - 6} rx="10" fill="#DCE7D8" />
    case 'plant': return <g transform={`translate(${w / 2} ${h / 2}) scale(${Math.min(w, h) / 34})`}><circle r="9" fill="#C98F6B" />{range(7).map((i) =>
      <ellipse key={i} cy="-9" rx="4.300" ry="9" fill={i % 2 ? '#7FA277' : '#547650'} transform={`rotate(${i * 51.4})`} />)}</g>
  }
}

function Label({ o }: { o: RoomObject }) {
  if (!o.label) return null
  const { kind, w, h } = o
  const upright = kind === 'shelf' && h > w
  // Labels sit where seats and furniture do not cover them.
  const y = kind === 'teacher' ? 32 + (h - 32) / 2 : kind === 'zone' ? h - 18 : kind === 'cart' ? h + 14 : kind === 'sink' ? h + 14
    : kind === 'kidney' ? h * 0.3 : kind === 'door' ? h / 2 - 3 : h / 2
  const x = upright ? (o.x > 388 ? -14 : w + 14) : kind === 'lockers' ? w + 40 : w / 2
  const at = kind === 'lockers' ? h / 2 : y
  const turn = upright ? -90 : o.r % 360 === 180 ? 180 : 0
  return (
    <>
      {kind === 'rug' && <rect x={w / 2 - 62} y={h / 2 - 12} width="124" height="24" rx="12" fill="#fff" />}
      <text x={x} y={at} textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight="600"
        fill={kind === 'board' ? '#fff' : '#5B4A33'} transform={turn ? `rotate(${turn} ${x} ${at})` : undefined}>{o.label}</text>
    </>
  )
}

const LAYER = (o: RoomObject) => (o.kind === 'zone' ? 0 : o.kind === 'rug' || o.kind === 'circle' ? 1 : 2)
export const byLayer = (objects: RoomObject[]) => [...objects].sort((a, b) => LAYER(a) - LAYER(b))
export const hitLayer = (o: RoomObject) => (isTable(o.kind) ? 3 : LAYER(o))

/** Everything that is only a picture. Seats are separate, real buttons on top. */
export const RoomArt = memo(({ plan }: { plan: Plan }) => (
  <svg width={plan.width} height={plan.height} viewBox={`0 0 ${plan.width} ${plan.height}`} aria-hidden="true" className="room-art">
    <defs>
      <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#6B5232" floodOpacity=".25" /></filter>
      <pattern id="tile" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#E9DBC5" /></pattern>
    </defs>
    <rect width={plan.width} height={plan.height} rx="20" fill="#D9C6A6" />
    <rect x="10" y="10" width={plan.width - 20} height={plan.height - 20} rx="12" fill="#F6EDDF" />
    <rect x="10" y="10" width={plan.width - 20} height={plan.height - 20} rx="12" fill="url(#tile)" />
    {[170, 534].map((x) => <rect key={x} x={x} y="2" width="72" height="6" rx="3" fill="#BFD9E8" />)}
    {byLayer(plan.objects).map((o) => (
      <g key={o.id} transform={`translate(${o.x} ${o.y}) rotate(${o.r} ${o.w / 2} ${o.h / 2})`}><Art o={o} /><Label o={o} /></g>
    ))}
  </svg>
))

export function SeatArt({ type, busy, r = 0 }: { type: SeatType; busy?: boolean; r?: number }) {
  const line = busy ? '#3F5F3B' : type === 'floor' ? '#A65B6D' : '#547650'
  return (
    <svg width={SEAT} height={SEAT} viewBox="0 0 64 64" aria-hidden="true" style={{ transform: type === 'chair' ? `rotate(${r}deg)` : undefined }}>
      {type === 'chair' && <><rect x="8" y="4" width="48" height="13" rx="6" fill={busy ? '#3F5F3B' : '#B9CDB3'} stroke={line} strokeWidth="1.5" /><rect x="6" y="11" width="52" height="46" rx="12" fill={busy ? '#547650' : '#fff'} stroke={line} strokeWidth="1.5" /></>}
      {type === 'floor' && <><rect x="5" y="5" width="54" height="54" rx="21" fill={busy ? '#547650' : '#F9EDF0'} stroke={line} strokeWidth="1.5" />{!busy && <circle cx="32" cy="32" r="3" fill="#A65B6D" />}</>}
      {type === 'wheelchair' && (busy
        ? <><rect x="1" y="14" width="8" height="38" rx="4" fill="#26352D" /><rect x="55" y="14" width="8" height="38" rx="4" fill="#26352D" /><rect x="7" y="6" width="50" height="52" rx="10" fill="#3F6383" /></>
        : <><rect x="4" y="4" width="56" height="56" rx="10" fill="#E3EDF5" stroke="#3F6383" strokeWidth="2" strokeDasharray="5 4" /><Wheelchair /></>)}
      {type === 'off' && <><rect x="6" y="8" width="52" height="48" rx="12" fill="#EFEBE2" stroke="#8A8272" strokeWidth="1.5" strokeDasharray="4 4" /><path d="M20 20l24 24M44 20L20 44" stroke="#8A8272" strokeWidth="2.5" strokeLinecap="round" /></>}
    </svg>
  )
}
const Wheelchair = () => (
  <g fill="none" stroke="#3F6383" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="31" cy="17" r="3.5" /><path d="M31 23v11h10l5 10" /><path d="M31 28h8" /><path d="M26 31a10 10 0 1 0 13 13" />
  </g>
)

export const seatStyle = (s: { x: number; y: number }): CSSProperties => ({ left: s.x - SEAT / 2, top: s.y - SEAT / 2 })

/** Scrollable, zoomable room. Children use room coordinates, so taps always land where they are drawn. */
export function RoomView({ plan, children, label, zoom, scaleRef, scrollRef }: {
  plan: Plan; children: ReactNode; label: string; zoom: number; scaleRef?: { current: number }; scrollRef?: React.RefObject<HTMLDivElement | null>
}) {
  const own = useRef<HTMLDivElement>(null), box = scrollRef ?? own
  const [fit, setFit] = useState(1)
  useEffect(() => {
    const el = box.current!
    const measure = () => {
      const f = Math.min(el.clientWidth / plan.width, el.clientHeight / plan.height)
      setFit(Math.max(0.8, Math.min(1.6, f))) // below 0.8 seats get too small to tap
    }
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [plan.width, plan.height, box])
  const scale = fit * zoom
  if (scaleRef) scaleRef.current = scale
  return (
    <section className="room" aria-label={label}>
      <div className="room-scroll" ref={box}>
        <div className="room-size" style={{ width: plan.width * scale, height: plan.height * scale }}>
          <div className="room-in" style={{ width: plan.width, height: plan.height, transform: `scale(${scale})` }}>
            <RoomArt plan={plan} />
            {children}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Lives in the side panel, not over the room, so it never covers a seat. */
export function ZoomBar({ zoom, onZoom }: { zoom: number; onZoom: (z: number) => void }) {
  const step = (d: number) => onZoom(Math.max(0.6, Math.min(2.2, +(zoom + d).toFixed(1))))
  return (
    <div className="zoom" role="group" aria-label="ขยายผัง">
      <button type="button" aria-label="ย่อผัง" disabled={zoom <= 0.6} onClick={() => step(-0.2)}><Icon name="minus" size={20} /></button>
      <button type="button" aria-label={`ขนาดผัง ${Math.round(zoom * 100)}% กดเพื่อกลับเป็น 100%`} onClick={() => onZoom(1)}>{Math.round(zoom * 100)}%</button>
      <button type="button" aria-label="ขยายผัง" disabled={zoom >= 2.2} onClick={() => step(0.2)}><Icon name="plus" size={20} /></button>
    </div>
  )
}

export function Thumb({ plan }: { plan: Plan }) {
  return (
    <svg viewBox={`0 0 ${plan.width} ${plan.height}`} className="thumb" aria-hidden="true">
      <rect width={plan.width} height={plan.height} rx="20" fill="#F6EDDF" stroke="#D9C6A6" strokeWidth="10" />
      {byLayer(plan.objects).map((o) => <g key={o.id} transform={`translate(${o.x} ${o.y}) rotate(${o.r} ${o.w / 2} ${o.h / 2})`}>
        <rect width={o.w} height={o.h} rx="10" fill={isTable(o.kind) || o.kind === 'teacher' ? '#EBCFA2' : LAYER(o) < 2 ? '#EDE3EC' : '#D8CDB8'} /></g>)}
      {plan.seats.map((s) => <rect key={s.id} x={s.x - 26} y={s.y - 26} width="52" height="52" rx="14"
        fill={s.type === 'wheelchair' ? '#3F6383' : s.type === 'floor' ? '#D48A9B' : s.type === 'off' ? '#C9C3B4' : '#7FA277'} />)}
    </svg>
  )
}
