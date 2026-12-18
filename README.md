# FieldTrack – BDM Visit & Outlet Intelligence System

FieldTrack is a full-stack retail field operations and outlet intelligence application built for an iPhone distributor in Tamil Nadu managing **820 retail outlets**, **12 Business Development Managers (BDMs)**, **2,142 monthly billing records**, and **5,904+ field visit logs**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Recharts, Leaflet (OpenStreetMap), Lucide React, Axios
- **Backend:** Node.js, Express 5, Mongoose, CORS, dotenv
- **Database:** MongoDB (local or MongoDB Atlas)

---

## Key Features

1. **Manager Dashboard**
   - Total outlets (820), active outlets (421 via case-insensitive normalization), total BDMs (12), total visits (5,904+), total billing value, and units sold.
   - Monthly billing value trend chart and monthly summary cards.
   - Automated business insights and BDM performance & territory coverage chart.

2. **Outlet Management & Interactive Map**
   - Paginated, searchable, and filterable directory covering all **820 outlets** (filter by territory, status, and outlet type).
   - Normalizes inconsistent CSV town aliases (e.g., `Madras` → `Chennai`, `CBE` → `Coimbatore`, `Mdu` → `Madurai`, `Nellai` → `Tirunelveli`, `Tanjore` → `Thanjavur`, `Tiruchirappalli` → `Trichy`) and status casing (`Active`/`ACTIVE`/`active`) without altering existing MongoDB documents.
   - Interactive Leaflet map plotting **712 outlets** with GPS coordinates plus optional browser location ("Show My GPS Location").
   - Outlet Detail modal showing owner contact, coordinates, credit days, assigned BDM, billing history, and recent visits.

3. **BDM Management**
   - Profiles for all 12 BDMs across Tamil Nadu territories with phone, join date, visits completed, in-territory outlet coverage %, average visit duration, follow-ups logged, and territory billing.
   - Individual BDM analytics modal with visit purpose breakdown chart and recent visit history.

4. **Visit Management, Check-In/Out & Checklist**
   - Search, filter (BDM, purpose, territory, date range, checklist-only, follow-up-only), and paginate 5,904+ visit records.
   - Create new visits / check-ins with BDM and outlet selection, date, purpose, check-in time, optional check-out time, and automatic visit duration calculation.
   - Check out open visits and record/update the 5-point **Visit Checklist** (`Product Availability`, `Stock Condition`, `Display & Merchandising`, `Customer Feedback`, `Follow-up Required`).

5. **GPS Functionality**
   - Requests browser location permission during check-in (`navigator.geolocation`), captures latitude, longitude, and accuracy, and associates them with the saved visit.
   - Handles denied or unavailable location permission gracefully with clear non-blocking notices.

6. **Billing Management**
   - Monthly revenue and units-sold analytics chart.
   - Outlet-wise billing leaderboard (total units, total value, months active, average monthly value) and searchable monthly billing ledger.

7. **Manager Monitoring**
   - Cross-BDM activity and coverage comparison chart and table.
   - Outlets requiring follow-up based on latest visit purpose, remarks, and checklist flags.
   - Dedicated review cards for submitted visit checklists.

---

## Project Structure

```text
C:\FDE-Project
├── backend/
│   ├── utils/normalize.js   # Territory, status, purpose, date, duration, follow-up helpers
│   ├── importData.js        # One-time CSV -> MongoDB importer
│   ├── verifyData.js        # Read-only MongoDB record verifier
│   ├── server.js            # Express REST API server
│   ├── .env.example         # Backend environment variable template
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # DashboardPage, OutletsPage, OutletMap, BdmPage, VisitsPage, BillingPage, MonitoringPage
│   │   ├── api.ts           # Axios client configured via VITE_API_URL
│   │   ├── types.ts         # TypeScript interfaces
│   │   ├── App.tsx          # Layout, sidebar navigation, global refresh
│   │   └── style.css
│   ├── .env.example         # Frontend environment variable template
│   ├── vercel.json          # Vercel SPA rewrite configuration
│   └── package.json
├── data/                    # Source CSV datasets (bdms, outlets, billing-monthly, visit-log)
├── render.yaml              # Render web service blueprint for backend
├── README.md
└── AI-USAGE.md
```

