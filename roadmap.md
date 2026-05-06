

```markdown
# Badminton Tracker — Comprehensive Project Roadmap

**Version:** 1.0  
**Date:** 2026-05-06  
**Constraint Model:** $0 upfront budget, solo developer, part-time, single-group MVP with future SaaS escape hatch.

---

## 1. Executive Summary

Build a Progressive Web App (PWA) for a nomadic recreational badminton group that rotates between courts based on pricing. The app must track sessions (booked court time), games within sessions (1v1 singles, fixed doubles, rotating/social doubles), and generate leaderboards. The client explicitly rejected existing website applications and requires an app-based interface. Due to zero budget for App Store fees, a PWA is the only viable delivery mechanism that satisfies "app-like" behavior without native store gatekeeping.

**Primary Goal:** Deliver a working product to one group.  
**Secondary Goal:** Architect data models and authorization patterns that do not preclude SaaS multi-tenancy in the future, but do not build the SaaS infrastructure now.

---

## 2. Constraints & Non-Goals

### Hard Constraints
| Constraint | Implication |
|---|---|
| **$0 upfront budget** | No Apple Developer Program ($99/yr), no Google Play Console ($25), no paid SaaS tools. |
| **Solo developer, part-time** | Scope must survive 1-2 hours on weekdays + weekends. No ops-heavy infrastructure. |
| **Intermediate software engineer** | No custom auth, no custom sync engines, no CRDTs in MVP. |
| **Client dislikes mobile websites** | PWA must be installable to home screen, full-screen, offline-capable. |
| **No funding yet** | Monetization is v2/v3. Do not build billing, subscriptions, or org management now. |

### Non-Goals (Explicitly Out of Scope)
- Native iOS/Android builds (Flutter, React Native, Lynx)
- Offline score entry / offline writes (MVP is offline-read only)
- ELO/TrueSkill rating system (v3)
- Partnership analytics & head-to-head records (v2)
- SaaS multi-tenancy dashboard (v4+)
- Admin web dashboard (admin features live inside the PWA)
- Stripe billing or in-app purchases
- Push notifications (use in-app banners as fallback for MVP)
- Real-time voice/chat

---

## 3. Architecture Decisions (ADR Summary)

### 3.1 Why PWA over Native
| Factor | PWA | Native (Flutter/Expo/Lynx) |
|---|---|---|
| Upfront cost | **$0** | $124 minimum (Apple + Google) |
| Install method | QR code → Add to Home Screen | App Store review (days/weeks) |
| Offline capability | Service Worker + IndexedDB | Native SQLite |
| Update cadence | Instant (deploy to Vercel) | App Store review cycle |
| Codebase reuse | Same Next.js code for web + mobile | Mobile-only |
| Risk | iOS install friction | Build pipeline complexity, native module drift |

**Decision:** PWA. If the client later demands App Store presence, wrap the identical Next.js codebase in Capacitor (Phase 4 escape hatch).

### 3.2 Why Next.js + Serwist
- Next.js App Router is the default React framework with first-class PWA support.
- Serwist (successor to `next-pwa`) generates the Service Worker with zero config.
- Vercel free tier handles hosting, CI, and preview deployments.
- React knowledge is transferable to 80% of software jobs if this project ends.

### 3.3 Why Supabase
- PostgreSQL is non-negotiable for relational data (sessions → games → players → leaderboard).
- Supabase Auth handles OAuth, JWT refresh, and secure token storage in the browser.
- Row Level Security (RLS) enforces authorization at the database layer without a custom backend.
- Free tier: 500MB DB, 2GB bandwidth, 50K MAU auth, 200 concurrent realtime connections.

### 3.4 Why Dexie.js over LocalStorage/SessionStorage
- IndexedDB is the only browser storage capable of holding structured, queryable data at this scale.
- Dexie.js provides Promise-based, TypeScript-friendly queries with live observables.
- LocalStorage is synchronous, 5MB max, and blocks the main thread.

### 3.5 Why Lynx/Flutter Were Rejected
| Framework | Rejection Reason |
|---|---|
| **Lynx** | 1-year-old ecosystem. No Supabase client, no Stripe SDK, no offline SQLite library, no hiring pool. A research project, not a business foundation. |
| **Flutter** | Requires App Store fees. Dart learning curve adds friction for a solo part-time dev. Supabase Dart client is second-class to JS. |
| **Expo** | Strong contender, but still requires App Store fees and native build tooling. PWA achieves 95% of the goal at $0. |

---

## 4. Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | Next.js 14 (App Router) | Routing, SSR/SSG, API routes |
| **Language** | TypeScript | Type safety across client and DB schema |
| **PWA Engine** | Serwist (`@serwist/next`) | Service worker, offline precaching, runtime caching |
| **Styling** | Tailwind CSS | Utility-first responsive design |
| **UI Components** | shadcn/ui | Accessible, mobile-optimized components |
| **State Management** | React hooks + Dexie live queries | Local reactive state |
| **Server Database** | PostgreSQL (Supabase) | Source of truth, relational integrity |
| **Server Auth** | Supabase Auth (GoTrue) | OAuth (Google/Apple), email/password, JWT |
| **Server Realtime** | Supabase Realtime | Live scoreboard updates during sessions |
| **Client Database** | Dexie.js (IndexedDB wrapper) | Offline cache for reads |
| **Hosting** | Vercel (free tier) | Edge CDN, preview deployments |
| **Version Control** | GitHub (public or private) | CI/CD via Vercel Git integration |
| **Schema Migrations** | Supabase CLI / Dashboard | PostgreSQL DDL management |

---

## 5. Database Schema

### 5.1 PostgreSQL (Source of Truth)

```sql
-- Users + Auth handled by Supabase Auth
-- We only store app-specific profile data

CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('admin', 'player')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- A session = one court booking block
CREATE TABLE public.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location_name TEXT NOT NULL,
    court_name TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    cost_total NUMERIC(10,2),
    status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'completed', 'cancelled')),
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Who showed up
CREATE TABLE public.session_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.sessions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    UNIQUE(session_id, user_id)
);

-- A game within a session
CREATE TABLE public.games (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.sessions(id) ON DELETE CASCADE,
    game_type TEXT DEFAULT 'doubles' CHECK (game_type IN ('singles', 'doubles')),
    team_a_score INTEGER NOT NULL,
    team_b_score INTEGER NOT NULL,
    status TEXT DEFAULT 'completed' CHECK (status IN ('live', 'completed', 'abandoned')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Players in a game, assigned to a team
CREATE TABLE public.game_players (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id UUID REFERENCES public.games(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    team TEXT NOT NULL CHECK (team IN ('A', 'B')),
    UNIQUE(game_id, user_id)
);

-- Simple leaderboard cache (updated via trigger)
CREATE TABLE public.leaderboard (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id),
    games_played INTEGER DEFAULT 0,
    wins INTEGER DEFAULT 0,
    losses INTEGER DEFAULT 0,
    win_rate NUMERIC(5,2) GENERATED ALWAYS AS (
        CASE 
            WHEN games_played > 0 THEN (wins::NUMERIC / games_played) * 100 
            ELSE 0 
        END
    ) STORED,
    last_updated TIMESTAMPTZ DEFAULT NOW()
);

-- Audit log for sensitive actions
CREATE TABLE public.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id),
    action TEXT NOT NULL,
    table_name TEXT,
    record_id UUID,
    old_data JSONB,
    new_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Security events for anomaly detection
CREATE TABLE public.security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    user_id UUID,
    ip_address INET,
    user_agent TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_security_events_type_time ON security_events(event_type, created_at);
```

### 5.2 Row Level Security Policies

**Enable RLS on every table:**
```sql
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE games ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_participants ENABLE ROW LEVEL SECURITY;
```

**Policies:**
```sql
-- Profiles: readable by all authenticated, update own only
CREATE POLICY "Profiles readable by all authenticated users"
ON profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users update own profile"
ON profiles FOR UPDATE TO authenticated USING (id = auth.uid());

-- Sessions: readable by all authenticated, insert by admins only
CREATE POLICY "Sessions readable by all authenticated"
ON sessions FOR SELECT TO authenticated USING (true);

CREATE POLICY "Only admins create sessions"
ON sessions FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Games: readable by all, insert by admins only
CREATE POLICY "Games readable by all authenticated"
ON games FOR SELECT TO authenticated USING (true);

CREATE POLICY "Only admins insert games"
ON games FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Game Players: readable by all, insert by admins only
CREATE POLICY "Game players readable by all authenticated"
ON game_players FOR SELECT TO authenticated USING (true);

CREATE POLICY "Only admins insert game players"
ON game_players FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
);

