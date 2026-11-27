# MediRelay — Unified Healthcare Platform & AI Clinical Handoff

MediRelay is an AI-powered healthcare application and medical history management platform built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase**. It provides synchronized electronic health records, daily medication adherence reminders, AI-driven diagnostic lab extraction, and automated medical handoff reports.

Designed mobile-first with Capacitor readiness for Android & iOS native builds.

---

## 🚀 Key Features

### 1. Patient Portal (Mobile-First Android Shell)
- **Home Dashboard (`/patient/dashboard`)**: Patient ID card with blood group, active prescriptions, medicine reminder actions (Take/Skip), upcoming visits, and real-time record synchronization indicator.
- **Medical Timeline (`/patient/timeline`)**: Chronological vertical track connecting consultations, prescriptions, lab results, and imaging with category filters.
- **Prescriptions & Adherence (`/patient/prescriptions`)**: Active regimens, dosage slots (Morning 8:00 AM, Afternoon 1:00 PM, Night 8:00 PM), food instructions, and adherence logger.
- **Diagnostic Lab Reports (`/patient/labs`)**: Parameter inspection (e.g., Complete Blood Count), measured values vs. biological reference ranges, abnormal flags, and verified PDF downloads.
- **Radiology Imaging Gallery (`/patient/imaging`)**: Grayscale DICOM-style canvas inspection viewer for X-rays, CT, and MRI scans.
- **Appointments & Follow-ups (`/patient/appointments`)**: Care calendar strip view, confirmed visits, and instructions.
- **Notifications Center (`/patient/notifications`)**: Live medication reminders, urgent clinical follow-up badges, and mark-all-read.
- **Patient Profile (`/patient/profile`)**: Verified MediRelay Health ID, emergency contacts, known allergies, and inline profile editing.

### 2. Hospital & Staff Portal (Responsive Desktop + Mobile Drawer)
- **Clinical Dashboard (`/hospital/dashboard`)**: Workload metrics (Patients, Consults, Prescriptions, Labs, Scans, Follow-ups) and live facility feed.
- **Patient Lookup (`/hospital/search`)**: Real-time search by unique MediRelay ID (`MR-1001`, `MR-1002`, etc.).
- **Medical Records Vault (`/hospital/records/[id]`)**: Full clinical history inspection and **One-Click AI Medical Handoff Report Generator**.
- **Record Consultation (`/hospital/consultations`)**: Document clinical symptoms, diagnosis, and treatment advice.
- **Issue Prescriptions (`/hospital/prescriptions`)**: Multi-drug prescription form that auto-generates patient daily dosage reminder schedules.
- **AI Lab Report Ingestion (`/hospital/labs`)**: Multimodal OCR parameter extraction from uploaded diagnostic reports with human-in-the-loop verification.
- **Upload Imaging Scans (`/hospital/imaging`)**: Record radiology reports, scan modalities, and radiologist findings.
- **Follow-up Management (`/hospital/followups`)**: Schedule encounters and manage completion status.
- **Facility Alerts (`/hospital/notifications`)**: Live hospital encounter audit logs.

### 3. AI & Backend Architecture
- **In-App API Route Handlers** (Replaced legacy Deno edge functions):
  - `POST /api/ai/extract-lab-report`: Multimodal document OCR extraction powered by Google Gemini.
  - `POST /api/ai/generate-handoff-report`: Automated clinical synthesis across 6 medical tables.
- **File Storage**:
  - Encrypted documents (lab PDFs, radiology images) are stored in the private Supabase Storage bucket **`medical-documents`**.
  - Access is granted via short-lived signed URLs (1-hour expiration) generated via `@supabase/ssr`.

---

## ⚙️ Quick Start & Setup

### 1. Prerequisites
- Node.js v18+ (tested on v22.14)
- npm or pnpm

### 2. Environment Configuration
The `.env.local` file is pre-configured with your Supabase credentials:
```env
NEXT_PUBLIC_SUPABASE_URL=https://kriftgkllshyetgfekmr.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_dX1t5rjWh76xw094EXpeGw_wo0-p6eH

# (Optional) For AI Lab Extraction & AI Handoff Summaries:
GEMINI_API_KEY=your_gemini_api_key_here
```

### 3. Database Migration (One-time Setup)
To create all 16 tables, storage buckets, RLS policies, sequences, and demo data:
1. Open your **[Supabase SQL Editor](https://supabase.com/dashboard/project/kriftgkllshyetgfekmr/sql/new)**.
2. Open `supabase/schema.sql` in this repo, copy all contents, paste into the editor, and click **Run**.

### 4. Run Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### 5. Production Build Verification
```bash
npm run build
npm run start
```

---

## 📱 Mobile Native Build (Capacitor)

The project includes `capacitor.config.json` pre-configured for Android and iOS builds:
```bash
# 1. Build Next.js static output
npm run build

# 2. Add native platform targets (when ready)
npx cap add android
npx cap add ios

# 3. Synchronize assets to native shells
npx cap sync
npx cap open android
```

---

## 👥 Demo Logins

| Portal | Identifier | Password | Notes |
|---|---|---|---|
| **Patient Portal** | `aarav@demo.health` | `Patient@123` | Auto-fill button available on login screen |
| **Hospital Staff** | `HOSP-001` | `Hospital@123` | City Care Hospital |
| **Hospital Staff** | `HOSP-002` | `Hospital@123` | Metro Medical Centre |

---

## 📁 Project Structure

```
Medi-Relay/
├── src/
│   ├── app/
│   │   ├── (auth)/             # Login & Registration flows
│   │   ├── (patient)/          # Patient Portal screens
│   │   ├── (hospital)/         # Hospital Staff Portal screens
│   │   ├── api/ai/             # Gemini Route Handlers (extract & handoff)
│   │   ├── globals.css         # Tailwind & clinical design system tokens
│   │   └── layout.tsx          # Root shell & typography
│   ├── components/ui.tsx       # Shared UI components (Modal, Spinner, Badge, StatCard)
│   ├── lib/api.ts              # Data queries & mutation services
│   └── types/index.ts          # Unified TypeScript domain models
├── utils/supabase/             # Supabase SSR client, server & middleware helpers
├── supabase/schema.sql         # Complete PostgreSQL schema & seed migration
├── capacitor.config.json       # Mobile packaging settings
├── middleware.ts               # Next.js session refresh & route protection
└── .env.local                  # Supabase & API keys
```
