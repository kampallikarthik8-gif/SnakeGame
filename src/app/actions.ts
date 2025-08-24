'use server';

import { adjustDifficulty, AdjustDifficultyInput } from "@/ai/flows/adjust-difficulty";

export async function getAdjustedDifficulty(input: AdjustDifficultyInput) {
  try {
    const output = await adjustDifficulty(input);
    return { success: true, data: output };
  } catch (error) {
    console.error("Error adjusting difficulty:", error);
    return { success: false, error: "Failed to adjust difficulty." };
  }
}
