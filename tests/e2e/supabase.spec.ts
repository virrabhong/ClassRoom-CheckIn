// Whole teacher journey against a real Supabase API with throwaway accounts.
import { expect, test } from '@playwright/test'

test.skip(!process.env.TEST_SUPABASE_URL, 'needs TEST_SUPABASE_URL')

test('teacher journey', async ({ browser, context, page: p }) => {
test.setTimeout(90_000)
await p.setViewportSize({ width: 1180, height: 820 })
p.setDefaultTimeout(6000)
const errors: string[] = []
p.on('pageerror', (e) => errors.push(e.message))
const step = test.step
const btn = (name: string | RegExp, o: { exact?: boolean } = {}) => p.getByRole('button', { name, ...o })
const has = (t: string) => p.getByText(t).first().waitFor()
const mail = `t${Date.now()}@example.com`
await p.goto('http://localhost:5191/')
await step('sign up',async()=>{await btn('สร้างบัญชี').click(); await p.getByLabel('ชื่อที่ใช้แสดง').fill('ครูทดสอบ'); await p.getByLabel('อีเมล').fill(mail); await p.getByLabel('รหัสผ่าน').fill('password-123'); await btn('สร้างบัญชี',{exact:true}).click(); await has('สวัสดี ครูทดสอบ')})
await step('create classroom',async()=>{await p.getByLabel('ชื่อห้อง').fill('ทดสอบ 1'); await btn('สร้างห้องเรียน').click(); await has('ห้อง ทดสอบ 1')})
await step('csv import (windows-874)',async()=>{await p.getByRole('link',{name:'นักเรียน',exact:true}).click(); await btn('นำเข้า CSV').click()
 const enc=(s: string)=>Buffer.from([...s].map(ch=>{const k=ch.charCodeAt(0); return k<128?k:k-0xE00+0xA0}))
 await p.locator('input[type=file]').setInputFiles({name:'a.csv',mimeType:'text/csv',buffer:enc('ชื่อ,ชื่อเล่น,ใช้วีลแชร์\r\nสมมติ หนึ่ง,หนึ่ง,ใช่\r\nสมมติ สอง,สอง,\r\nสมมติ สอง,สอง,\r\n,ไม่มี,\r\n')})
 await has('นำเข้าได้ 2 คน'); await has('ข้าม: ซ้ำในไฟล์'); await btn('นำเข้า 2 คน').click(); await has('ใช้งานอยู่ 2 คน')})
await step('add student w/ avatar',async()=>{await btn('เพิ่มนักเรียน').click(); await p.getByLabel('ชื่อ',{exact:true}).fill('สมมติ สาม'); await p.getByLabel('ชื่อเล่น').fill('สาม'); await btn('หมี').click(); await btn('บันทึก').click(); await has('ใช้งานอยู่ 3 คน')})
const wd=new Date(Date.now()+7*36e5).getUTCDay()||7
await step('add period',async()=>{await p.getByRole('link',{name:'ตารางคาบ'}).click(); await btn('เพิ่มคาบ',{exact:true}).first().click(); await p.getByLabel('ชื่อคาบ').fill('คณิต'); await p.locator('dialog select').first().selectOption(String(wd)); await p.getByLabel('เริ่ม',{exact:true}).fill('00:05'); await p.getByLabel('จบ',{exact:true}).fill('00:55'); await btn('บันทึก').click(); await has('00:05 ถึง 00:55')})
await step('open session + alert',async()=>{await p.getByRole('link',{name:'ภาพรวม'}).click(); await btn('เปิดคาบ').click(); await has('เลยเวลาแจ้งเตือน ยังไม่เช็ค 3 คน')})
await step('student first → wheelchair',async()=>{await btn(/^หนึ่ง/).click(); await p.getByRole('button',{name:'โต๊ะกลุ่ม 1 ที่ 3 ช่องวีลแชร์ ว่าง'}).click(); await btn(/หนึ่ง มาเรียน/).waitFor()})
await step('seat first',async()=>{await btn('โต๊ะกลุ่ม 2 ที่ 1 เก้าอี้ ว่าง').click(); await btn(/^สอง/).click(); await btn(/สอง มาเรียน/).waitFor()})
await step('cannot finish early',async()=>{await p.waitForTimeout(400); await btn('จบการเช็คชื่อ').click(); await has('ยังจบไม่ได้ เหลือ 1 คน')})
await step('leave',async()=>{await btn(/^สาม/).click(); await btn('ลา',{exact:true}).click(); await has('เช็คครบทุกคนแล้ว')})
await step('move seat',async()=>{await btn(/สอง มาเรียน/).click(); await btn('ย้ายที่นั่ง').click(); await btn('โต๊ะกลุ่ม 2 ที่ 2 เก้าอี้ ว่าง').click(); await btn('โต๊ะกลุ่ม 2 ที่ 2 เก้าอี้ สอง มาเรียน').waitFor(); await p.waitForTimeout(400); await p.reload(); await btn('โต๊ะกลุ่ม 2 ที่ 2 เก้าอี้ สอง มาเรียน').waitFor()})
await step('offline rollback',async()=>{await context.setOffline(true); await btn(/สอง มาเรียน/).click(); await btn('คืนเข้ารายชื่อ').click(); await has('เชื่อมต่อไม่ได้'); await btn(/สอง มาเรียน/).waitFor(); await context.setOffline(false)})
await step('editor: wheelchair, drag table, save',async()=>{await p.getByRole('link',{name:'ผังห้อง'}).click(); await p.getByRole('link',{name:'จัดห้อง'}).click()
 await btn('โต๊ะกลุ่ม 2 ที่ 1 เก้าอี้').click(); await btn('ช่องวีลแชร์',{exact:true}).last().click(); await btn('โต๊ะกลุ่ม 2 ที่ 1 ช่องวีลแชร์').waitFor()
 const t=btn('โต๊ะสี่เหลี่ยม โต๊ะกลุ่ม 2'),s=btn('โต๊ะกลุ่ม 2 ที่ 1 ช่องวีลแชร์'),a=(await t.boundingBox())!,q=(await s.boundingBox())!
 await p.mouse.move(a.x+20,a.y+20); await p.mouse.down(); await p.mouse.move(a.x+30,a.y+40,{steps:3}); await p.mouse.move(a.x+20,a.y+50,{steps:4}); await p.mouse.up()
 const a2=(await t.boundingBox())!,q2=(await s.boundingBox())!; if(Math.abs((a2.y-a.y)-(q2.y-q.y))>1||a2.y-a.y<20)throw Error('drag '+(a2.y-a.y)+' '+(q2.y-q.y))
 await btn('ย้อนกลับ').click(); if(Math.abs(((await t.boundingBox())!).y-a.y)>1)throw Error('undo'); await btn('ทำซ้ำ').click()
 await btn('เบาะนั่งพื้น').first().click(); await btn('บันทึกผัง').click(); await has('23 ที่นั่ง'); await has('วีลแชร์ 3')})
await step('old layout kept, then use latest',async()=>{await p.getByRole('link',{name:'เช็คชื่อ'}).click(); await btn('โต๊ะกลุ่ม 2 ที่ 1 เก้าอี้ ว่าง').waitFor(); await btn('ผังถูกแก้แล้ว ใช้ผังล่าสุด').click(); await btn('โต๊ะกลุ่ม 2 ที่ 1 ช่องวีลแชร์ ว่าง').waitFor()})
await step('finish',async()=>{await btn('จบการเช็คชื่อ').click(); await has('จบการเช็คชื่อแล้ว'); await btn('เปิดให้แก้ไข').waitFor()})
await step('hours',async()=>{await p.getByRole('link',{name:'ชั่วโมง'}).click(); const r=async (n: RegExp)=>(await p.getByRole('row',{name:n}).innerText()).replace(/\s+/g,' '); const x=[await r(/ครูทดสอบ/),await r(/หนึ่ง/),await r(/สาม/)]; if(!x[0].includes('1 50 นาที')||!x[1].includes('1 0 0 50 นาที')||!x[2].includes('0 0 1 0 นาที'))throw Error('hours')})
await step('invite + assistant join on phone',async()=>{await p.getByRole('link',{name:'ห้องเรียน'}).click(); await btn('สร้างรหัสครูพี่เลี้ยง').click(); const code=await p.locator('.code').innerText()
 const c2=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),q=await c2.newPage(); q.setDefaultTimeout(6000); q.on('pageerror',e=>errors.push(e.message))
 await q.goto('http://localhost:5191/'); await q.getByRole('button',{name:'สร้างบัญชี'}).click(); await q.getByLabel('ชื่อที่ใช้แสดง').fill('พี่เลี้ยง'); await q.getByLabel('อีเมล').fill('a'+mail); await q.getByLabel('รหัสผ่าน').fill('password-123'); await q.getByRole('button',{name:'สร้างบัญชี',exact:true}).click()
 await q.getByLabel('รหัสเข้าห้อง').fill(code); await q.getByRole('button',{name:'เข้าร่วมห้อง'}).click(); await q.getByText('คาบเรียนวันนี้').waitFor(); await q.getByRole('link',{name:'ดูผล'}).click(); await q.getByText('จบการเช็คชื่อแล้ว').waitFor()
 if(await q.getByRole('button',{name:'เปิดให้แก้ไข'}).count())throw Error('assistant reopen'); await q.getByRole('link',{name:'นักเรียน'}).click(); await q.getByText('ใช้งานอยู่').waitFor(); if(await q.getByRole('button',{name:'เพิ่มนักเรียน'}).count())throw Error('assistant add')})
await step('profile avatar + sign out/in',async()=>{await p.getByRole('link',{name:'โปรไฟล์'}).click(); await btn('แมว').click(); await btn('บันทึก').click(); await has('บันทึกแล้ว'); await btn('ออกจากระบบ').click(); await p.getByLabel('อีเมล').fill(mail); await p.getByLabel('รหัสผ่าน').fill('wrong-pass'); await btn('เข้าสู่ระบบ',{exact:true}).click(); await has('อีเมลหรือรหัสผ่านไม่ถูกต้อง'); await p.getByLabel('รหัสผ่าน').fill('password-123'); await btn('เข้าสู่ระบบ',{exact:true}).click(); await btn('แมว').waitFor()})
expect(errors).toEqual([])
})