-- Leaderboard: read-only for all authenticated
CREATE POLICY "Leaderboard readable by all authenticated"
ON leaderboard FOR SELECT TO authenticated USING (true);
```

### 5.3 Database Triggers

**Leaderboard auto-update on game completion:**
```sql
CREATE OR REPLACE FUNCTION update_leaderboard()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO leaderboard (user_id, games_played, wins, losses)
    SELECT 
        gp.user_id,
        COUNT(*) as games_played,
        COUNT(CASE WHEN 
            (gp.team = 'A' AND g.team_a_score > g.team_b_score) OR
            (gp.team = 'B' AND g.team_b_score > g.team_a_score)
        THEN 1 END) as wins,
        COUNT(CASE WHEN 
            (gp.team = 'A' AND g.team_a_score < g.team_b_score) OR
            (gp.team = 'B' AND g.team_b_score < g.team_a_score)
        THEN 1 END) as losses
    FROM game_players gp
    JOIN games g ON g.id = gp.game_id
    WHERE g.status = 'completed'
    GROUP BY gp.user_id
    ON CONFLICT (user_id) 
    DO UPDATE SET 
        games_played = EXCLUDED.games_played,
        wins = EXCLUDED.wins,
        losses = EXCLUDED.losses,
        last_updated = NOW();
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER game_completed_trigger
    AFTER INSERT OR UPDATE ON games
    FOR EACH ROW
    WHEN (NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION update_leaderboard();
```

**Game validation (player counts):**
```sql
CREATE OR REPLACE FUNCTION validate_game_players()
RETURNS TRIGGER AS $$
DECLARE
  player_count INTEGER;
  team_a_count INTEGER;
  team_b_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO player_count FROM game_players WHERE game_id = NEW.id;
  SELECT COUNT(*) INTO team_a_count FROM game_players WHERE game_id = NEW.id AND team = 'A';
  SELECT COUNT(*) INTO team_b_count FROM game_players WHERE game_id = NEW.id AND team = 'B';
  
  IF player_count NOT IN (2, 4) THEN
    RAISE EXCEPTION 'Game must have 2 (singles) or 4 (doubles) players';
  END IF;
  
  IF player_count = 2 AND (team_a_count != 1 OR team_b_count != 1) THEN
    RAISE EXCEPTION 'Singles requires 1 player per team';
  END IF;
  
  IF player_count = 4 AND (team_a_count != 2 OR team_b_count != 2) THEN
    RAISE EXCEPTION 'Doubles requires 2 players per team';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER validate_game_before_complete
  BEFORE UPDATE ON games
  FOR EACH ROW
  WHEN (NEW.status = 'completed')
  EXECUTE FUNCTION validate_game_players();
```

### 5.4 Dexie.js (Client-Side IndexedDB)

```typescript
// lib/db.ts
import Dexie, { Table } from 'dexie';

export interface LocalGame {
  id: string;
  sessionId: string;
  locationName: string;
  playedAt: Date;
  myScore: number;
  opponentScore: number;
  isWinner: boolean;
  partnerName: string | null;
  opponentNames: string;
  team: 'A' | 'B';
}

export interface LocalLeaderboardEntry {
  userId: string;
  displayName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  lastUpdated: Date;
}

export interface LocalSession {
  id: string;
  locationName: string;
  startTime: Date;
  endTime?: Date;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  lastUpdated: Date;
}

export class BadmintonDatabase extends Dexie {
  games!: Table<LocalGame>;
  leaderboard!: Table<LocalLeaderboardEntry>;
  sessions!: Table<LocalSession>;

  constructor() {
    super('BadmintonDB');
    this.version(1).stores({
      games: 'id, sessionId, playedAt, isWinner, partnerName',
      leaderboard: 'userId, displayName, winRate',
      sessions: 'id, locationName, startTime, status',
    });
  }
}

export const db = new BadmintonDatabase();
```

---

## 6. Security Architecture

### 6.1 Threat Model

| Threat | Likelihood | Impact | Mitigation |
|---|---|---|---|
| RLS misconfiguration | High | Critical (full data exposure) | Test every policy with curl before launch |
| Service role key in client | Medium | Critical (god mode) | Never embed; use Edge Functions for admin ops |
| Dependency vulnerability | Medium | Medium | OSV Scanner + Dependabot |
| Brute force login | Low | Medium | Supabase IP rate limiting + client cooldown UX |
| Reverse engineering / rooted device | Low | Medium | Acceptable risk for non-financial app |
| XSS | Very Low | Low | Flutter/React Native immune; PWA renders text, not HTML from DB |

### 6.2 API Key Isolation

- **Anon key:** Embedded in client. Public by design. Respects RLS.
- **Service role key:** Lives only in Supabase Edge Functions or Dashboard. Never in Git history, never in client bundle.

Verify with:
```bash
grep -r "service_role" .
# Should return nothing
```

### 6.3 Input Validation Layers

1. **Client-side:** UX validation (score ranges, required fields)
2. **Database constraints:** `CHECK` constraints on scores, player counts, status enums
3. **Edge Functions:** Rate limiting (max 10 game creations per admin per hour)

### 6.4 Auth Configuration

- Require email verification (Supabase Dashboard → Auth → Email)
- Enforce minimum password length (8+ characters)
- OAuth providers: Google (primary), Apple (required if offering Apple login)
- JWT expiry: 1 hour (default). Refresh token: 1 week.
- Store refresh token in browser secure context (handled by `gotrue-js`)

### 6.5 Audit & Monitoring

- `audit_log` table tracks admin changes via trigger
- `security_events` table for failed login spikes, role changes
- Weekly manual review query:
```sql
SELECT event_type, COUNT(*), array_agg(DISTINCT ip_address)
FROM security_events
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY event_type;
```

---

## 7. Implementation Phases

### Phase 0: Foundation (Week 1)

**Goal:** Deployed PWA with auth and empty database.

| Day | Task | Deliverable |
|---|---|---|
| 1 | Initialize Next.js project, install Serwist, Supabase, Dexie, shadcn/ui | Local dev server running |
| 2 | Configure PWA manifest and service worker | `manifest.ts`, `sw.ts`, `next.config.js` |
| 3 | Set up Supabase project, run schema SQL | Database with tables and RLS |
| 4 | Configure Google OAuth in Supabase Auth settings | Working OAuth flow |
| 5 | Build login screen, handle auth state | `/login` route, session persistence |
| 6 | Deploy to Vercel, test install on iOS and Android | Live URL, QR code generated |
| 7 | Client demo: install via QR, confirm "app feel" | Client sign-off on PWA approach |

**Exit Criteria:** Client can install the app to their home screen and log in.

### Phase 1: MVP Core (Weeks 2-4)

**Goal:** Session creation, game entry, simple leaderboard, offline reads.

**Features:**
- Admin: Create session (location, time, cost)
- Admin: Mark session active/completed/cancelled
- Admin: Create game within session, assign players to Team A/B, enter scores
- All users: View session list (upcoming + past)
- All users: View personal game history (offline cached)
- All users: View leaderboard (win rate, games played)
- Auto-calculation: Trigger updates leaderboard on game completion

**Technical Tasks:**
- Implement `sync.ts` service (fetch from Supabase → write to Dexie)
- Implement Dexie live queries for reactive UI
- Build game entry form with player selection (searchable list from `profiles`)
- Build leaderboard screen (sortable by win rate, games played)
- Add pull-to-refresh pattern
- Add "Last synced: X minutes ago" indicator

**Database Work:**
- Verify trigger works end-to-end
- Seed test data (5 sessions, 20 games)
- Test RLS policies with anon key via curl

**Exit Criteria:** Client can run a full session, enter 5 games, and see the leaderboard update.

### Phase 2: Enhanced Stats (Weeks 5-7)

**Goal:** Partner-aware stats and head-to-head records.

**Features:**
- "My Best Partner" screen (win rate per partner)
- Head-to-head record (Alice vs Bob across all games regardless of partners)
- Session detail: list all games with player arrangements

**Technical Tasks:**
- Add `partnerships` table (denormalized cache)
- Add trigger to update partnerships on game completion
- Add `head_to_head` table (pre-computed)
- Update sync service to pull partnership data
- Update Dexie schema (v2 migration) for partner stats

**Schema Addition:**
```sql
CREATE TABLE partnerships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_1_id UUID REFERENCES profiles(id),
    player_2_id UUID REFERENCES profiles(id),
    games_played INTEGER DEFAULT 0,
    wins INTEGER DEFAULT 0,
    losses INTEGER DEFAULT 0,
    UNIQUE(player_1_id, player_2_id)
);

