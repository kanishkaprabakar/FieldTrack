# FieldTrack – BDM Visit & Outlet Intelligence System

FieldTrack is a full-stack retail field operations and outlet intelligence application designed for an iPhone distributor in Tamil Nadu.

It helps managers monitor Business Development Managers (BDMs), track retail outlet visits, analyze billing performance, manage follow-ups, and review field activities through a centralized dashboard.

### Dataset Overview

- **820** retail outlets
- **12** Business Development Managers
- **2,142** monthly billing records
- **5,904+** field visit records
- **712** outlets with GPS coordinates

---

## Dashboard Preview

![FieldTrack Dashboard](docs/dashboard.png)

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| UI & Visualization | Recharts, Leaflet, OpenStreetMap, Lucide React |
| API Communication | Axios |
| Backend | Node.js, Express 5 |
| Database | MongoDB, Mongoose |
| Containerization | Docker, Docker Compose |
| Deployment | Render, Vercel |

---

## Key Features

### 1. Manager Dashboard
- Total outlets, active outlets, BDMs, visits and billing KPIs.
- Monthly billing trends and units-sold analytics.
- BDM performance and territory coverage charts.
- Automated business insights.

### 2. Outlet Management & Interactive Map
- Searchable, filterable and paginated directory of 820 outlets.
- Filter by territory, status and outlet type.
- Normalization of inconsistent town aliases and outlet status values.
- Interactive map displaying 712 GPS-enabled outlets.
- Outlet detail view with owner contact, assigned BDM, billing history and recent visits.

### 3. BDM Management
- Profiles for all 12 BDMs.
- Territory-wise outlet coverage and visit performance.
- Average visit duration and follow-up metrics.
- Individual BDM analytics and visit history.

### 4. Visit Management
- Search and filter 5,904+ visit records.
- Create new visits and check-ins.
- Check-out functionality with automatic visit duration calculation.
- Five-point visit checklist:
  - Product Availability
  - Stock Condition
  - Display & Merchandising
  - Customer Feedback
  - Follow-up Required

### 5. GPS Functionality
- Browser-based location capture during check-in.
- Latitude, longitude and location accuracy recording.
- Graceful handling of unavailable or denied location permissions.

### 6. Billing Management
- Monthly revenue and units-sold analytics.
- Outlet-wise billing leaderboard.
- Searchable monthly billing ledger.
- Average monthly billing and active-month metrics.

### 7. Manager Monitoring
- Cross-BDM activity and territory coverage comparison.
- Outlets requiring follow-up.
- Submitted visit checklist review.
- Follow-up monitoring based on visit remarks and checklist information.

---

## Project Architecture

```text
FieldTrack/
│
├── backend/
│   ├── Dockerfile
│   ├── utils/
│   │   └── normalize.js
│   ├── importData.js
│   ├── verifyData.js
│   ├── server.js
│   ├── .env.example
│   └── package.json
│
├── frontend/
│   ├── Dockerfile
│   ├── src/
│   │   ├── components/
│   │   ├── api.ts
│   │   ├── types.ts
│   │   ├── App.tsx
│   │   └── style.css
│   ├── .env.example
│   └── package.json
│
├── data/
│   ├── bdms.csv
│   ├── outlets.csv
│   ├── billing-monthly.csv
│   └── visit-log.csv
│
├── docs/
│   └── dashboard.png
│
├── docker-compose.yml
├── render.yaml
├── README.md
└── AI-USAGE.md
```

---

## Run the Application Using Docker (Recommended)

Docker Compose provides a single-command startup for the complete application.

### Prerequisites

- Git
- Docker Desktop
- Docker Compose (included with Docker Desktop)
- Docker Desktop engine running

**No separate Node.js or MongoDB installation is required on the evaluator's machine.**

### Step 1: Clone the repository

```bash
git clone https://github.com/kanishkaprabakar/FieldTrack.git
```

### Step 2: Navigate into the project

```bash
cd FieldTrack
```

### Step 3: Start the complete application

```bash
docker compose up --build
```

Docker Compose automatically:

