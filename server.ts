import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up larger limits for base64 multi-part image uploads
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is not defined. Please add it under Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Resilient wrapper for generateContent with automatic retry on transient errors and model fallback
async function generateContentWithFallback(
  client: GoogleGenAI,
  parts: any[],
  config: any
) {
  // Ordered list of models: Primary is gemini-4-hydrogen, followed by gemini-3.8-flash and gemini-3.1-flash-lite as fallbacks
  const modelsToTry = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.1-flash-lite"];
  let lastError: any = null;

  for (const modelName of modelsToTry) {
    // Try up to 2 attempts per model before quickly falling back to avoid long timeouts
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`Running analysis using model ${modelName} (attempt ${attempt}/2)...`);
        const response = await client.models.generateContent({
          model: modelName,
          contents: { parts },
          config,
        });
        if (response) {
          return response;
        }
      } catch (err: any) {
        lastError = err;
        const errStr = typeof err === "string" ? err : JSON.stringify(err.message || err);
        console.warn(`[Gemini Error] Model ${modelName} attempt ${attempt}/2 encountered error:`, errStr);

        // Classify transient errors: 503 UNAVAILABLE, 429 RESOURCE_EXHAUSTED, 500, network glitches
        const isTransient =
          errStr.includes("503") ||
          errStr.includes("UNAVAILABLE") ||
          errStr.includes("temporary") ||
          errStr.includes("429") ||
          errStr.includes("RESOURCE_EXHAUSTED") ||
          errStr.includes("high demand") ||
          errStr.includes("overloaded") ||
          errStr.includes("500") ||
          errStr.includes("INTERNAL") ||
          err.status === 503 ||
          err.status === 429 ||
          err.code === 503 ||
          err.code === 429;

        if (!isTransient) {
          // If it's a permanent / schema / invalid request error on this model, move to next model
          break;
        }

        if (attempt < 2) {
          const delay = 800 + Math.random() * 400;
          console.log(`Transient Gemini failure detected. Waiting ${Math.round(delay)}ms before retry...`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
    console.warn(`Model ${modelName} unavailable or failed. Switching to fallback model in pipeline...`);
  }

  throw lastError || new Error("The AI service is currently busy due to high demand. Please try again in a few moments.");
}

// Simple endpoint to verify passcode to protect against random users
app.post("/api/verify-passcode", (req, res) => {
  try {
    const { passcode } = req.body;
    const correctPasscode = (process.env.APP_PASSCODE || "leo2026").trim();

    if (!passcode) {
      return res.status(400).json({ success: false, error: "Passcode is required." });
    }

    if (passcode.trim() === correctPasscode) {
      return res.json({ success: true });
    } else {
      return res.status(401).json({ success: false, error: "Incorrect passcode. Please try again." });
    }
  } catch (error: any) {
    console.error("Passcode verification error:", error);
    res.status(500).json({ success: false, error: "Server authentication error." });
  }
});

// API endpoint for analyzing baby food photos or descriptions
app.post("/api/analyze-food", async (req, res) => {
  try {
    const { image, mimeType, description } = req.body;

    if (!image && !description) {
      return res.status(400).json({
        error: "Pleaser provide either an image or a text description of the baby food.",
      });
    }

    const client = getGeminiClient();
    const parts: any[] = [];

    // Check if an image is provided in base64 format
    if (image && mimeType) {
      parts.push({
        inlineData: {
          data: image,
          mimeType: mimeType,
        },
      });
    }

    const textPrompt = `Analyze this baby food portion to estimate its nutritional content. Estimate water (moisture or prepared liquid volume) in milliliters (ml) and calories in kilocalories (kcal).
Portion Description from user: ${description || "Not provided"}.

Estimate values suitable for an average single serving of infant cereals, purées, solid finger foods, or formula of this type. Be realistic: if it's formula, milk, or a liquid, the water content will be high (equal or near to the total volume in ml). If it's a dry powder or small biscuit, water content will be low.

Provide your response strictly in JSON format matching the schema rules requested.`;

    parts.push({ text: textPrompt });

    const response = await generateContentWithFallback(client, parts, {
        systemInstruction: `You are an expert pediatric dietitian and infant nutritional specialist AI.
Your main job is to analyze uploaded baby food imagery or text details to extract:
1. Food/Beverage Name (descriptive, clear, developmental friendly)
2. Calories (kcal, integer)
3. Water input/moisture content (ml, integer)
4. Confidence estimate (0.0 to 1.0)
5. Custom description (Assumed portion, allergens, feeding age guide e.g., 6+ months, texture guidelines, safety/choking notes, and quick developmental feeding tips).

Return the parsed response in JSON to ensure seamless formatting in our baby tracker app.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            foodName: {
              type: Type.STRING,
              description: "Estimated food or drink item name.",
            },
            calories: {
              type: Type.INTEGER,
              description: "Calorie estimation in kcal (integer).",
            },
            waterMl: {
              type: Type.INTEGER,
              description: "Moisture or liquid volume estimation in milliliters (ml, integer). Very important for water sync tracking.",
            },
            confidence: {
              type: Type.NUMBER,
              description: "Overall confidence score (0.0 to 1.0).",
            },
            description: {
              type: Type.STRING,
              description: "Explain serving size assumed, allergen info, suitable age (e.g. 4-6 months, 8+ months), texture recommendations, choking precaution, and infant feeding tips.",
            },
          },
          required: [
            "foodName",
            "calories",
            "waterMl",
            "confidence",
            "description",
          ],
        },
      });

    if (!response.text) {
      return res.status(500).json({ error: "Empty analysis response received from Gemini." });
    }

    const data = JSON.parse(response.text.trim());
    res.json(data);
  } catch (error: any) {
    console.error("Failed to analyze baby food:", error);
    let errorMessage = "An error occurred while analyzing the baby food.";
    try {
      if (typeof error?.message === "string") {
        if (error.message.startsWith("{") && error.message.includes("message")) {
          const parsed = JSON.parse(error.message);
          errorMessage = parsed.error?.message || parsed.message || error.message;
        } else {
          errorMessage = error.message;
        }
      }
    } catch {
      errorMessage = String(error?.message || error);
    }

    if (errorMessage.includes("503") || errorMessage.includes("high demand") || errorMessage.includes("UNAVAILABLE")) {
      errorMessage = "The AI service is experiencing high demand right now. Please try again in a few moments.";
    }

    res.status(500).json({
      error: errorMessage,
    });
  }
});

// API endpoint for follow-up conversational questions about a recorded baby food entry
app.post("/api/gemini/food-chat", async (req, res) => {
  try {
    const { foodName, originalNotes, question, history, babyName, babyAge, babySex } = req.body;

    if (!foodName) {
      return res.status(400).json({ error: "Missing food item name." });
    }
    if (!question) {
      return res.status(400).json({ error: "Missing question to AI." });
    }

    const client = getGeminiClient();

    // Construct structured history for the conversation to provide robust context
    const chatParts: any[] = [];
    
    let babyContext = "";
    if (babyName) {
      babyContext = ` The client's baby is named "${babyName}"${babyAge ? `, is ${babyAge} old` : ""}${babySex ? `, with sex option "${babySex}"` : ""}.`;
    }

    // Seed system background context
    chatParts.push({
      text: `You are an expert pediatric dietitian and infant nutritional specialist.${babyContext}
The parent wants advice about a baby food portion named "${foodName}".
Here are the estimated nutritional notes / logs for this portion: "${originalNotes || "No details provided"}".

Deliver warm, evidence-based advice for parents. Maximize baby feeding safety (choking prevention, heat checking, allergens, developmental appropriate textures, portion limits, etc.) adhering to WHO, AAP, and NHS guidelines. Keep explanations clear, supportive, objective, and action-oriented. Do not recommend hard chunks, honey for infants under 1 year, or hazardous foods. Return answers formatted in readable clean Markdown.`
    });

    // Feed conversational history if any exists
    if (Array.isArray(history) && history.length > 0) {
      for (const msg of history) {
        chatParts.push({
          text: `${msg.role === "user" ? "Parent" : "Specialist AI"}: ${msg.content}`
        });
      }
    }

    // Add current follow-up user query
    chatParts.push({
      text: `Parent: ${question}`
    });

    const response = await generateContentWithFallback(client, chatParts, {
      systemInstruction: "You are an affectionate, professional infant feeding specialist AI. Directly address the parent's concern with safe, clear developmental insights. Address target age limits. Avoid generic text blocks; use clean spacing and bullet points.",
    });

    if (!response.text) {
      return res.status(500).json({ error: "Empty advice response received." });
    }

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Failed to fetch food advice from Gemini:", error);
    let errorMessage = "Error processing conversational advice response.";
    try {
      if (typeof error?.message === "string") {
        if (error.message.startsWith("{") && error.message.includes("message")) {
          const parsed = JSON.parse(error.message);
          errorMessage = parsed.error?.message || parsed.message || error.message;
        } else {
          errorMessage = error.message;
        }
      }
    } catch {
      errorMessage = String(error?.message || error);
    }

    if (errorMessage.includes("503") || errorMessage.includes("high demand") || errorMessage.includes("UNAVAILABLE")) {
      errorMessage = "The AI service is experiencing high demand right now. Please try asking your question again in a moment.";
    }

    res.status(500).json({
      error: errorMessage,
    });
  }
});

// Serve frontend assets
async function routeFrontend() {
  if (process.env.NODE_ENV === "production") {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    // Development Mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Baby Nutrition server running on port ${PORT}`);
  });
}

routeFrontend();