---

## Local Installation & Running

### Prerequisites
- Node.js 18+ (tested on Node v22.15.0)
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI)

### 1. Backend Setup
```bash
cd backend
npm install
# Optional: copy .env.example to .env and customize MONGODB_URI / PORT / CORS_ORIGIN
npm start
```
The backend starts on `http://localhost:5000` (health check: `GET /api/health`).

> **Note on existing data:** If your `fieldtrack` MongoDB database is already populated (`12` BDMs, `820` outlets, `2,142` billing rows, `5,904` visits), do **not** run `importData.js`, as it replaces existing collections. Run `node verifyData.js` to confirm counts safely.

### 2. Frontend Setup
```bash
cd frontend
npm install
# Optional: copy .env.example to .env and set VITE_API_URL=http://localhost:5000
npm run dev
```
The frontend runs on `http://localhost:5173`.

To create a production build:
```bash
cd frontend
npm run build
```

---

## Backend REST API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Service banner |
| `GET` | `/api/health` | Backend and MongoDB connection health |
| `GET` | `/api/dashboard` | KPIs, status breakdown, territory coverage, BDM summary, insights |
| `GET` | `/api/outlets` | Search, filter (`territory`, `status`, `type`, `hasCoords`), paginate (`paginated=true&page=1&limit=25`) |
| `GET` | `/api/outlets/:code` | Outlet profile, assigned BDM, billing history, recent visits |
| `GET` | `/api/bdms` | All 12 BDMs with coverage, visits, duration, and billing metrics |
| `GET` | `/api/bdms/:code` | Individual BDM profile, purpose breakdown, visits, territory outlets |
| `GET` | `/api/visits` | Search, filter (`bdmCode`, `purpose`, `territory`, `dateFrom`, `dateTo`, `hasChecklist`, `followUpOnly`), paginate |
| `POST` | `/api/visits` | Create visit / check-in with validation, GPS coordinates, duration, and checklist |
| `PATCH` | `/api/visits/:id` | Check out (auto-computes duration), update remarks, GPS, and checklist |
| `GET` | `/api/billing/monthly` | Monthly aggregated billing value and units |
| `GET` | `/api/billing` | Paginated/filtered monthly billing ledger |
| `GET` | `/api/billing/outlets` | Outlet-wise billing aggregation with sorting & pagination |
| `GET` | `/api/monitoring` | BDM comparison, outlets requiring follow-up, and checklist review feed |

---

## Deployment Guide (GitHub + MongoDB Atlas + Render + Vercel)

### Step 1: Push to GitHub
```bash
git init
git add .
git commit -m "Complete FieldTrack BDM Visit & Outlet Intelligence System"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### Step 2: MongoDB Atlas
1. Create a free cluster in MongoDB Atlas and a database user.
2. Allow network access (`0.0.0.0/0` for Render free tier).
3. Migrate or import your `fieldtrack` collections (`bdms`, `outlets`, `billing`, `visits`) using `mongodump`/`mongorestore` (to preserve any newly logged visits) or MongoDB Compass export/import.
4. Copy your Atlas connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/fieldtrack?retryWrites=true&w=majority`).

### Step 3: Deploy Backend on Render
1. In Render, create a **New Web Service** connected to your GitHub repository (or use the included `render.yaml` Blueprint).
2. Set **Root Directory** to `backend`, **Build Command** to `npm install`, **Start Command** to `npm start`, and **Health Check Path** to `/api/health`.
3. Add Environment Variables:
   - `MONGODB_URI`: your MongoDB Atlas connection string
   - `CORS_ORIGIN`: your Vercel frontend URL (e.g., `https://fieldtrack.vercel.app`)
4. Deploy and verify `https://<your-render-service>.onrender.com/api/health`.

### Step 4: Deploy Frontend on Vercel
1. In Vercel, import the same GitHub repository and set **Root Directory** to `frontend`.
2. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
3. Add Environment Variable:
   - `VITE_API_URL`: `https://<your-render-service>.onrender.com`
4. Deploy and copy your live Vercel URL (`https://<your-app>.vercel.app`), then ensure that exact URL is set in Render's `CORS_ORIGIN` variable.
