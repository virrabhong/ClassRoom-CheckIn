import { expect, test, type Page } from '@playwright/test'

const URL = 'http://localhost:5190/'
const SIZES = { pc: [1440, 900], 'tablet landscape': [1180, 820], 'small tablet landscape': [1024, 768], 'tablet portrait': [820, 1180], mobile: [390, 844], 'small mobile': [360, 640], 'mobile sideways': [844, 390] } as const

async function start(page: Page, time = '09:12') {
  await page.clock.install({ time: new Date(`2026-12-25T${time}:00+07:00`) })
  await page.goto(URL)
  await page.locator('.periods').waitFor()
}
async function nav(page: Page, name: string) {
  const link = page.locator('nav:visible a', { hasText: name }).first()
  if (await link.count()) return link.click()
  await page.getByRole('button', { name: 'เพิ่มเติม' }).click()
  await page.locator('.more a', { hasText: name }).click()
}
const PAGES = [['ภาพรวม', '.periods'], ['เช็คชื่อ', '.seat'], ['ผังห้อง', '.layouts'], ['นักเรียน', '.people'], ['ตารางคาบ', '.week'], ['ชั่วโมง', 'table'], ['ห้องเรียน', '.person'], ['โปรไฟล์', '.faces']]

for (const [name, [width, height]] of Object.entries(SIZES)) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, hasTouch: name !== 'pc' })
    test('nothing overflows sideways and controls are big enough to tap', async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      await start(page)
      for (const [link, ready] of [...PAGES, ['ผังห้อง', '.layouts'], ['', '.grab']]) {
        if (link) await nav(page, link)
        else await page.getByRole('link', { name: 'จัดห้อง' }).first().click()
        await page.locator(ready).first().waitFor()
        const bad = await page.evaluate(() => {
          const out: string[] = [], el = document.querySelector('.page')!
          if (el.scrollWidth > el.clientWidth || document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways')
          for (const c of document.querySelectorAll('button:not(.grab, .deselect), a.btn, nav a, select, input:not([type=file], [type=checkbox])')) {
            const r = c.getBoundingClientRect()
            if (r.width && (r.width < 43.5 || r.height < 31.5 || (!c.matches('.link') && r.height < 43.5))) out.push(`${c.className} ${c.textContent} ${r.width}x${r.height}`)
          }
          return out
        })
        expect(bad, `${link || 'editor'}`).toEqual([])
        await page.screenshot({ path: test.info().outputPath(`${link || 'editor'}.png`) })
      }
      expect(errors).toEqual([])
    })
    test('checks a student in', async ({ page }) => {
      await start(page)
      await nav(page, 'เช็คชื่อ')
      await page.getByRole('button', { name: /^แพรว/ }).click()
      await page.getByRole('button', { name: 'โต๊ะกลุ่ม 1 ที่ 1 เก้าอี้ ว่าง' }).click()
      await expect(page.getByRole('button', { name: 'โต๊ะกลุ่ม 1 ที่ 1 เก้าอี้ แพรว มาเรียน' })).toBeVisible()
      await expect(page.locator('.counts dd').first()).toHaveText('9')
    })
  })
}

test('alert appears by itself when the time comes', async ({ page }) => {
  await start(page, '09:08')
  await nav(page, 'เช็คชื่อ')
  await expect(page.getByText('แตะชื่อนักเรียน แล้วแตะที่นั่ง')).toBeVisible()
  await page.clock.runFor('02:30')
  await expect(page.getByText('เลยเวลาแจ้งเตือน ยังไม่เช็ค 4 คน')).toBeVisible()
})

test('student photo needs guardian consent first', async ({ page }) => {
  await start(page)
  await nav(page, 'นักเรียน')
  await page.getByRole('button', { name: 'แก้ไข ก้อง' }).click()
  const file = page.locator('dialog input[type=file]')
  await expect(file).toBeDisabled()
  await page.getByLabel('ผู้ปกครองยินยอมให้ใช้รูปแล้ว').check()
  await file.setInputFiles('public/icon-512.png')
  await expect(page.locator('.look-top img')).toBeVisible()
  await page.getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('.people img')).toHaveCount(1)
  await page.getByRole('button', { name: 'แก้ไข ก้อง' }).click()
  await page.getByLabel('ผู้ปกครองยินยอมให้ใช้รูปแล้ว').uncheck()
  await page.getByRole('button', { name: 'บันทึก' }).click()
  await expect(page.locator('.people img')).toHaveCount(0)
})

test('an unreadable photo is explained', async ({ page }) => {
  await start(page)
  await nav(page, 'โปรไฟล์')
  await page.locator('input[type=file]').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') })
  await expect(page.getByText('เปิดรูปนี้ไม่ได้')).toBeVisible()
})

test.describe('room editor on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('drags with a finger, blocks overlapping seats, asks before losing work', async ({ page }) => {
    await start(page)
    await nav(page, 'ผังห้อง')
    await page.getByRole('link', { name: 'จัดห้อง' }).click()
    const seat = page.getByRole('button', { name: /^โต๊ะกลุ่ม 1 ที่ 1 / }), next = page.getByRole('button', { name: /^โต๊ะกลุ่ม 1 ที่ 2 / })
    await seat.tap()
    const a = (await seat.boundingBox())!, b = (await next.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: string, x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as never, touchPoints: x === undefined ? [] : [{ x, y: y! }] })
    await touch('touchStart', a.x + 25, a.y + 25)
    for (let i = 1; i <= 5; i++) await touch('touchMove', a.x + 25 + ((b.x - a.x - 10) * i) / 5, a.y + 25)
    await touch('touchEnd')
    expect((await seat.boundingBox())!.x).toBeGreaterThan(a.x + 30)
    await expect(page.getByText('มีที่นั่งซ้อนกัน')).toBeVisible()
    await expect(page.getByRole('button', { name: 'บันทึกผัง' })).toBeDisabled()
    await page.getByRole('button', { name: 'ย้อนกลับ' }).click()
    await expect(page.getByText('มีที่นั่งซ้อนกัน')).toHaveCount(0)
    await page.getByRole('group', { name: 'ชนิดที่นั่ง' }).getByRole('button', { name: 'ช่องวีลแชร์' }).click()
    await page.getByRole('button', { name: 'ยกเลิก' }).click()
    await expect(page.getByText('สิ่งที่แก้ไว้จะหายไป')).toBeVisible()
    await page.getByRole('button', { name: 'แก้ต่อ' }).click()
    await page.getByRole('button', { name: 'บันทึกผัง' }).click()
    await expect(page.getByText('วีลแชร์ 3')).toBeVisible()
  })
})
