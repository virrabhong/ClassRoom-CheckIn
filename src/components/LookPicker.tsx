import { useEffect, useState } from 'react'
import { api } from '../data'
import type { Look } from '../lib/types'
import { Avatar, FACES } from './Avatar'
import { ErrorLine } from './ui'
import { errorText } from '../lib/errors'

/** Square 512px JPEG. Re-drawing also drops location and other data hidden in the original file. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('image_unreadable') })
  const side = Math.min(img.width, img.height), size = Math.min(512, side)
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
  img.close()
  return new Promise((yes, no) => canvas.toBlob((b) => (b ? yes(b) : no(new Error('image_unreadable'))), 'image/jpeg', 0.85))
}

export type LookDraft = Look & { file?: Blob }

/** Uploads a newly chosen photo, saves the record, then removes the photo it replaced. */
export async function saveLook(before: string | null, draft: LookDraft, folder: string, save: (l: Look) => Promise<void>) {
  const photo_path = draft.file ? await api.uploadPhoto(folder, draft.file) : draft.photo_path
  try { await save({ avatar_key: draft.avatar_key, photo_path }) }
  catch (e) {
    if (draft.file && photo_path) await api.removePhoto(photo_path).catch(() => {})
    throw e
  }
  if (before && before !== photo_path) await api.removePhoto(before).catch(() => {})
}

export function LookPicker({ name, value, onChange, photoAllowed = true, children }: {
  name: { display_name: string; nickname: string | null }; value: LookDraft
  onChange: (v: LookDraft) => void; photoAllowed?: boolean; children?: React.ReactNode
}) {
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!value.file) { setPreview(null); return }
    const url = URL.createObjectURL(value.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [value.file])
  const hasPhoto = !!(value.file || value.photo_path)
  const pick = (avatar_key: string | null) => onChange({ avatar_key, photo_path: null })
  return (
    <fieldset className="look">
      <legend>รูปโปรไฟล์</legend>
      <div className="look-top">
        <Avatar who={{ ...name, display_name: name.display_name || '?', ...value }} preview={preview} size={88} />
        <div className="stack tight">
          {children}
          <label className={photoAllowed ? 'btn file' : 'btn file off'}>
            {hasPhoto ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
            <input type="file" accept="image/*" disabled={!photoAllowed} onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setError(null)
              try { onChange({ ...value, file: await shrink(f) }) } catch (x) { setError(errorText(x)) }
            }} />
          </label>
        </div>
      </div>
      <ErrorLine text={error} />
      <p className="hint">หรือเลือก Avatar</p>
      <div className="faces">
        {[null, ...Object.keys(FACES)].map((k) => (
          <button key={k ?? '-'} type="button" aria-pressed={!hasPhoto && value.avatar_key === k}
            aria-label={k ? FACES[k].name : 'ใช้อักษรย่อ'} onClick={() => pick(k)}>
            <Avatar who={{ display_name: name.display_name || '?', nickname: name.nickname, avatar_key: k, photo_path: null }} size={48} />
          </button>
        ))}
      </div>
    </fieldset>
  )
}