CREATE TABLE head_to_head (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_a_id UUID REFERENCES profiles(id),
    player_b_id UUID REFERENCES profiles(id),
    games_faced INTEGER DEFAULT 0,
    player_a_wins INTEGER DEFAULT 0,
    player_b_wins INTEGER DEFAULT 0,
    UNIQUE(player_a_id, player_b_id)
);
```

**Exit Criteria:** Users can answer "Who is my best partner?" and "How do I do against Bob?"

### Phase 3: Ratings (Weeks 8-10)

**Goal:** Basic ELO rating system for doubles with rotating partners.

**Technical Tasks:**
- Add `current_elo` to `leaderboard` table
- Implement basic ELO algorithm in Supabase Edge Function
- Update trigger to call Edge Function on game completion
- Add "Trending" leaderboard (ELO gained this month)
- Add ELO history chart

**ELO Simplification:**
- Track partnership ELO (Alice+Bob as a team unit)
- Derive individual ELO as weighted average of partnership ratings
- K-factor: 32

**Exit Criteria:** Leaderboard can be sorted by ELO rating.

### Phase 4: Monetization Prep (Weeks 11-14)

**Goal:** Package for resale if demand exists.

**Features:**
- Add `org_id` to all tables (hardcoded UUID for now)
- Extract admin features into role-gated UI
- Build simple "Club Setup" flow (create org, invite players)
- Stripe integration for club subscriptions (web-based billing, not in-app)
- Terms of Service / Privacy Policy

**Technical Tasks:**
- Refactor RLS policies to include `org_id` checks
- Add `memberships` table for future multi-tenancy
- Set up Stripe Checkout sessions
- Add basic analytics (Plausible or privacy-friendly alternative)

**Exit Criteria:** Second club can be onboarded manually by you.

### Phase 5: Native Escape Hatch (Future)

**Trigger:** Client or market demands App Store presence.

**Path:** Wrap Next.js app in Capacitor.
- `npm install @capacitor/core @capacitor/cli`
- `npx cap add ios && npx cap add android`
- Reuse 100% of existing code
- Add native push notifications via Capacitor plugins
- Pay App Store fees from revenue

---

## 8. Sync & Offline Strategy

### 8.1 MVP: Offline Reads Only

```typescript
// lib/sync.ts
import { createClient } from '@supabase/supabase-js';
import { db } from './db';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function syncPersonalData(userId: string) {
  const lastSync = localStorage.getItem('lastSync') || '1970-01-01';
  
  const { data: gamePlayers, error } = await supabase
    .from('game_players')
    .select(`team, games(id, session_id, team_a_score, team_b_score, created_at, sessions(location_name), game_players(user_id, team, profiles(display_name)))`)
    .eq('user_id', userId)
    .gt('games.created_at', lastSync);

  if (error || !gamePlayers) return;

  const gamesToStore = gamePlayers.map((row: any) => {
    const game = row.games;
    const myTeam = row.team;
    const isTeamA = myTeam === 'A';
    const players = game.game_players || [];
    let partnerName: string | null = null;
    const opponents: string[] = [];
    
    for (const p of players) {
      if (p.user_id === userId) continue;
      const name = p.profiles?.display_name || 'Unknown';
      if (p.team === myTeam) partnerName = name;
      else opponents.push(name);
    }

    return {
      id: game.id,
      sessionId: game.session_id,
      locationName: game.sessions?.location_name || 'Unknown',
      playedAt: new Date(game.created_at),
      myScore: isTeamA ? game.team_a_score : game.team_b_score,
      opponentScore: isTeamA ? game.team_b_score : game.team_a_score,
      isWinner: isTeamA ? game.team_a_score > game.team_b_score : game.team_b_score > game.team_a_score,
      partnerName,
      opponentNames: opponents.join(', '),
      team: myTeam,
    };
  });

  await db.games.bulkPut(gamesToStore);
  
  const { data: lbRows } = await supabase
    .from('leaderboard')
    .select('*, profiles(display_name)')
    .order('win_rate', { ascending: false });

  if (lbRows) {
    await db.leaderboard.bulkPut(lbRows.map((row: any) => ({
      userId: row.user_id,
      displayName: row.profiles?.display_name || 'Unknown',
      gamesPlayed: row.games_played,
      wins: row.wins,
      losses: row.losses,
      winRate: row.win_rate,
      lastUpdated: new Date(),
    })));
  }

  localStorage.setItem('lastSync', new Date().toISOString());
}

