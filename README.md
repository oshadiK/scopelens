# ScopeLens

Requirements and scope triage for small software teams. Next.js + SQLite.

## Run
1. Node.js 20.9 or newer
2. `npm install`
3. Copy `.env.example` to `.env.local` (optional; add GEMINI_API_KEY or ANTHROPIC_API_KEY)
4. `npm run dev`, then open http://localhost:3000

No key? It still works with rule-based checks. A key adds full AI extraction.

## Where things are
- `app/page.js` the whole interface
- `lib/rules.js` vague-word and missing-case rules
- `lib/ai.js` Gemini / Claude call
- `lib/db.js` SQLite tables (projects, versions, change_requests); file is created at `data/scopelens.db`
- `app/api/**` route handlers
