# ChessClass — MVP starter

A React/Vite chess teaching room with separate student boards, Lichess/FEN/PGN import, and live teacher monitoring.

## What is included

- Teacher dashboard to prepare an exercise and create a room.
- Student join page using a room code/link.
- Separate board for each student.
- Teacher dashboard updates when student positions change.
- Import from FEN, PGN, public Lichess game URLs, and public Lichess study URLs.
- Move history, reset position, and student link sharing.

## Requirements

- Node.js 18 or newer
- A Supabase project (free tier is enough for testing)

## 1. Install

```bash
npm install
```

## 2. Configure Supabase

1. Create a project at https://supabase.com/.
2. Open the SQL Editor in your Supabase project.
3. Copy and run the contents of `supabase/schema.sql`.
4. In Project Settings → API, copy the Project URL and anon/public key.
5. Copy `.env.example` to `.env` and fill in the values:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

6. In Supabase, open Database → Replication (or Publications) and confirm `student_boards` is enabled for `supabase_realtime`. The SQL file attempts to add it automatically.

## 3. Run locally

```bash
npm run dev
```

Open the local URL shown by Vite. Open a second browser or an incognito window to test the student view.

## 4. Deploy

You can deploy the Vite project to Vercel or Netlify:
- Push this folder to a GitHub repository.
- Import the repository into Vercel/Netlify.
- Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables.
- Deploy.

## Important MVP security note

The supplied SQL policies are deliberately open so a classroom prototype can work without a login system. Anyone who knows a room code and can access the app's public anon key can read or modify classroom records. Do not use this configuration for private student data or public production use. Before wider deployment, add teacher authentication, teacher ownership of rooms, student access tokens, server-side validation, and restrictive Row Level Security policies.

## Current limitations

- Lichess imports work with public game/study URLs where Lichess permits browser requests. If a link cannot be imported, paste its PGN or FEN instead.
- PGN import loads the final position of the game. This version does not yet let the teacher select a move number from the PGN.
- Promotions default to a queen.
- Student moves are legal chess moves. The app does not yet check whether a move is the intended solution.
- Reset restores the original exercise position.
- Teacher dashboard is intended to stay open during the lesson.
- No account system, saved exercise library, chat, timers, or class reports yet.

## Suggested next improvements

1. Teacher login and secure classroom permissions.
2. Select a specific position from a PGN move list.
3. Teacher-defined solution lines and automatic move feedback.
4. Multiple exercises within one lesson.
5. Export student move histories after class.