export async function getOfflineGames() {
  return await db.games.orderBy('playedAt').reverse().toArray();
}

export async function getOfflineLeaderboard() {
  return await db.leaderboard.orderBy('winRate').reverse().toArray();
}
```

### 8.2 v2: Offline Write Queue (Future)

When adding offline score entry:
- Add `pending_writes` table to Dexie
- Store write operations as JSON
- Sync queue processes on reconnection
- Conflict resolution: server wins, notify user of discrepancy

**Not built in MVP.** But Dexie schema is designed to accommodate this migration.

---

## 9. UI/UX Specification

### 9.1 Screens

| Screen | Role | Description |
|---|---|---|
| **Login** | All | Google/Apple OAuth, email fallback |
| **Dashboard** | All | Next session countdown, quick stats, action buttons |
| **Sessions** | All | List view: upcoming (top), past (bottom). Pull to refresh. |
| **Session Detail** | All | Games list, participants, location map link |
| **Create Session** | Admin | Form: location, court, time, cost |
| **Game Entry** | Admin | Player picker (Team A / Team B), score inputs, save |
| **Leaderboard** | All | Ranked list, filter by time period (all/month/week) |
| **My Stats** | All | Personal win rate, games played, best partner |
| **Profile** | All | Display name, avatar, logout |

### 9.2 Design Principles

- **Thumb-zone friendly:** Primary actions bottom 1/3 of screen
- **High contrast:** Badminton courts are bright; players may check phones in sunlight
- **Offline indicators:** Greyed-out sync icon + "Last updated X min ago"
- **Instant feedback:** Button press states, loading skeletons, optimistic UI on score save

---

## 10. Testing Strategy

### 10.1 RLS Policy Testing (Critical)

Before launch, test with raw HTTP:

```bash
# 1. Get anon token from browser DevTools → Application → Local Storage
ANON_TOKEN="eyJhbG..."

