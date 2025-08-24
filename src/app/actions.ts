'use server';

import { adjustDifficulty, AdjustDifficultyInput, AdjustDifficultyOutput } from "@/ai/flows/adjust-difficulty";

export async function getAdjustedDifficulty(input: AdjustDifficultyInput): Promise<{ success: true; data: AdjustDifficultyOutput } | { success: false; error: string }> {
  try {
    const output = await adjustDifficulty(input);
    return { success: true, data: output };
  } catch (error) {
    console.error("Error adjusting difficulty:", error);
    let errorMessage = "Failed to adjust difficulty.";
    if (error instanceof Error) {
        errorMessage = error.message;
    }
    return { success: false, error: errorMessage };
  }
}
