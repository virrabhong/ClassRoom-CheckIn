import { useEffect, useState } from 'react'
import { api } from '../data'
import type { Look } from '../lib/types'

type Face = { name: string; bg: string; skin: string; ears?: 'round' | 'point' | 'long' | 'flop' | 'tuft'; inner?: string; extra?: 'panda' | 'snout' | 'beak' | 'frog' | 'owl' | 'muzzle' | 'nose' }
export const FACES: Record<string, Face> = {
  cat: { name: 'แมว', bg: '#F9E3E8', skin: '#F0B27A', ears: 'point', inner: '#F9D5C0' },
  dog: { name: 'หมา', bg: '#DCE7D8', skin: '#D9A66C', ears: 'flop', inner: '#8A5A33', extra: 'muzzle' },
  rabbit: { name: 'กระต่าย', bg: '#E3DDF0', skin: '#FFFFFF', ears: 'long', inner: '#F2BCC9' },
  bear: { name: 'หมี', bg: '#FAEDC0', skin: '#A9744A', ears: 'round', inner: '#D3A47C', extra: 'muzzle' },
  panda: { name: 'แพนด้า', bg: '#DCE7D8', skin: '#FFFFFF', ears: 'round', inner: '#33403A', extra: 'panda' },
  fox: { name: 'จิ้งจอก', bg: '#E3EDF5', skin: '#E58A4E', ears: 'point', inner: '#5B3A26', extra: 'muzzle' },
  frog: { name: 'กบ', bg: '#F9E3E8', skin: '#8DBB7A', extra: 'frog' },
  chick: { name: 'ลูกเจี๊ยบ', bg: '#E3EDF5', skin: '#F6D55C', ears: 'tuft', extra: 'beak' },
  koala: { name: 'โคอาลา', bg: '#FAEDC0', skin: '#A7B1B8', ears: 'round', inner: '#E8C9D2', extra: 'nose' },
  pig: { name: 'หมู', bg: '#DCE7D8', skin: '#F4B6C2', ears: 'point', inner: '#E08FA2', extra: 'snout' },
  owl: { name: 'นกฮูก', bg: '#E3DDF0', skin: '#A5845F', ears: 'point', inner: '#7C5F41', extra: 'owl' },
  mouse: { name: 'หนู', bg: '#FAEDC0', skin: '#C3C9CC', ears: 'round', inner: '#F2C6D0' },
}

function FaceArt({ f }: { f: Face }) {
  const eye = f.extra === 'frog' ? 21 : 34
  const pair = (x: number, draw: (x: number, side: number) => React.ReactNode) => <>{draw(32 - x, -1)}{draw(32 + x, 1)}</>
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" fill={f.bg} />
      {f.ears === 'round' && pair(16, (x) => <g key={x}><circle cx={x} cy="20" r="9" fill={f.extra === 'panda' ? f.inner : f.skin} /><circle cx={x} cy="20" r="5" fill={f.inner} /></g>)}
      {f.ears === 'long' && pair(9, (x, s) => <g key={x} transform={`rotate(${s * 8} ${x} 28)`}><ellipse cx={x} cy="16" rx="6" ry="14" fill={f.skin} /><ellipse cx={x} cy="17" rx="3" ry="10" fill={f.inner} /></g>)}
      {f.ears === 'point' && pair(14, (x, s) => <g key={x}><path d={`M${x - 9} 27L${x + s * 5} 8L${x + 9} 27z`} fill={f.skin} stroke={f.skin} strokeWidth="3" strokeLinejoin="round" /><path d={`M${x - 4} 25L${x + s * 4} 14L${x + 5} 25z`} fill={f.inner} /></g>)}
      {f.ears === 'tuft' && <path d="M32 18c-2-5-6-6-7-5M32 18c0-6 2-9 4-9M32 18c2-4 6-5 8-3" stroke="#D9A62E" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
      {f.extra === 'frog' && pair(12, (x) => <circle key={x} cx={x} cy="21" r="9" fill={f.skin} />)}
      <ellipse cx="32" cy="37" rx="21" ry="19" fill={f.skin} />
      {f.ears === 'flop' && pair(19, (x, s) => <ellipse key={x} cx={x} cy="32" rx="6.5" ry="14" fill={f.inner} transform={`rotate(${s * -14} ${x} 32)`} />)}
      {f.extra === 'panda' && pair(9, (x, s) => <ellipse key={x} cx={x} cy="34" rx="5.5" ry="7" fill="#33403A" transform={`rotate(${s * -20} ${x} 34)`} />)}
      {f.extra === 'owl' && pair(9, (x) => <circle key={x} cx={x} cy="34" r="8" fill="#FBF3E4" />)}
      {f.extra === 'frog' && pair(12, (x) => <circle key={x} cx={x} cy="21" r="5.5" fill="#fff" />)}
      {(f.extra === 'muzzle') && <ellipse cx="32" cy="44" rx="10" ry="8" fill="#FBEFE0" />}
      {pair(f.extra === 'frog' ? 12 : 9, (x) => <circle key={x} cx={x} cy={eye} r="2.8" fill={f.extra === 'panda' ? '#fff' : '#26352D'} />)}
      {f.extra === 'snout' ? <><ellipse cx="32" cy="42" rx="8" ry="6" fill="#E08FA2" /><circle cx="29" cy="42" r="1.6" fill="#8E4A5A" /><circle cx="35" cy="42" r="1.6" fill="#8E4A5A" /></>
        : f.extra === 'beak' || f.extra === 'owl' ? <path d="M27 40h10l-5 7z" fill="#E8893A" />
        : f.extra === 'frog' ? <path d="M22 40q10 9 20 0" stroke="#3F5F3B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        : <><ellipse cx="32" cy="40.5" rx={f.extra === 'nose' ? 4.5 : 3} ry={f.extra === 'nose' ? 6 : 2.2} fill="#4A3A36" />
          <path d="M27.500 46q2.300 2.500 4.500 0q2.300 2.500 4.500 0" stroke="#4A3A36" strokeWidth="1.8" fill="none" strokeLinecap="round" /></>}
      {pair(15, (x) => <circle key={x} cx={x} cy="42" r="3" fill="#EE9AA9" opacity=".55" />)}
    </svg>
  )
}

const TINTS = ['#DCE7D8', '#F9E3E8', '#FAEDC0', '#E3DDF0', '#E3EDF5']
const firstLetter = (s: string) => s.match(/[ก-ฮA-Za-z0-9]/)?.[0]?.toUpperCase() ?? '?'

export function Avatar({ who, size = 40, preview }: {
  who: Look & { display_name: string; nickname?: string | null }; size?: number; preview?: string | null
}) {
  const [url, setUrl] = useState<{ path: string; url: string | null }>()
  const path = who.photo_path
  useEffect(() => {
    if (!path || preview) return
    let live = true
    api.photoUrl(path).then((u) => live && setUrl({ path, url: u }), () => {})
    return () => { live = false }
  }, [path, preview])
  const src = preview ?? (path && url?.path === path ? url.url : null)
  const face = who.avatar_key ? FACES[who.avatar_key] : undefined
  const name = who.nickname || who.display_name
  return (
    <span className="avatar" style={{ width: size, height: size }} aria-hidden="true">
      {src ? <img src={src} alt="" onError={() => path && setUrl({ path, url: null })} />
        : face ? <FaceArt f={face} />
        : <span className="initial" style={{ background: TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 5], fontSize: size * 0.46 }}>{firstLetter(name)}</span>}
    </span>
  )
}
