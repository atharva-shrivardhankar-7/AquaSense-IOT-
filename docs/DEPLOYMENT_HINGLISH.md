# AquaSense deploy guide (Hinglish) — Supabase + Render + Vercel

Ye guide is repo ke actual code ke hisaab se hai. Same cheez English mein: `docs/DEPLOYMENT.md`.

**Order follow karo, warna kaam nahi karega:**
1. Supabase (database + login)
2. Render (backend API, folder `backend/`)
3. Vercel (dashboard website, folder `frontend/`)
4. Render pe `CORS_ORIGIN` update karo (Vercel ka URL daalo)
5. Supabase mein Site URL set karo
6. ESP32 firmware mein API URL daalo

Kyun ye order? Vercel ko Render ka URL chahiye, aur Render ko Vercel ka URL chahiye (CORS ke liye). Isliye Render pehle banega, phir Vercel, phir Render mein ek setting wapas update hogi.

---

## Step 0 — Pehle check karo

- GitHub repo mein latest code hai: `atharva-shrivardhankar-7/AquaSense-IOT-`
- Repo **atharva ke account** ka hai. Render aur Vercel ko us repo ka access chahiye. Ya to atharva khud Render/Vercel mein login karke repo connect kare, ya atharva tumhe repo ka **admin** bana de (sirf collaborator se GitHub app install nahi hota).
- `.env` files aur `firmware/include/secrets.h` GitHub pe **nahi** hone chahiye. Ye `.gitignore` mein already hain.

---

## Step 1 — Supabase (database)

1. https://supabase.com pe jao → **New project**.
   - Name: `aquasense`
   - Database password: strong password, kahin safe save karo
   - Region: **Mumbai (ap-south-1)** (India ke liye fast)
2. Project ban jaane ke baad left side **SQL Editor → New query** kholo.
3. Repo ki file `supabase/migrations/20261217000001_initial_schema.sql` ka **poora content** copy karo, paste karo, **Run** dabao. "Success" aana chahiye.
4. Phir se **New query** → `supabase/migrations/20261217000002_history_buckets.sql` paste karo → **Run**.
5. Phir se **New query** → `supabase/migrations/20261221000003_service_role_grants.sql` paste karo → **Run**. (Iske bina backend ko "permission denied for table" error aata hai.)
6. Phir se **New query** → `supabase/migrations/20261221000004_telegram_chat_id.sql` paste karo → **Run**. (Telegram alerts ke liye.)
7. Phir se **New query** → `supabase/migrations/20261221000005_profile_phone.sql` paste karo → **Run**. (Bulk upload mein phone number save karne ke liye.)
   (Paancho files isi order mein chalani hain.)
5. **Authentication → Sign In / Providers → Email** mein jao. "Allow new users to sign up" **OFF** kar do. Customers ke accounts admin dashboard se banenge.
6. Apna admin account banao: **Authentication → Users → Add user → Create new user**. Email + password daalo, "Auto confirm user" tick karo.
7. Us account ko admin banao. SQL Editor mein ye chalao (apna email daalo):
   ```sql
   update public.profiles set role = 'admin' where email = 'tumhara@email.com';
   ```
8. Ye 3 cheezein note kar lo (**Project Settings → API Keys** aur **Data API**):
   | Kya | Kahan use hoga |
   |---|---|
   | Project URL (`https://xxxx.supabase.co`) | Render + Vercel dono |
   | Publishable key (`sb_publishable_…`) | sirf frontend (public key hai, chalega) |
   | Secret key (`sb_secret_…`) | **sirf Render**. Ye kabhi frontend, ESP32 ya GitHub mein mat daalna |

   > **Tumhara project already connected hai:** `ljngsraoidynewdqiaxs` ka URL aur publishable key repo ki file `frontend/.env.production` mein daal diye hain (ye public values hain). Secret key repo mein **nahi** hai, use sirf Render mein daalna hai.

---

## Step 2 — Render (backend API)

1. https://render.com → GitHub se login → **New + → Web Service**.
2. Repo select karo: `AquaSense-IOT-`.
3. Settings bilkul aise bharo:
   | Field | Value |
   |---|---|
   | Name | `aquasense-api` (jo naam doge wahi URL banega) |
   | Region | **Singapore** (India ke paas sabse paas wala) |
   | Branch | `main` |
   | **Root Directory** | `backend` ← ye bahut zaroori hai |
   | Runtime / Language | Node |
   | Build Command | `npm ci` |
   | Start Command | `npm start` |
   | Instance type | Free (testing ke liye) |
4. **Environment Variables** section mein ye add karo:
   | Key | Value |
   |---|---|
   | `SUPABASE_URL` | Supabase Project URL |
   | `SUPABASE_SECRET_KEY` | Supabase secret key (`sb_secret_…`) |
   | `CORS_ORIGIN` | abhi ke liye `http://localhost:5173` (Step 4 mein badlenge) |
   | `READINGS_RATE_LIMIT_PER_MIN` | `120` |
   | `OFFLINE_CHECK_INTERVAL_SECONDS` | `30` |
   | `NODE_VERSION` | `22` (20 se crash hota hai: Supabase library ko Node 22+ chahiye) |
   | `TELEGRAM_BOT_TOKEN` | (optional) BotFather wala token. Neeche "Telegram alerts" section dekho |

   `PORT` mat daalna. Render khud deta hai aur code `process.env.PORT` use karta hai.
