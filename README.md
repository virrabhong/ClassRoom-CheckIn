# Check in Class

เว็บแอปเช็คชื่อนักเรียนบนผังห้องเรียน (React + Vite + Supabase) ใช้ได้บน PC, Tablet และ Mobile

## ลองโดยไม่ต้องมี Supabase

```
npm ci
npm run demo
```

โหมดนี้ใช้ชื่อสมมติ ข้อมูลอยู่ในหน่วยความจำและหายเมื่อโหลดหน้าใหม่ `npm run build:demo` ได้ไฟล์เดียวที่ `dist-demo/index.html`

## ใช้งานจริง

1. โปรเจกต์ Supabase ชื่อ `check-in-class` ลงฐานข้อมูลจาก `supabase/migrations/` แล้ว (ตาราง สิทธิ์ RLS และ bucket รูปแบบ private ชื่อ `photos`) ถ้าย้ายไปโปรเจกต์อื่นให้ใช้ `npx supabase link` แล้ว `npx supabase db push`
2. Authentication > URL Configuration: ใส่ที่อยู่เว็บใน Site URL และ Redirect URLs
3. ถ้าจะใช้ปุ่ม Google ให้เปิด Google provider และใส่ Client ID กับ Secret ใน Supabase
4. ตั้งค่า SMTP ของตัวเองก่อนใช้จริง เพื่อส่งอีเมลยืนยันบัญชีและตั้งรหัสผ่านใหม่
5. `.env.production` มี URL กับ publishable key ของโปรเจกต์นี้ ซึ่งเปิดเผยได้ ห้ามใส่ secret หรือ service_role key ส่วนการพัฒนาในเครื่องให้คัดลอก `.env.example` เป็น `.env.local`
6. Cloudflare Workers Builds: Build command เป็น `npm run build` และ Deploy command เป็น `npx wrangler deploy` ค่าอื่นอยู่ใน `wrangler.jsonc`

## กติกาที่ระบบใช้

- ครูแก้ไขได้ทุกอย่าง ครูพี่เลี้ยงเปิด เช็ค และจบคาบได้อย่างเดียว เข้าห้องด้วยรหัสเชิญ ใช้ได้หนึ่งครั้ง อายุ 7 วัน
- เปิดเช็คชื่อได้เฉพาะคาบของวันนี้ (เวลาไทย)
- แต่ละคาบจำผังห้องฉบับที่ใช้ตอนเปิด การจัดห้องใหม่จึงไม่เปลี่ยนประวัติเดิม
- นับชั่วโมงเฉพาะคาบที่กดจบการเช็คชื่อ ฐานข้อมูลเก็บทั้งความยาวตามตารางและเวลาจริง หน้าจอเลือกใช้ค่าใดที่ `counted()` ใน `src/pages/Hours.tsx`
- อัปโหลดรูปนักเรียนได้เมื่อยืนยันว่าผู้ปกครองยินยอมแล้ว

## ทดสอบ

```
npm run typecheck
npm test          # ทดสอบฐานข้อมูลด้วยเมื่อกำหนด TEST_SUPABASE_URL และ TEST_SUPABASE_KEY
npm run e2e       # กำหนด CHROMIUM_PATH ถ้าไม่ได้ติดตั้ง Chromium ของ Playwright
```

ใช้ฐานข้อมูลทดสอบเท่านั้น เพราะชุดทดสอบสร้างบัญชีและข้อมูลจริงในฐานข้อมูลนั้น และต้องปิดการยืนยันอีเมล

## ยังไม่ได้ทำหรือทดสอบ

- อัปโหลดรูปกับ Supabase Storage จริง, Google login, อีเมลยืนยันและตั้งรหัสผ่านใหม่
- แท็บเล็ตเครื่องจริง, screen reader, การติดตั้งเป็นแอป (PWA)
- เชื่อมตารางสอน HR102 (รอรายละเอียด), ประวัติย้อนหลังและส่งออก CSV
