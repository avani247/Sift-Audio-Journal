export enum Mood {
  Happy = 'Happy',
  Sad = 'Sad',
  Angry = 'Angry',
  Neutral = 'Neutral'
}

export interface JournalEntry {
  id: string; // YYYY-MM-DD
  text: string;
  mood: Mood;
  dayScore: number;
  summary: string;
  wins: string[];
  blockers: string[];
  keywordsFound: boolean;
  createdAt: number; // Timestamp
}

export interface Goal {
  id: string;
  title: string;
  keywords: string[]; // Array of strings
  createdAt: number;
}

export interface GeminiAnalysisResult {
  summary: string;
  wins: string[];
  blockers: string[];
  mood: Mood;
}

export type Tab = 'HOME' | 'LOG' | 'GOALS';