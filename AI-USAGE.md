# AI Usage Documentation (AI-USAGE.md)

This document records how AI assistance was used during the inspection, debugging, feature implementation, and deployment preparation of **FieldTrack – BDM Visit & Outlet Intelligence System**.

## Tools Used
- **Antigravity AI Coding Assistant** (assisted with codebase inspection, bug diagnosis, backend API implementation, React/TypeScript UI components, and documentation).

## Areas Where AI Assisted
1. **Codebase Inspection & Bug Fix**
   - Inspected existing `backend/server.js`, `frontend/src/App.tsx`, `frontend/src/style.css`, and CSV/MongoDB collections (`bdms`, `outlets`, `billing`, `visits`).
   - Identified and fixed a syntax error on line 1 of `backend/server.js` (`node server.jsconst express = ...`) while preserving existing routes and MongoDB data.
   - Identified real-world CSV data inconsistencies (mixed `Status` casing, 40 `Town` spelling/abbreviation variants across 12 canonical territories, mixed `DD/MM/YYYY` and `YYYY-MM-DD` date formats, and inconsistent `Purpose` labels).

2. **Backend API & Normalization (`backend/utils/normalize.js`, `backend/server.js`)**
   - Designed read-time normalization helpers so existing MongoDB records remain untouched while delivering accurate counts (e.g., 421 active outlets across casing variants, 12 canonical territories).
   - Implemented REST endpoints with validation, pagination, filtering, and error handling:
     - Enhanced `/api/dashboard`, `/api/outlets`, `/api/bdms`, `/api/billing`
     - Added `/api/health`, `/api/outlets/:code`, `/api/bdms/:code`, `/api/visits` (`GET`/`POST`), `/api/visits/:id` (`PATCH`), `/api/billing/outlets`, and `/api/monitoring`.

3. **Frontend Implementation (`frontend/src/`)**
   - Preserved the existing Dashboard and Outlets layout/functionality and modularized the application into clean TypeScript components (`DashboardPage`, `OutletsPage`, `OutletMap`, `BdmPage`, `VisitsPage`, `BillingPage`, `MonitoringPage`).
   - Integrated Leaflet for the interactive outlet map (712 geocoded Tamil Nadu outlets) and browser Geolocation API for visit check-in GPS capture with graceful denied-permission handling.
   - Built the 5-point Visit Checklist, Check-In/Check-Out duration calculator, Billing analytics, and Manager Monitoring screens.

4. **Build, Deployment Config & Verification**
   - Configured environment variable templates (`backend/.env.example`, `frontend/.env.example`), `render.yaml`, `frontend/vercel.json`, and `README.md`.
   - Verified syntax checks (`node --check`), production build (`npm run build`), REST endpoint responses, and UI rendering.

## Human Review & Ownership
- All existing MongoDB records (`12` BDMs, `820` outlets, `2,142` billing rows, `5,904` visits) were preserved untouched.
- External deployment steps (creating GitHub repository, MongoDB Atlas cluster, Render service, Vercel deployment, and recording the demo video) are executed and verified by the project owner.
