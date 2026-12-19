# ALEGN backend foundation

This repository contains Vercel serverless API routes and the Supabase schema for ALEGN's standalone job platform.

## Workflow retained from the WordPress job portal

- Job seeker registers and signs in; profile includes skills, experience, CV and portfolio.
- Job seeker browses published vacancies, applies, and tracks application status.
- Employer registers and signs in; company profile is saved.
- Employer creates a vacancy; new vacancies enter pending review.
- ALEGN admin reviews and publishes or rejects vacancies.
- Employer reviews applications to vacancies owned by that employer.

## Setup still required

1. Create a Supabase project.
2. Run supabase/schema.sql in its SQL Editor.
3. Add SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to Vercel Project Settings > Environment Variables (Production and Preview).
4. Install dependencies and deploy.

The API intentionally fails closed until Supabase credentials are configured. No credentials are committed to GitHub. Authentication UI, email verification/password reset, CV upload storage, and admin moderation UI still need to be connected and tested before launch.

## API routes

- GET /api/jobs — published vacancies
- POST /api/jobs — employer submits a vacancy for review (Bearer token)
- GET /api/applications — current user's applications, or applications for employer-owned jobs
- POST /api/applications — submit an application (Bearer token)
- GET /api/profile — current account profile (Bearer token)
- PATCH /api/profile — update candidate or employer profile (Bearer token)
