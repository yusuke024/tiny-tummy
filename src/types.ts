export interface NutritionalGoal {
  calories: number; // kcal
  waterMl: number;  // ml
}

export interface IngredientItem {
  name: string;
  amount: string; // e.g., "50g", "1", "half", "100ml"
}

export type EntrySource = "capture" | "manual";

export interface LogEntry {
  id: string;
  timestamp: string; // ISO String
  foodName: string;
  calories: number;
  waterMl: number;
  confidence?: number; // 0 to 1 for AI-analyzed images
  source: EntrySource;
  notes?: string;
  imageUrl?: string; // Storable base64 preview of uploaded image
  supplementalDescription?: string; // Original portions description provided for AI analysis
  ingredients?: IngredientItem[]; // List of structured ingredients added
}

export interface DayProgress {
  dateString: string; // YYYY-MM-DD
  calories: number;
  waterMl: number;
}

export interface SpeedLogItem {
  id: string;
  name: string;
  calories: number;
  waterMl: number;
  notes?: string;
  icon: "droplet" | "plus" | "bottle" | "sparkles";
}

