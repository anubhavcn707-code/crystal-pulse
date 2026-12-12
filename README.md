# Crystal Pulse

Crystal Pulse is an internal monthly performance check-in web application built for Crystal Group (1 manager and 20 employees).

## Features
- **Demo Role Switcher**: Hardcoded dropdown login for 1 manager and 20 employees, persisted in `sessionStorage` with logout support.
- **Role-Based Access**: Managers can create and update monthly reviews; employees can only view their own reviews (enforced in UI routing and data queries).
- **Manager Dashboard**:
  - Select employee and month (`YYYY-MM`, no future months).
  - Accessible 1–5 score selectors for Output Quality, Attendance, and Teamwork.
  - Required written comment (20–1000 chars) with live character counter and XSS HTML stripping.
  - Upsert flow with confirmation modal when a review already exists for `(employee_id, month)`.
  - Monthly overview: `"X of 20 reviewed this month"` progress bar, clickable `"Not yet reviewed"` employee list, and per-dimension team averages.
  - AI tools: Feedback Quality Check (with `"Use rewrite"`), Improvement Actions for averages `<= 2.5`, and an HR Assistant backed by deterministic facts computed in code.
- **Employee Dashboard**:
  - Newest-first timeline with scores, overall average (1 decimal), comment, and timestamp.
  - Pure SVG score trend mini chart across months.
  - Cached `"Summarise my last 3 months"` AI summary, skeleton loaders, and empty state.
- **Theme & Accessibility**: Light and dark themes using CSS variables, OS `prefers-color-scheme` default, `localStorage` persistence with zero-flash load script, responsive mobile-first layout (320px+), keyboard navigation, and `prefers-reduced-motion` support.

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
   - `VITE_SUPABASE_URL` — Your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — Your Supabase anonymous public key
   - `GROQ_API_KEY` — Your Groq API key (server-side only; never prefix with `VITE_`)

   > Note: If `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are omitted locally, Crystal Pulse runs in local Demo Storage mode with pre-seeded sample data.

## Supabase Setup

1. Create a new project in [Supabase](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard.
3. Paste the contents of [`schema.sql`](./schema.sql) and run it to create the `reviews` table, constraints, prototype RLS policies, and realistic seed data.
4. Copy your **Project URL** and **anon public key** from **Project Settings → API** into `.env.local` (and Vercel environment variables).

## Groq Setup

1. Create a free API key at [GroqCloud Console](https://console.groq.com).
2. Add `GROQ_API_KEY` to `.env.local` for local Vercel CLI dev (`vercel dev`) and to your Vercel project's **Environment Variables** for deployment.
3. `/api/ai` (`api/ai.js`) uses `llama-3.3-70b-versatile` strictly on the server so `GROQ_API_KEY` is never exposed to the browser.

## Running Tests & Build

```bash
# Run the Vitest + React Testing Library suite
npm test

# Run the production Vite build
npm run build
```

## Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket (`.gitignore` excludes `.env*` files).
2. Import the project in [Vercel](https://vercel.com) (framework preset: **Vite**).
3. Add the three environment variables in **Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `GROQ_API_KEY`
4. Deploy. Vercel serves the Vite SPA from `dist/` and automatically deploys `api/ai.js` as a serverless function at `/api/ai`.
