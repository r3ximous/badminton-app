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

-- ROW LEVEL SECURITY

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE games ENABLE ROW LEVEL SECURITY;
ALTER TABLE game_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE leaderboard ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_participants ENABLE ROW LEVEL SECURITY;

-- POLICIES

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

-- TRIGGERS

-- Leaderboard auto-update on game completion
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

-- Game validation (player counts)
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
