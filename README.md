# IIOI LMS demonstration

A separate local Next.js learning management demo with persistent SQLite storage.

## Setup

Use Node.js 26 or newer. Run `npm install`, then `npm run dev` and open http://localhost:3000. Copy .env.example to .env.local to customize settings. The database is created and seeded on first access in .data. Stop the server and remove .data to reset the demo.

## Demo login

Admin: admin@iioi.demo / DemoAdmin2026!

Student: student@iioi.demo / DemoStudent2026!

Teacher: teacher@iioi.demo / DemoTeacher2026!

These are public demo credentials. Set DEMO_PASSWORD before initial seeding to override them. Existing accounts are unchanged.

Run `npm test` for the isolated workflow test and `npm run build` for production compilation. Run `npm start` after building. Deployment requires a persistent writable disk, HTTPS and COOKIE_SECURE=true. This demo is intended for a controlled environment.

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
