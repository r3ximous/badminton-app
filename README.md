# Badminton Tracker PWA

A Progressive Web App for tracking badminton sessions, games, and leaderboards.

## Quick Start

### Prerequisites
- Node.js 18+ and npm/yarn
- Supabase account (free tier available)

### Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Update `.env.local` with your Supabase credentials.

3. **Create Supabase project:**
   - Go to [supabase.com](https://supabase.com)
   - Create a new project
   - Run the schema SQL from `roadmap.md` Section 5.1 in the SQL editor
   - Configure Google OAuth in Auth settings

4. **Run development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) to see the app.

### Build & Deploy

```bash
# Build for production
npm run build

# Start production server
npm start
```

Deploy to Vercel:
```bash
npm i -g vercel
vercel
```

## Project Structure

```
badminton-app/
├── app/
│   ├── globals.css       # Tailwind CSS imports
│   ├── layout.tsx        # Root layout with PWA metadata
│   ├── page.tsx          # Home page
│   └── sw.ts             # Service Worker for PWA
├── lib/
│   ├── db.ts             # Dexie.js (IndexedDB) schema
│   └── supabase.ts       # Supabase client
├── public/
│   └── manifest.json     # PWA manifest
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── next.config.js
├── postcss.config.js
└── .eslintrc.json
```

## Documentation

See [roadmap.md](./roadmap.md) for:
- Architecture decisions
- Database schema & RLS policies
- Implementation phases
- Security architecture
- Cost projections

## Development

### Code Generation
- ESLint: `npm run lint`

### Testing
- RLS policies: Use curl with anon key (see Section 10.1 in roadmap)
- Offline mode: DevTools → Network → Offline

## Phases

- **Phase 0:** Foundation (Week 1) - PWA + Auth
- **Phase 1:** MVP Core (Weeks 2-4) - Sessions, Games, Leaderboard
- **Phase 2:** Enhanced Stats (Weeks 5-7) - Partner stats
- **Phase 3:** Ratings (Weeks 8-10) - ELO system
- **Phase 4:** Monetization (Weeks 11-14) - Multi-tenancy prep
- **Phase 5:** Native Escape Hatch - Capacitor wrap

## Support

For issues or questions, check the roadmap or open a GitHub issue.
