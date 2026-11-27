# Implementation Plan: MediRelay Next.js + Supabase Migration & Mobile Readiness

## Overview
Migrate MediRelay from a Vite SPA prototype to a production-ready Next.js (App Router) full-stack application with Supabase SSR Auth, cookie-based session middleware, route protection, native Server Actions & Route Handlers replacing Supabase Edge Functions, and Capacitor-ready mobile architecture.

---

## Architecture & Design Decisions

### 1. Framework & Routing
- **Framework**: Next.js 14/15 with **App Router** and TypeScript.
- **Directory Layout**:
  - `src/app/(auth)/login/patient/page.tsx`
  - `src/app/(auth)/login/hospital/page.tsx`
  - `src/app/(auth)/register/patient/page.tsx`
  - `src/app/(patient)/patient/layout.tsx` (Bottom tab navigation bar, safe-area insets)
  - `src/app/(patient)/patient/dashboard/page.tsx` (Home)
  - `src/app/(patient)/patient/records/page.tsx`
  - `src/app/(patient)/patient/notifications/page.tsx`
  - `src/app/(patient)/patient/profile/page.tsx`
  - `src/app/(hospital)/hospital/layout.tsx` (Desktop sidebar + mobile slide-out drawer)
  - `src/app/(hospital)/hospital/dashboard/page.tsx`
  - `src/app/(hospital)/hospital/search/page.tsx`
  - `src/app/(hospital)/hospital/records/[id]/page.tsx`
  - `src/app/(hospital)/hospital/consultations/page.tsx`
  - `src/app/(hospital)/hospital/prescriptions/page.tsx`
  - `src/app/(hospital)/hospital/labs/page.tsx`
  - `src/app/(hospital)/hospital/imaging/page.tsx`
  - `src/app/(hospital)/hospital/followups/page.tsx`
  - `src/app/(hospital)/hospital/profile/page.tsx`
  - `src/app/api/ai/extract-lab-report/route.ts` (replaces edge function)
  - `src/app/api/ai/generate-handoff-report/route.ts` (replaces edge function)

### 2. Supabase Auth & Middleware
- Use `@supabase/ssr` (`createBrowserClient`, `createServerClient`).
- **Middleware (`src/middleware.ts`)**:
  - Automatically refreshes Auth cookies via Supabase SSR client.
  - Role-based route guard:
    - Unauthenticated users attempting to access `/patient/*` or `/hospital/*` are redirected to respective login pages.
    - Patient users accessing `/hospital/*` redirected to `/patient/dashboard`.
    - Hospital staff accessing `/patient/*` redirected to `/hospital/dashboard`.
- **Database Auth Integration**:
  - Tie `patients.auth_user_id` and `hospital_users.auth_user_id` directly to `auth.users(id)`.
  - Database triggers handle patient profile creation on `auth.users` sign up.
  - Storage bucket policies allow patient and hospital staff access based on authenticated identity (`auth.uid()`).

### 3. Backend & AI Services
- Move Deno edge functions to Next.js API Route handlers:
  - `extract-lab-report`: Handles file retrieval from Supabase Storage + Google Gemini API parsing + JSON normalization + graceful fallback.
  - `generate-handoff-report`: Queries patient clinical tables + summarizes with Gemini / local fallback + saves to `medical_handoff_reports`.
- Server Actions for form submissions (new consultation, prescription with reminders, appointments, profile updates).

### 4. Mobile Architecture (Capacitor Ready)
- Responsive mobile shell maintained via `.app-container` and CSS safe areas (`env(safe-area-inset-bottom)`).
- Capacitor plugins can bind cleanly to web standards (camera, filesystem, notifications) without breaking web Next.js functionality.

---

## Phased Task Breakdown

### Phase 1: Setup & Project Scaffolding
- [ ] Task 1.1: Initialize Next.js project with App Router, TypeScript, Tailwind CSS, Lucide icons, and `@supabase/ssr`.
- [ ] Task 1.2: Set up Tailwind theme, fonts, animations, and CSS components from the existing design system.
- [ ] Task 1.3: Configure Supabase SSR utility helpers (`client.ts`, `server.ts`, `middleware.ts`).

### Phase 2: Database Schema & Auth Setup
- [ ] Task 2.1: Create updated migration script for new Supabase project (clean `auth.users` linking, RLS policies, MediRelay ID sequence).
- [ ] Task 2.2: Implement `src/middleware.ts` for route protection and cookie session management.
- [ ] Task 2.3: Build auth pages (Patient Login/Register, Hospital Login) with Supabase Auth actions.

### Phase 3: Core API & Server Actions
- [ ] Task 3.1: Port data models and unified types (`src/types/index.ts`).
- [ ] Task 3.2: Implement data access layer / server actions (patients, consultations, prescriptions, lab reports, appointments).
- [ ] Task 3.3: Port Edge Functions into Next.js Route Handlers (`/api/ai/extract-lab-report` and `/api/ai/generate-handoff-report`).

### Phase 4: Patient Portal Migration
- [ ] Task 4.1: Patient layout with bottom navigation bar and notification badge.
- [ ] Task 4.2: Patient Home / Dashboard screen.
- [ ] Task 4.3: Patient Records screen (timeline, consultations, prescriptions, labs, imaging, dataset).
- [ ] Task 4.4: Patient Notifications & Profile screens.

### Phase 5: Hospital Portal Migration
- [ ] Task 5.1: Hospital layout (collapsible desktop sidebar + mobile drawer).
- [ ] Task 5.2: Hospital Dashboard & Patient Search.
- [ ] Task 5.3: Hospital Patient Records & Medical Handoff Report modal.
- [ ] Task 5.4: Clinical entry screens: Consultations, Prescriptions (dynamic medicine schedule generator).
- [ ] Task 5.5: Diagnostics & Scheduling: Lab Reports (AI extraction wizard), Imaging Reports, Follow-ups, and Profile.

### Phase 6: Mobile Readiness & Final Verification
- [ ] Task 6.1: Add Capacitor config & mobile viewport/safe-area optimization.
- [ ] Task 6.2: End-to-end verification of patient and hospital workflows.