# 2. Try to read sessions (should succeed)
curl -X GET "https://your-project.supabase.co/rest/v1/sessions?select=*" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_TOKEN"

# 3. Try to delete a session (should fail with 403)
curl -X DELETE "https://your-project.supabase.co/rest/v1/sessions?id=eq.123" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_TOKEN"

# 4. Try to read auth.users (should fail)
curl -X GET "https://your-project.supabase.co/rest/v1/users?select=*" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_TOKEN"
```

### 10.2 Offline Testing

- Chrome DevTools → Network → Offline
- iOS: Airplane Mode
- Verify: cached data displays, sync indicator shows offline state

### 10.3 Device Testing Matrix

| Device | OS | Browser | Test Focus |
|---|---|---|---|
| iPhone 13+ | iOS 17+ | Safari | Install to home screen, full-screen, pull-to-refresh |
| Android Pixel 6+ | Android 14+ | Chrome | Install prompt, offline cache, performance |
| Budget Android | Android 12 | Chrome | IndexedDB limits, slow network |
| iPad | iPadOS | Safari | Responsive layout, split-screen |

---

## 11. Cost Projection

| Phase | Supabase | Vercel | Tools | Total |
|---|---|---|---|---|
| **MVP (0-3 months)** | Free tier | Free tier | $0 | **$0** |
| **Growth (3-6 months)** | Pro $25/mo | Pro $20/mo | $0 | **$45/mo** |
| **Scale (6-12 months)** | Pro $25/mo | Pro $20/mo | Sentry $26/mo | **$71/mo** |
| **Native wrap** | — | — | Apple $99/yr, Google $25 one-time | **$124 one-time** |

---

## 12. Risk Register

| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| Client rejects PWA install flow | Medium | Project pivot | Demo on day 1 before building features |
| iOS Safari IndexedDB eviction | Low | Data loss | Cache is small; warn user if sync is stale |
| Supabase free tier limits | Medium | Service interruption | Monitor dashboard; upgrade to Pro at $25 |
| Schema migration errors | Medium | Data corruption | Use Supabase CLI; test migrations on staging |
| Dependency supply chain attack | Low | Security breach | OSV Scanner; pin versions; minimal deps |
| Solo dev burnout | High | Project abandonment | Strict scope; ship MVP before adding ELO |

---

## 13. Success Metrics

| Metric | Target | Measurement |
|---|---|---|
| **Install rate** | 80% of group installs PWA | Client reports / analytics |
| **Session completion** | Admin can create + close session in <2 min | Observation |
| **Game entry time** | <30 seconds per game | Observation |
| **Leaderboard accuracy** | 100% match between DB and displayed | Automated test |
| **Offline uptime** | App loads history in <1s with no signal | Stopwatch test |
| **Client satisfaction** | "I would use this every week" | Direct feedback |

---

## 14. Immediate Next Steps (This Week)

1. [ ] Run initialization commands (Section 5)
2. [ ] Create Supabase project, paste schema SQL
3. [ ] Configure Google OAuth provider
4. [ ] Deploy empty PWA to Vercel
5. [ ] Generate QR code for client install test
6. [ ] Get client sign-off on PWA install flow
7. [ ] Build login screen + auth state

---

## 15. Escape Hatches & Future Options

| If This Happens | Then Do This |
|---|---|
| Client demands App Store | Capacitor wrap (Phase 5) |
| Supabase gets expensive | Self-host PostgreSQL on Railway ($5/mo) |
| Need true offline writes | Evaluate Electric SQL or PowerSync |
| Group grows to 200+ players | Upgrade to Supabase Pro, add Redis cache |
| Other clubs want to pay | Add `organizations` table, Stripe billing, SaaS dashboard |

---

**End of Roadmap**
```
