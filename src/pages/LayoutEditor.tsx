import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useBlocker, useNavigate, useParams, useSearchParams, Navigate } from 'react-router'
import { useApp } from '../app'
import { Icon } from '../components/icons'
import { byLayer, hitLayer, RoomView, SeatArt, seatStyle, ZoomBar } from '../components/Room'
import { ErrorLine, Loading, Modal, useAction, useLoad } from '../components/ui'
import { api } from '../data'
import { box, clamp, clampSeat, freeSpot, groupTable, isTable, KIND, nearestTable, newId, overlappingSeats, SEAT_NAME, snap, TEMPLATES } from '../lib/plan'
import type { ObjectKind, Plan, RoomObject, Seat, SeatType } from '../lib/types'

export function LayoutEditor() {
  const { id } = useParams()
  const [query] = useSearchParams()
  const { room, teacher } = useApp()
  const { data, error, reload } = useLoad(() => api.layouts(room.id), [room.id])
  const template = useMemo(() => (TEMPLATES[Number(query.get('t'))] ?? TEMPLATES[0]), [query])
  const fresh = useMemo(() => template.make(), [template])
  if (!teacher) return <Navigate to="/layouts" replace />
  if (!data) return <Loading error={error} retry={reload} />
  if (id === 'new') return <Editor name={data.some((l) => l.name === template.name) ? `${template.name} ${data.length + 1}` : template.name} plan={fresh} isNew />
  const layout = data.find((l) => l.id === id)
  return layout ? <Editor key={layout.version_id} id={layout.id} name={layout.name} plan={layout.plan} /> : <Navigate to="/layouts" replace />
}

type Sel = { kind: 'seat' | 'object'; id: string } | null
const TYPES: SeatType[] = ['chair', 'wheelchair', 'floor', 'off']
const DECOR = (Object.keys(KIND) as ObjectKind[]).filter((k) => !isTable(k))

function moveObject(p: Plan, id: string, x: number, y: number): Plan {
  const o = p.objects.find((q) => q.id === id)!, b = box(o)
  const nx = clamp(snap(x), 10, p.width - 10 - b.w) , ny = clamp(snap(y), 10, p.height - 10 - b.h)
  let dx = nx - b.x, dy = ny - b.y
  const own = isTable(o.kind) ? p.seats.filter((s) => s.table === id) : []
  // The table stops where its own seats would leave the room, so the group keeps its shape.
  for (const s of own) {
    dx = clamp(dx, Math.min(0, 42 - s.x), Math.max(0, p.width - 42 - s.x))
    dy = clamp(dy, Math.min(0, 42 - s.y), Math.max(0, p.height - 42 - s.y))
  }
  return {
    ...p,
    objects: p.objects.map((q) => (q.id === id ? { ...q, x: q.x + dx, y: q.y + dy } : q)),
    seats: own.length ? p.seats.map((s) => (s.table === id ? { ...s, x: s.x + dx, y: s.y + dy } : s)) : p.seats,
  }
}