1. Starts the MongoDB database.
2. Waits for MongoDB to become healthy.
3. Imports the supplied CSV datasets.
4. Starts the Express backend.
5. Builds and serves the React frontend using Nginx.

### Step 4: Access the application

| Service | URL |
|---|---|
| FieldTrack Dashboard | http://localhost:3000 |
| Backend API | http://localhost:5000 |
| Backend Health Check | http://localhost:5000/api/health |

To stop the application, press `Ctrl + C` and run:

```bash
docker compose down
```

To start it again:

```bash
docker compose up
```

**Important data note:** The CSV importer replaces the corresponding MongoDB collections with the supplied dataset when it runs. The Docker Compose setup uses a persistent MongoDB volume. Do not rerun the importer against a database containing user-created records that you want to preserve.

---

## Manual Local Development (Alternative)

### Prerequisites

- Node.js 18+
- MongoDB running locally or MongoDB Atlas

### Backend

```bash
cd backend
npm install
```

Configure the environment variables using `.env.example` and start:

```bash
npm start
```

Backend runs at:

`http://localhost:5000`

### Frontend

```bash
cd frontend
npm install
```

Configure `VITE_API_URL` if required, then run:

```bash
npm run dev
```

Frontend runs at:

`http://localhost:5173`

### Production Build

```bash
cd frontend
npm run build
```

---

## Backend REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Service banner |
| GET | `/api/health` | Backend and MongoDB health |
| GET | `/api/dashboard` | Dashboard KPIs and business insights |
| GET | `/api/outlets` | Search, filter and paginate outlets |
| GET | `/api/outlets/:code` | Outlet details and history |
| GET | `/api/bdms` | BDM profiles and performance |
| GET | `/api/bdms/:code` | Individual BDM analytics |
| GET | `/api/visits` | Search and filter visits |
| POST | `/api/visits` | Create visit and check-in |
| PATCH | `/api/visits/:id` | Check-out and update checklist |
| GET | `/api/billing/monthly` | Monthly billing aggregation |
| GET | `/api/billing` | Billing ledger |
| GET | `/api/billing/outlets` | Outlet-wise billing analytics |
| GET | `/api/monitoring` | Manager monitoring and follow-ups |

---

## Deployment Guide

The application can also be deployed using MongoDB Atlas, Render and Vercel.

### 1. MongoDB Atlas
- Create a MongoDB Atlas cluster.
- Create a database user.
- Configure network access.
- Import the required collections.
- Configure the `MONGODB_URI` environment variable.

### 2. Backend – Render
- Connect the GitHub repository.
- Set the root directory to `backend`.
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/health`
- Configure `MONGODB_URI` and `CORS_ORIGIN`.

### 3. Frontend – Vercel
- Connect the GitHub repository.
- Set the root directory to `frontend`.
- Framework: Vite.
- Build command: `npm run build`
- Output directory: `dist`
- Configure `VITE_API_URL` with the deployed backend URL.

---

## Environment Variables

### Backend

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `PORT` | Backend port (default: 5000) |
| `CORS_ORIGIN` | Allowed frontend origin |

### Frontend

| Variable | Description |
|---|---|
| `VITE_API_URL` | Backend API base URL |

Refer to the `.env.example` files for configuration templates.

---

## Design Considerations

- Normalizes inconsistent source data without modifying the original CSV files.
- Uses pagination and filtering for large datasets.
- Separates frontend, backend and database responsibilities.
- Uses persistent Docker volumes for MongoDB storage.
- Handles unavailable GPS permissions gracefully.
- Provides a reusable visit checklist and follow-up monitoring workflow.

---

## AI Usage

AI-assisted development and debugging were used during the project.

Refer to [AI-USAGE.md](AI-USAGE.md) for details about AI usage, implementation decisions and verification.

---

## Repository

**GitHub:** https://github.com/kanishkaprabakar/FieldTrack

**Quick Start:**

```bash
git clone https://github.com/kanishkaprabakar/FieldTrack.git
cd FieldTrack
docker compose up --build
```

Open http://localhost:3000 to access FieldTrack.
