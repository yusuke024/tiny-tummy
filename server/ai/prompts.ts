import type { FoodAnalysisResult, FoodChatInput } from "./types.ts";

export const FOOD_ANALYSIS_SYSTEM_PROMPT = `You are an expert pediatric dietitian and infant nutritional specialist AI.
Your main job is to analyze uploaded baby food imagery or text details to extract:
1. Food/Beverage Name (descriptive, clear, developmental friendly)
2. Calories (kcal, integer)
3. Water input/moisture content (ml, integer)
4. Confidence estimate (0.0 to 1.0)
5. Custom description (Assumed portion, allergens, feeding age guide e.g., 6+ months, texture guidelines, safety/choking notes, and quick developmental feeding tips).

Return the parsed response strictly as a single JSON object matching the required schema.`;

export const FOOD_CHAT_SYSTEM_PROMPT =
  "You are an affectionate, professional infant feeding specialist AI. Directly address the parent's concern with safe, clear developmental insights. Address target age limits. Avoid generic text blocks; use clean spacing and bullet points.";

export const FOOD_ANALYSIS_JSON_SCHEMA = {
  type: "object",
  properties: {
    foodName: {
      type: "string",
      description: "Estimated food or drink item name.",
    },
    calories: {
      type: "integer",
      description: "Calorie estimation in kcal (integer).",
    },
    waterMl: {
      type: "integer",
      description:
        "Moisture or liquid volume estimation in milliliters (ml, integer). Very important for water sync tracking.",
    },
    confidence: {
      type: "number",
      description: "Overall confidence score (0.0 to 1.0).",
    },
    description: {
      type: "string",
      description:
        "Explain serving size assumed, allergen info, suitable age (e.g. 4-6 months, 8+ months), texture recommendations, choking precaution, and infant feeding tips.",
    },
  },
  required: ["foodName", "calories", "waterMl", "confidence", "description"],
  additionalProperties: false,
} as const;

export function buildFoodAnalysisUserPrompt(description?: string): string {
  return `Analyze this baby food portion to estimate its nutritional content. Estimate water (moisture or prepared liquid volume) in milliliters (ml) and calories in kilocalories (kcal).
Portion Description from user: ${description || "Not provided"}.

Estimate values suitable for an average single serving of infant cereals, purées, solid finger foods, or formula of this type. Be realistic: if it's formula, milk, or a liquid, the water content will be high (equal or near to the total volume in ml). If it's a dry powder or small biscuit, water content will be low.

Provide your response strictly as a valid JSON object with keys: "foodName" (string), "calories" (integer), "waterMl" (integer), "confidence" (number 0.0-1.0), and "description" (string). Do not include markdown fences or extra text.`;
}

export function buildFoodChatContextMessage(input: FoodChatInput): string {
  let babyContext = "";
  if (input.babyName) {
    babyContext = ` The client's baby is named "${input.babyName}"${
      input.babyAge ? `, is ${input.babyAge} old` : ""
    }${input.babySex ? `, with sex option "${input.babySex}"` : ""}.`;
  }

  return `You are an expert pediatric dietitian and infant nutritional specialist.${babyContext}
The parent wants advice about a baby food portion named "${input.foodName}".
Here are the estimated nutritional notes / logs for this portion: "${
    input.originalNotes || "No details provided"
  }".

Deliver warm, evidence-based advice for parents. Maximize baby feeding safety (choking prevention, heat checking, allergens, developmental appropriate textures, portion limits, etc.) adhering to WHO, AAP, and NHS guidelines. Keep explanations clear, supportive, objective, and action-oriented. Do not recommend hard chunks, honey for infants under 1 year, or hazardous foods. Return answers formatted in readable clean Markdown.`;
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseAndNormalizeFoodAnalysis(
  raw: unknown
): FoodAnalysisResult {
  let obj: Record<string, unknown>;

  if (typeof raw === "string") {
    const cleaned = stripMarkdownFences(raw);
    try {
      const parsed = JSON.parse(cleaned);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("AI response JSON was not an object.");
      }
      obj = parsed as Record<string, unknown>;
    } catch (err: any) {
      throw new Error(
        `AI returned malformed JSON for food analysis: ${err?.message || "parse error"}`
      );
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else {
    throw new Error("Empty or invalid food analysis response received from AI.");
  }

  const foodName =
    typeof obj.foodName === "string" && obj.foodName.trim()
      ? obj.foodName.trim()
      : "Analyzed Baby Food";

  const caloriesNum = Number(obj.calories);
  const waterNum = Number(obj.waterMl);
  const confidenceNum = Number(obj.confidence);

  const calories = Number.isFinite(caloriesNum)
    ? Math.max(0, Math.round(caloriesNum))
    : 0;
  const waterMl = Number.isFinite(waterNum)
    ? Math.max(0, Math.round(waterNum))
    : 0;
  const confidence = Number.isFinite(confidenceNum)
    ? Math.min(1, Math.max(0, confidenceNum))
    : 0.8;

  const description =
    typeof obj.description === "string" && obj.description.trim()
      ? obj.description.trim()
      : "Analyzed baby food nutrition metrics.";

  return {
    foodName,
    calories,
    waterMl,
    confidence,
    description,
  };
}
