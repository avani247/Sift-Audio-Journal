import { GoogleGenAI, Type } from "@google/genai";
import { GEMINI_API_KEY, GENAI_MODEL } from "../constants";
import { GeminiAnalysisResult, Mood } from "../types";

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

export const analyzeJournalEntry = async (text: string): Promise<GeminiAnalysisResult> => {
  try {
    const response = await ai.models.generateContent({
      model: GENAI_MODEL,
      contents: text,
      config: {
        systemInstruction: `
          You are an intelligent audio journal assistant. 
          Analyze the user's transcript. 
          Address the user as 'You'.
          Determine the primary mood from these options: Happy, Sad, Angry, Neutral.
          Identify specific 'wins' (positive outcomes/progress) and 'blockers' (obstacles/negative feelings).
          Write a short, punchy summary (max 2 sentences).
        `,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            wins: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            },
            blockers: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING } 
            },
            mood: { 
              type: Type.STRING, 
              enum: [Mood.Happy, Mood.Sad, Mood.Angry, Mood.Neutral] 
            }
          },
          required: ["summary", "wins", "blockers", "mood"]
        }
      }
    });

    if (response.text) {
      const data = JSON.parse(response.text) as GeminiAnalysisResult;
      return data;
    } else {
        throw new Error("No text response from Gemini");
    }
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    // Fallback just in case
    return {
      summary: "Analysis failed due to connection error.",
      wins: [],
      blockers: [],
      mood: Mood.Neutral
    };
  }
};