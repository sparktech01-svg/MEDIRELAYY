# MediRelay Hospital HMS Database Integration & Demo Guide

This guide explains how **MediRelay's Hospital Management System (HMS) API Integration** works, how to register a new hospital with an external database API, and the exact **Demo Credentials** you can use to demonstrate live database fetching to your project guide.

---

## 1. Architecture Overview

Each hospital in MediRelay connects independently to its own existing HMS / LIMS database through a **REST or HL7 FHIR R4 API Connector**—hospitals never connect directly to each other.

```
[External Hospital HMS / Demo API]
   (GET /api/demo-hms/records + x-hms-api-key)
                 │
                 ▼
[MediRelay Sync Engine (/api/hospital/integrations)]
   1. Validates API Key & fetches JSON patient records
   2. Upserts Patients (MR-2051, MR-2052, MR-2053)
   3. Imports Consultations, Lab Reports (+ Parameters),
      Prescriptions (+ Medicines), Imaging, & Timeline
                 │
                 ▼
[Supabase PostgreSQL + Hospital Dashboard + Patient History]
```

---

## 2. Demo Credentials (Copy & Paste for Live Demo)

### A. Built-in Demo HMS API (Fake Hospital Database)
Use these exact values in **Hospital Registration (`/register/hospital`)** or in **Data Integration (`/hospital/integrations`)**:

| Field | Value to Enter |
|---|---|
| **HMS Source Name** | `Apex Clinical HMS` (or any name) |
| **Integration Type** | `REST API Integration` (or `HL7 FHIR R4 API`) |
| **HMS Connector Endpoint URL** | `/api/demo-hms/records` *(or full URL: `https://<your-domain>/api/demo-hms/records`)* |
| **HMS API Key (`x-hms-api-key`)** | `mr_demo_hms_live_2026_key` |

> **Tip:** Both `/register/hospital` and `/hospital/integrations` also have an **"Auto-fill Demo HMS API"** / **"1-Click Connect Demo HMS"** button that fills these fields automatically.

### B. Demo Hospital Logins (`/login/hospital`)
| Hospital Name | Hospital ID | Password |
|---|---|---|
| City Care Hospital | `HOSP-001` | `Hospital@123` |
| Metro Medical Centre | `HOSP-002` | `Hospital@123` |
| *Newly Registered Hospital* | `HOSP-003` *(auto-assigned)* | *Password you set* |

### C. Synced Demo Patient IDs (Imported from Demo HMS API)
Once you connect and sync the Demo HMS API, the following 3 patients and their complete clinical histories are imported into Supabase:

| MediRelay ID | Patient Name | Location | Key Synced Records |
|---|---|---|---|
| **`MR-2051`** | Meenakshi Sundaram | Chennai, Tamil Nadu | Type 2 Diabetes consult, HbA1c (7.9% High) + FBS + TSH lab report, Metformin/Thyronorm Rx, Abdominal USG |
| **`MR-2052`** | Rohan Deshmukh | Pune, Maharashtra | Cardiac screening consult, Lipid Profile + CBC (LDL 148 High), Atorvastatin Rx, Chest X-Ray PA |
| **`MR-2053`** | Fatima Begum | Hyderabad, Telangana | Anemia + Hypertension consult, CBC & Serum Ferritin (Hb 9.8 Low), Ferrous Ascorbate + Telmisartan Rx |

*(Pre-existing seeded patients `MR-1001` through `MR-1005` also remain available.)*

---

## 3. Step-by-Step Demo Script (For Your Guide)

### Flow 1: Register a New Hospital & Sync Database During Onboarding
1. Open `/login/hospital` and click **"Register New Hospital & Connect HMS"** (or go directly to `/register/hospital`).
2. Enter your hospital's details (Name, Official Email, Password, State & District).
3. Under **3. Connect Hospital Database / HMS API Now**, click **"Fill Demo HMS API"** (or paste `/api/demo-hms/records` and `mr_demo_hms_live_2026_key`).
4. Click **"Register Hospital & Sync HMS"**.
5. MediRelay assigns a new Organization ID (e.g., `HOSP-003`), immediately calls the HMS endpoint, authenticates via `x-hms-api-key`, imports 3 patients + clinical records into Supabase, and displays the summary.
6. Click **"Open Hospital Dashboard"** to enter the live workspace.

### Flow 2: Connect or Re-Sync from an Already Logged-In Hospital
1. Log in at `/login/hospital` (e.g. `HOSP-001`).
2. On `/hospital/dashboard`, click **"Connect HMS API"** (or go to `/hospital/integrations` from the **Data Integration** tile).
3. Click **"1-Click Connect Demo HMS"** or **"Connect New Source"**, paste the Endpoint URL and API Key, and click **"Fetch Database & Connect Source"**.
4. You will see a green confirmation banner with clickable links to **`MR-2051`**, **`MR-2052`**, and **`MR-2053`**.
5. Go to **Patient History Search (`/hospital/search`)** or click any synced patient ID to inspect their full synchronized consultations, lab parameters, prescriptions, and imaging!
6. On the **Hospital Dashboard (`/hospital/dashboard`)**, the **Live HMS Database Connector Bar** shows the connected source and lets you click **"Sync HMS Now"** anytime.

---

## 4. One-Time Supabase Setup Checklist

Make sure these SQL migrations have been run in your **Supabase SQL Editor**:
1. `supabase/schema.sql` (base tables)
2. `supabase/migrations/20261204_hospital_integrations.sql` (creates `hospital_integrations` table)
3. `supabase/migrations/20261205_hospital_integrations_api_key.sql` (adds `api_key`, `api_key_masked`, and `synced_patient_ids` columns)
4. `supabase/migrations/20261206_supabase_hms_and_api_integration_datasets.sql` (creates & seeds separate `hms_api_integrations_dataset` + `hms_demo_dataset` tables and RPCs in Supabase — zero dataset stored in app code)

---

## 5. Connecting Your Own External HMS / REST API

Any external hospital server can integrate with MediRelay by exposing a `GET` endpoint that validates `x-hms-api-key` and returns JSON in this shape:

```json
{
  "source_system": "Your Hospital HMS v1.0",
  "patients": [
    {
      "medi_relay_id": "MR-3001",
      "full_name": "Patient Full Name",
      "date_of_birth": "1990-01-15",
      "gender": "Male",
      "mobile_number": "9876543210",
      "blood_group": "O+",
      "known_allergies": "None",
      "consultations": [],
      "lab_reports": [],
      "prescriptions": [],
      "imaging_reports": []
    }
  ]
}
```