5. **Advanced → Health Check Path**: `/api/health`
6. **Create Web Service** dabao. 2–4 minute mein deploy hoga.
7. Test: browser mein kholo `https://aquasense-api.onrender.com/api/health` (apna URL). Ye dikhna chahiye:
   ```json
   {"status":"ok","database":"ok", ...}
   ```
   Agar `"database":"unreachable"` aaye, to `SUPABASE_URL` ya key galat hai.
   Agar deploy fail ho aur logs mein "Missing environment variable" aaye, to woh variable add karo.
8. Ye URL note karo, Vercel mein lagega (end mein `/` mat lagana): `https://aquasense-api.onrender.com`

> **Free plan ki problem:** Render free service **15 minute koi request na aaye to so jaati hai**. Jagne mein ~1 minute lagta hai. Jab ESP32 har 5 second data bhej raha hai, tab ye jagi rahegi. Lekin agar saare devices band ho gaye, to "offline" alert server sone ki wajah se late aayega. Real customers ke liye **paid Starter plan** lo.

---

## Step 3 — Vercel (dashboard website)

1. https://vercel.com → GitHub se login → **Add New → Project** → `AquaSense-IOT-` import karo.
2. Settings:
   | Field | Value |
   |---|---|
   | Framework Preset | Vite |
   | **Root Directory** | `frontend` ← Edit dabake select karo |
   | Build Command | `npm run build` (default) |
   | Output Directory | `dist` (default) |
3. **Environment Variables** (deploy dabane se **pehle** daalo):
   | Key | Value |
   |---|---|
   | `VITE_API_URL` | Render URL, jaise `https://aquasense-api.onrender.com` (**ye zaroori hai**) |
   | `VITE_SUPABASE_URL` | optional: already `frontend/.env.production` mein hai |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | optional: already `frontend/.env.production` mein hai (secret key **kabhi nahi**) |
4. **Deploy** dabao. URL milega, jaise `https://aqua-sense-iot.vercel.app`. Ye note karo.

> **Dhyan do:** `VITE_...` values build ke time website ke andar daal di jaati hain. Baad mein inmein se koi value badli, to Vercel mein **Deployments → ⋯ → Redeploy** karna padega. Sirf save karne se kuch nahi badlega.

`frontend/vercel.json` already repo mein hai. Isse `/app/history` jaise page pe refresh karne se 404 nahi aayega.

---

## Step 4 — Render pe CORS update karo

Abhi website khologe to login ke baad "Cannot reach the AquaSense server" aa sakta hai, kyunki backend sirf allowed websites se request leta hai.

1. Render → `aquasense-api` → **Environment**.
2. `CORS_ORIGIN` ki value Vercel URL se badlo:
   ```
   https://aqua-sense-iot.vercel.app
   ```
   - `https://` ke saath, **end mein `/` nahi**.
   - Local testing bhi chahiye to comma se dono daalo: `https://aqua-sense-iot.vercel.app,http://localhost:5173`
3. **Save Changes** → Render khud redeploy karega (1–2 min).

---

## Step 5 — Supabase Site URL

Supabase → **Authentication → URL Configuration**:
- Site URL: `https://aqua-sense-iot.vercel.app`
- Redirect URLs mein bhi yahi add karo.

---

## Step 6 — Test karo

1. `https://<vercel-url>/admin/login` pe admin email/password se login karo → Admin Overview dikhna chahiye.
2. **Users** → ek test customer banao.
3. **Device Management** → device register karo (jaise `AQ-001`), customer assign karo. **Token sirf ek baar dikhega**, turant copy karo.
4. Bina hardware ke test (apne PC se, `backend` folder mein):
   ```bash
   API_URL=https://aquasense-api.onrender.com npm run simulate-device -- AQ-001 <token> 5
   ```
   Windows PowerShell mein:
   ```powershell
   $env:API_URL="https://aquasense-api.onrender.com"; npm run simulate-device -- AQ-001 <token> 5
   ```
   Har line mein `201` aana chahiye. Ye **fake values** hain, sirf testing ke liye.
5. Customer account se `/login` karo → **Live Monitoring** har ~2 second update hona chahiye.
6. Dusre customer se login karo → usko pehle customer ka device **nahi** dikhna chahiye.

---

## Step 7 — ESP32 ko live API se jodo

