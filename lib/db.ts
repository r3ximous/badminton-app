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
