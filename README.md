# IIOI LMS demonstration

A Next.js learning management demo with SQLite locally and MongoDB on Vercel.

## Setup

Use Node.js 22.24 or newer (Node.js 24 recommended). Run `npm install`, then `npm run dev` and open http://localhost:3000. Copy .env.example to .env.local to customize settings. The database is created and seeded on first access in .data. Stop the server and remove .data to reset the demo.

## Demo login

Admin: admin@iioi.demo / DemoAdmin2026!

Student: student@iioi.demo / DemoStudent2026!

Teacher: teacher@iioi.demo / DemoTeacher2026!

These are public demo credentials. Set DEMO_PASSWORD before initial seeding to override them. Existing accounts are unchanged.

Run `npm test` for the isolated workflow test and `npm run build` for production compilation. Run `npm start` after building. For deployment, use MongoDB and HTTPS with COOKIE_SECURE=true. This demo is intended for a controlled environment.

## Chatbot

The public “Ask IIOI” widget answers course and admission questions. In Admin →
Message Automation, the drafting assistant can prepare text for a template.
Administrators can also enable or disable public chat and edit its welcome
message and guidance.

By default, replies use local patterns and are labeled demo mode. For live AI,
set `OPENAI_API_KEY` in `.env.local` and optionally `OPENAI_MODEL`, then restart
the server. The default model is `gpt-4o-mini`. API usage is billed separately.
Live chat sends the conversation and published course details to OpenAI.
Keep the key server-side and avoid entering sensitive information. Drafts
require review and saving before they can be used in automation.

## One-click demo sign-in

In development, the sign-in page offers Admin and Student buttons that create
sessions for the seeded demo accounts. Set `DEMO_MODE=false` to require
credentials. Production builds disable one-click access by default. Set
`DEMO_MODE=true` only for a private demonstration environment.
# Demo

## Deploy on Vercel with MongoDB Atlas

1. Create an Atlas database user with read/write access to the chosen database.
2. In Atlas Network Access, allow connections from your deployment's egress
   addresses. If using 0.0.0.0/0 for a demo, use a strong database password and
   restrict database-user privileges. Prefer a private network or fixed egress
   where available.
3. In Vercel Project Settings → Environment Variables, set
   `MONGODB_URI` to the Atlas connection string and optionally
   `MONGODB_DB=iioi_lms`. Use Node.js 24 or another supported version at least
   22.24.
4. For a **private demo only**, set `DEMO_MODE=true` to enable one-click admin
   and student access. Anyone reaching that deployment can enter the admin
   account. Protect the deployment with Vercel Deployment Protection.
   For a public deployment leave demo mode off and set a strong unique
   `DEMO_PASSWORD` before the first seed.
5. Redeploy after changing environment variables. The first API request seeds
   the MongoDB database. Local SQLite data is not automatically transferred. If DEMO_PASSWORD is set before seeding, it becomes the password for all seeded demo accounts.

MongoDB is selected whenever `MONGODB_URI` is set. Vercel requires it and never
falls back to a filesystem database. Local development without the variable
continues to use SQLite. Keep the URI and passwords out of source control.

Run `MONGODB_URI=... npm run test:mongo` against a test server to exercise the
MongoDB workflow in a randomly named temporary database. The test drops only
that temporary database afterward.