`firmware/include/secrets.h` mein:
```c
#define API_URL "https://aquasense-api.onrender.com/api/readings"
```
HTTPS ke liye `API_ROOT_CA` bhi chahiye. Firmware bina certificate ke token nahi bhejega (OLED pe `no CA` dikhega). Certificate nikalne ke liye:
```bash
openssl s_client -showcerts -connect aquasense-api.onrender.com:443 </dev/null
```
Output ka **last** `-----BEGIN CERTIFICATE-----` ... `-----END CERTIFICATE-----` block copy karo aur `secrets.example.h` mein diye format mein daalo. Phir `pio run -t upload`, aur `pio device monitor` mein `-> 201` dikhna chahiye.

(Windows pe `openssl` Git Bash ke andar milta hai.)

---

## Telegram alerts (optional)

Alert khulne par (TDS high, sensor error, device offline) aur theek hone par Telegram pe message aata hai: device ke owner ko aur sabhi admins ko (jinhone chat ID daali hai).

1. Telegram mein **@BotFather** kholo → `/newbot` → naam do (jaise `AquaSense Alerts`) → username do (end mein `bot`, jaise `aquasense_alerts_bot`).
2. BotFather ek **token** dega (`123456:ABC-...`). Ye secret hai, GitHub pe kabhi mat daalna.
3. Render → apni service → **Environment** → Add `TELEGRAM_BOT_TOKEN` = woh token → **Save Changes** (Render khud redeploy karega).
4. Supabase SQL Editor mein `20261221000004_telegram_chat_id.sql` chalao (agar Step 1.6 mein nahi chalayi).
5. Har user (customer ya admin):
   - Apne bot ko Telegram mein kholo aur **Start** dabao (bina Start ke bot message nahi bhej sakta).
   - **@userinfobot** kholo, Start dabao. Woh tumhara **Id** (number) batayega.
   - Dashboard → **Profile → Telegram alerts** mein woh number paste karo → **Save** → **Send test message**.

Group mein alerts chahiye to bot ko group mein add karo; group ka ID minus se shuru hota hai (`-100...`), woh bhi chalega.

---

## Bulk user upload (Admin → Users)

1. **Download template** dabao, Excel mein kholo, har customer ki ek line bharo: `name, email, role, phone`. Sirf email zaroori hai. `role` khali chhodo ya `customer` likho (admin bulk mein nahi banta).
2. File `.csv` ya `.xlsx` mein save karo → **Choose file**.
3. Preview mein har line ka status dikhega: **Ready**, ya kyun skip hogi (galat email, pehle se user, file mein duplicate).
4. **Create N users** dabao. Har user ko ek random temporary password milta hai.
5. **Download results (CSV)** turant dabao. Passwords sirf ek baar dikhte hain. Ye file private rakho aur har user ko uska password alag se bhejo. Woh Profile mein password badal sakte hain.

Ek baar mein max 500 rows.

---

## Common problems

| Problem | Reason / Fix |
|---|---|
| Render deploy fail: `Missing environment variable SUPABASE_URL` | Render Environment mein variable add karo |
| Render build fail: `Cannot find package.json` | Root Directory `backend` set nahi hai |
| Render log: `permission denied for table app_settings` | 3rd migration (`20261221000003_service_role_grants.sql`) SQL Editor mein Run karo |
| Render crash: `Node.js detected but native WebSocket not found` | `NODE_VERSION` = `22` karo (Environment mein), phir Manual Deploy → Deploy latest commit |
| Vercel build fail / blank page | Root Directory `frontend` nahi hai, ya `VITE_` variables missing hain. Add karke Redeploy karo |
| Login page pe "Supabase is not configured" | `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` missing. Add karke **Redeploy** karo |
| Login ke baad "Cannot reach the AquaSense server" | `VITE_API_URL` galat hai, ya Render pe `CORS_ORIGIN` mein Vercel URL nahi hai (ya end mein `/` laga diya) |
| Pehli request mein 1 minute lag gaya | Render free plan so gaya tha, normal hai |
| Login hota hai par "could not load your profile" | Migration SQL nahi chali. Step 1.3 dobara karo |
| Admin login pe "This account is not an admin" | Step 1.7 wala `update ... role = 'admin'` chalao |
| ESP32 OLED pe `bad token` | `DEVICE_ID` / `DEVICE_TOKEN` galat hai. Admin se "New token" lo |
| ESP32 OLED pe `net err` | Wi-Fi ya URL galat hai, ya certificate galat hai |
| Profile pe "Telegram is not set up on the server" | Render mein `TELEGRAM_BOT_TOKEN` add nahi hua |
| Test message pe "chat not found" | Bot ko Telegram mein **Start** nahi dabaya, ya chat ID galat hai |
| Profile save pe "column telegram_chat_id does not exist" | 4th migration (`20261221000004_telegram_chat_id.sql`) chalao |
| Bulk upload: "Created, but phone not saved" | 5th migration (`20261221000005_profile_phone.sql`) chalao |
| Vercel preview link pe API error | CORS sirf production URL allow karta hai. Production URL use karo |

---

## Update kaise karein

Code GitHub `main` pe push karo. Render aur Vercel **apne aap redeploy** ho jaate hain. Database mein badlav ho to nayi SQL file `supabase/migrations/` mein aayegi, use Supabase SQL Editor mein chalana padega.
