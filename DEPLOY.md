# คู่มือนำระบบติดตามงานและรายงานผลการก่อสร้างขึ้นออนไลน์ 24 ชม.

ระบบถูกตั้งค่าให้พร้อมขึ้น Cloud แบบ **Single Service** (รัน Node.js ตัวเดียวให้บริการทั้งหน้าเว็บ React + ระบบ Login แยกไอดี + ฐานข้อมูล `/api/*`) แล้วครับ

---

## วิธีที่ 1: นำขึ้น Render.com (แนะนำ — ฟรี / ตั้งค่าง่ายสุด)

1. สร้าง Repository ใหม่บน **GitHub** (เช่น `construction-tracking-app`) แล้วอัปโหลดไฟล์ในโฟลเดอร์ `web/` ขึ้นไป
   *(ไม่ต้องอัปโหลดโฟลเดอร์ `node_modules` และ `server-data`)*
2. สมัครและล็อกอินที่ **https://render.com** (ใช้บัญชี GitHub ได้เลย)
3. กด **New + → Web Service** แล้วเลือก Repository ที่เพิ่งอัปโหลด
4. ตั้งค่าดังนี้:
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free` (หรือ Starter \$7/เดือน หากต้องการเปิดตลอดไม่หลับ + เพิ่ม Persistent Disk)
5. *(แนะนำสำหรับใช้งานจริงถาวร)* หากใช้แผน Starter ให้เพิ่ม **Disk** ที่ Mount Path `/var/data` และเพิ่ม Environment Variable:
   - `DATA_DIR` = `/var/data`
   *(เพื่อให้ข้อมูลผู้ใช้งานและโครงการไม่หายเมื่ออัปเดตโค้ดใหม่)*
6. กด **Create Web Service** รอประมาณ 2–3 นาที จะได้ลิงก์ `https://xxxx.onrender.com` ส่งให้ทีมงานทุกคนสมัครไอดีและใช้งานได้ตลอด 24 ชม. จากทั้งมือถือและคอมพิวเตอร์ครับ!

---

## วิธีที่ 2: นำขึ้น Railway.app (รองรับ Volume เก็บข้อมูลถาวร)

1. อัปโหลดโฟลเดอร์ `web/` ขึ้น GitHub
2. เข้า **https://railway.app** → **New Project → Deploy from GitHub repo**
3. Railway จะอ่านไฟล์ `Dockerfile` และ Build + Start ให้อัตโนมัติ
4. เพิ่ม **Volume** ผูกที่ `/app/server-data` เพื่อให้ข้อมูล `db.json` อยู่ถาวร
5. กด **Settings → Networking → Generate Domain** เพื่อรับลิงก์ `https://xxxx.up.railway.app`

---

## ทดสอบโหมด Production บนเครื่องนี้ก่อนขึ้น Cloud

```powershell
cd web
npm run build
npm start
```
จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3001` (รันครบทั้งหน้าเว็บ + Login + API ในพอร์ตเดียว!)