function Editor({ id, name: startName, plan: start, isNew }: { id?: string; name: string; plan: Plan; isNew?: boolean }) {
  const { room, refresh } = useApp()
  const go = useNavigate()
  const [hist, setHist] = useState({ past: [] as Plan[], now: start, next: [] as Plan[] })
  const [draft, setDraft] = useState<Plan | null>(null) // while dragging
  const [name, setName] = useState(startName)
  const [zoom, setZoom] = useState(1)
  const [sel, setSel] = useState<Sel>(null)
  const [menu, setMenu] = useState<'table' | 'decor' | null>(null)
  const { busy, error, act } = useAction()
  const plan = draft ?? hist.now
  const saved = useRef(false)
  const dirty = isNew || hist.now !== start || name !== startName
  const scale = useRef(1), scroll = useRef<HTMLDivElement>(null)
  const drag = useRef<{ sel: NonNullable<Sel>; sx: number; sy: number; ox: number; oy: number; moved: boolean; last: Plan } | null>(null)

  const blocker = useBlocker(() => dirty && !saved.current)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty && !saved.current) e.preventDefault() }
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [dirty])

  const commit = (p: Plan) => { setHist((h) => (p === h.now ? h : { past: [...h.past.slice(-49), h.now], now: p, next: [] })); setDraft(null) }
  const undo = () => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next] } : h))
  const redo = () => setHist((h) => (h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h))

  const seat = sel?.kind === 'seat' ? plan.seats.find((s) => s.id === sel.id) : undefined
  const object = sel?.kind === 'object' ? plan.objects.find((o) => o.id === sel.id) : undefined
  const bad = useMemo(() => overlappingSeats(plan.seats), [plan.seats])

  const place = (p: Plan, s: NonNullable<Sel>, x: number, y: number): Plan => s.kind === 'object' ? moveObject(p, s.id, x, y)
    : { ...p, seats: p.seats.map((q) => (q.id === s.id ? { ...q, ...clampSeat(p, x, y) } : q)) }
  const settle = (p: Plan, s: NonNullable<Sel>): Plan => s.kind === 'object' ? p
    : { ...p, seats: p.seats.map((q) => (q.id === s.id ? { ...q, table: nearestTable(q, p.objects) } : q)) }

  const down = (s: NonNullable<Sel>, x: number, y: number) => (e: PointerEvent) => {
    if (e.button || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { sel: s, sx: e.clientX, sy: e.clientY, ox: x, oy: y, moved: false, last: hist.now }
    setSel(s)
  }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy
    if (!d.moved && Math.hypot(dx, dy) < 6) return // a tap, not a drag
    d.moved = true
    d.last = place(hist.now, d.sel, d.ox + dx / scale.current, d.oy + dy / scale.current)
    setDraft(d.last)
  }
  const up = () => { const d = drag.current; drag.current = null; if (d?.moved) commit(settle(d.last, d.sel)); else setDraft(null) }
  const stop = () => { drag.current = null; setDraft(null) }

  const remove = () => {
    if (!sel) return
    commit(sel.kind === 'seat' ? { ...plan, seats: plan.seats.filter((s) => s.id !== sel.id) }
      : { ...plan, objects: plan.objects.filter((o) => o.id !== sel.id), seats: plan.seats.map((s) => (s.table === sel.id ? { ...s, table: null } : s)) })
    setSel(null)
  }
  const keys = (s: NonNullable<Sel>, x: number, y: number) => (e: KeyboardEvent) => {
    const step = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, number[]>)[e.key]
    if (step) { e.preventDefault(); setSel(s); commit(settle(place(plan, s, x + step[0], y + step[1]), s)) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove() }
  }

  /** Middle of what is visible now, so new items appear on screen. */
  const middle = () => {
    const el = scroll.current!
    return {
      x: Math.min(plan.width, (el.scrollLeft + el.clientWidth / 2) / scale.current),
      y: Math.min(plan.height, (el.scrollTop + el.clientHeight / 2) / scale.current),
    }
  }
  const addSeat = (type: SeatType) => {
    const m = middle(), at = freeSpot(plan, m.x, m.y)
    let n = plan.seats.length + 1
    while (plan.seats.some((s) => s.label === `ที่ ${n}`)) n++
    const s: Seat = { id: newId(), label: `ที่ ${n}`, ...at, r: 0, type, table: nearestTable(at, plan.objects) }
    commit({ ...plan, seats: [...plan.seats, s] })
    setSel({ kind: 'seat', id: s.id })
  }
  const addObject = (kind: ObjectKind) => {
    const m = middle(), { w, h, label } = KIND[kind], o: RoomObject = { id: newId(), kind, label, w, h, r: 0, x: 0, y: 0 }
    commit(moveObject({ ...plan, objects: [...plan.objects, o] }, o.id, m.x - w / 2, m.y - h / 2))
    setSel({ kind: 'object', id: o.id }); setMenu(null)
  }
  const addGroup = () => {
    const m = middle()
    const n = plan.objects.filter((o) => isTable(o.kind)).length + 1
    const { t, seats } = groupTable(`โต๊ะกลุ่ม ${n}`, clamp(snap(m.x - 72), 10, plan.width - 154), clamp(snap(m.y - 38), 72, plan.height - 148))
    commit({ ...plan, objects: [...plan.objects, t], seats: [...plan.seats, ...seats] })
    setSel({ kind: 'object', id: t.id }); setMenu(null)
  }
  const setSeat = (c: Partial<Seat>) => commit({ ...plan, seats: plan.seats.map((s) => (s.id === seat!.id ? { ...s, ...c } : s)) })
  const setObject = (c: Partial<RoomObject>) => {
    const p = { ...plan, objects: plan.objects.map((o) => (o.id === object!.id ? { ...o, ...c } : o)) }
    const b = box(p.objects.find((o) => o.id === object!.id)!)
    commit(moveObject(p, object!.id, b.x, b.y)) // keep it inside the room
  }
  const problem = bad.size ? 'มีที่นั่งซ้อนกัน (กรอบแดง) ขยับให้ห่างกันก่อนบันทึก' : !name.trim() ? 'ใส่ชื่อผังก่อนบันทึก' : null
  const save = () => act(async () => {
    await api.saveLayout(room, { id, name: name.trim(), plan: hist.now })
    saved.current = true
    await refresh()
    go('/layouts')
  })

  return (
    <main className="attend editor">
      <header className="editor-head">
        <span className="badge butter">โหมดจัดห้อง</span>
        <input aria-label="ชื่อผัง" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <button className="icon-btn" aria-label="ย้อนกลับ" disabled={!hist.past.length} onClick={undo}><Icon name="undo" /></button>
        <button className="icon-btn" aria-label="ทำซ้ำ" disabled={!hist.next.length} onClick={redo}><Icon name="redo" /></button>
        <button className="btn cancel" onClick={() => go('/layouts')}>ยกเลิก</button>
        <button className="btn primary" disabled={busy || !!problem || !dirty} onClick={save}>บันทึกผัง</button>
      </header>
      <div className="tools" role="toolbar" aria-label="เพิ่มของในห้อง">
        <button className="btn" onClick={() => setMenu('table')}><Icon name="plus" size={18} />โต๊ะ</button>
        {(['chair', 'wheelchair', 'floor'] as SeatType[]).map((t) => <button key={t} className="btn" onClick={() => addSeat(t)}><SeatArt type={t} />{SEAT_NAME[t]}</button>)}
        <button className="btn" onClick={() => setMenu('decor')}><Icon name="plus" size={18} />ของในห้อง</button>
      </div>
      {problem && <p className="error" role="status">{problem}</p>}
      <ErrorLine text={error} />
      <div className="attend-body">
        <RoomView plan={plan} zoom={zoom} label="พื้นที่จัดห้อง" scaleRef={scale} scrollRef={scroll}>
          <div className="deselect" onClick={() => setSel(null)} />
          {byLayer(plan.objects).map((o) => {
            const b = box(o), s = { kind: 'object' as const, id: o.id }
            return <button key={o.id} type="button" className={`grab z${hitLayer(o)}${object?.id === o.id ? ' on' : ''}`} style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
              aria-label={`${KIND[o.kind].name} ${o.label}`} aria-pressed={object?.id === o.id} onClick={() => setSel(s)}
              onPointerDown={down(s, b.x, b.y)} onPointerMove={move} onPointerUp={up} onPointerCancel={stop} onKeyDown={keys(s, b.x, b.y)} />
          })}
          {plan.seats.map((q) => {
            const s = { kind: 'seat' as const, id: q.id }
            return <button key={q.id} type="button" className={`seat grab-seat${seat?.id === q.id ? ' hot' : ''}${bad.has(q.id) ? ' bad' : ''}`} style={seatStyle(q)}
              aria-label={`${q.label} ${SEAT_NAME[q.type]}${bad.has(q.id) ? ' ซ้อนกับที่นั่งอื่น' : ''}`} aria-pressed={seat?.id === q.id} onClick={() => setSel(s)}
              onPointerDown={down(s, q.x, q.y)} onPointerMove={move} onPointerUp={up} onPointerCancel={stop} onKeyDown={keys(s, q.x, q.y)}>
              <SeatArt type={q.type} r={q.r} /></button>
          })}
        </RoomView>
        <aside className="props" aria-label="รายละเอียด">
          <div className="panel-head"><h2>{seat ? seat.label : object ? KIND[object.kind].name : 'จัดห้อง'}</h2><ZoomBar zoom={zoom} onZoom={setZoom} /></div>
          {!seat && !object && <p className="hint">แตะโต๊ะหรือที่นั่งเพื่อแก้ไข ลากเพื่อย้าย เก้าอี้ที่อยู่ติดโต๊ะจะย้ายไปพร้อมโต๊ะ</p>}
          {seat && <>
            <div className="types" role="group" aria-label="ชนิดที่นั่ง">{TYPES.map((t) => (
              <button key={t} type="button" aria-pressed={seat.type === t} onClick={() => setSeat({ type: t })}><SeatArt type={t} />{SEAT_NAME[t]}</button>))}</div>
            <Field key={`l${seat.id}${seat.label}`} label="ชื่อที่นั่ง" value={seat.label} onSave={(v) => setSeat({ label: v || seat.label })} />
            <div className="pair"><Num key={`x${seat.x}`} label="ซ้าย" value={seat.x} onSave={(v) => setSeat(clampSeat(plan, v, seat.y))} /><Num key={`y${seat.y}`} label="บน" value={seat.y} onSave={(v) => setSeat(clampSeat(plan, seat.x, v))} /></div>
            <div className="actions start">
              {seat.type === 'chair' && <button className="btn" onClick={() => setSeat({ r: (seat.r + 45) % 360 })}><Icon name="rotate" size={18} />หมุน</button>}
              <button className="btn" onClick={remove}><Icon name="trash" size={18} />ลบ</button></div>
          </>}
          {object && <>
            <Field key={`l${object.id}${object.label}`} label="ป้ายชื่อ" value={object.label} onSave={(v) => setObject({ label: v })} />
            <div className="pair"><Num key={`w${object.id}${object.w}`} label="กว้าง" value={object.w} onSave={(v) => setObject({ w: clamp(v, 20, 700) })} /><Num key={`h${object.id}${object.h}`} label="ยาว" value={object.h} onSave={(v) => setObject({ h: clamp(v, 20, 580) })} /></div>
            <div className="actions start">
              <button className="btn" onClick={() => setObject({ r: (object.r + 90) % 360 })}><Icon name="rotate" size={18} />หมุน</button>
              <button className="btn" onClick={remove}><Icon name="trash" size={18} />ลบ</button></div>
          </>}
          {!isNew && <p className="hint foot">คาบที่เปิดอยู่และประวัติเดิมยังใช้ผังก่อนแก้</p>}
        </aside>
      </div>
      {menu && <Modal title={menu === 'table' ? 'เพิ่มโต๊ะ' : 'เพิ่มของในห้อง'} onClose={() => setMenu(null)}>
        <div className="choices">
          {menu === 'table' && <button className="btn" onClick={addGroup}>โต๊ะพร้อม 4 ที่นั่ง</button>}
          {(menu === 'table' ? (['table', 'round', 'kidney'] as ObjectKind[]) : DECOR).map((k) => <button key={k} className="btn" onClick={() => addObject(k)}>{KIND[k].name}</button>)}
        </div></Modal>}
      {blocker.state === 'blocked' && <Modal title="ยังไม่ได้บันทึกผัง" onClose={() => blocker.reset()}>
        <div className="stack"><p>ถ้าออกตอนนี้ สิ่งที่แก้ไว้จะหายไป</p><div className="actions">
          <button className="btn danger" onClick={() => blocker.proceed()}>ออกโดยไม่บันทึก</button><button className="btn primary" onClick={() => blocker.reset()}>แก้ต่อ</button></div></div></Modal>}
    </main>
  )
}

/** Text saved when leaving the box or pressing Enter, so typing is one undo step. */
function Field({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const done = (v: string) => { if (v.trim() !== value) onSave(v.trim()) }
  return <label>{label}<input defaultValue={value} maxLength={40} onBlur={(e) => done(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
}
function Num({ label, value, onSave }: { label: string; value: number; onSave: (v: number) => void }) {
  return <label>{label}<input type="number" inputMode="numeric" defaultValue={value}
    onBlur={(e) => { const v = Math.round(e.target.valueAsNumber); if (Number.isFinite(v) && v !== value) onSave(v); else e.target.value = String(value) }}
    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
}
