export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type Platform = 'LeetCode' | 'GeeksforGeeks';

export type Collection = 'NeetCode 150' | 'Additional 150 — TUF/GFG/LeetCode';

export interface Question {
  id: number;
  topic: string;
  difficulty: Difficulty;
  collection: Collection;
  title: string;
  platform: Platform;
  problemId: string;
  url: string;
}

export interface StoredActivity {
  version: 1;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  retentionDays: 365;
  doneIds: Record<number, number>;
  savedIds: Record<number, number>;
  dailyLog: Record<string, number>;
}
