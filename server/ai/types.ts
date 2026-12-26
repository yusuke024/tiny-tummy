export type AIProviderName =
  | "gemini"
  | "openai"
  | "anthropic"
  | "openai-compatible";

export type AIThinkingLevel = "minimal" | "low" | "medium" | "high" | "xhigh";

export interface FoodAnalysisInput {
  imageBase64?: string;
  mimeType?: string;
  description?: string;
}

export interface FoodAnalysisResult {
  foodName: string;
  calories: number;
  waterMl: number;
  confidence: number;
  description: string;
}

export interface FoodChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface FoodChatInput {
  foodName: string;
  originalNotes?: string;
  question: string;
  history?: FoodChatMessage[];
  babyName?: string;
  babyAge?: string;
  babySex?: string;
}

export interface AIProvider {
  readonly name: AIProviderName;
  readonly models: string[];
  analyzeFood(input: FoodAnalysisInput): Promise<FoodAnalysisResult>;
  foodChat(input: FoodChatInput): Promise<string>;
}
