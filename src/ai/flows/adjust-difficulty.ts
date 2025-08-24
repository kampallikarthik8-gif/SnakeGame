'use server';
/**
 * @fileOverview Adjusts game difficulty based on player performance.
 *
 * - adjustDifficulty - A function that adjusts the game's difficulty settings.
 * - AdjustDifficultyInput - The input type for the adjustDifficulty function.
 * - AdjustDifficultyOutput - The return type for the adjustDifficulty function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AdjustDifficultyInputSchema = z.object({
  score: z.number().describe('The final score achieved by the player.'),
  level: z.number().describe('The level the player reached.'),
  timePlayed: z
    .number()
    .describe('The total time the player was in the game, in seconds.'),
});
export type AdjustDifficultyInput = z.infer<typeof AdjustDifficultyInputSchema>;

const AdjustDifficultyOutputSchema = z.object({
  snakeSpeed: z
    .number()
    .describe(
      'The new initial speed of the snake, in a range from 50 (very fast) to 250 (very slow).'
    ),
  obstacleDensity: z
    .number()
    .describe(
      'The new density of obstacles on the board, as a percentage between 0 and 25.'
    ),
  reasoning: z
    .string()
    .describe(
      'A short, encouraging sentence explaining the change in difficulty for the player.'
    ),
});
export type AdjustDifficultyOutput = z.infer<typeof AdjustDifficultyOutputSchema>;

export async function adjustDifficulty(input: AdjustDifficultyInput): Promise<AdjustDifficultyOutput> {
  return adjustDifficultyFlow(input);
}

const adjustDifficultyPrompt = ai.definePrompt({
  name: 'adjustDifficultyPrompt',
  input: {schema: AdjustDifficultyInputSchema},
  output: {schema: AdjustDifficultyOutputSchema},
  prompt: `You are an expert game designer, skilled at creating engaging and balanced game experiences for a classic snake game.

  Based on the player's performance from their last game, adjust the game's difficulty for their next session. Your goal is to keep the game challenging but fair, encouraging the player to try again.

  Player's Last Game Performance:
  - Final Score: {{{score}}}
  - Level Reached: {{{level}}}
  - Time Played: {{{timePlayed}}} seconds

  Your Task:
  Provide new settings for the initial 'snakeSpeed' and 'obstacleDensity'.
  - \`snakeSpeed\`: A value between 50 (very fast) and 250 (very slow). A lower number means a faster snake and a harder game.
  - \`obstacleDensity\`: A percentage between 0 (no obstacles) and 25 (many obstacles). A higher number means a harder game.

  - If the player did poorly (e.g., low score, low level, short playtime), make the game slightly easier by increasing snakeSpeed (slowing it down) and/or decreasing obstacleDensity.
  - If the player did very well (e.g., high score, high level), make the game slightly harder by decreasing snakeSpeed (speeding it up) and/or increasing obstacleDensity.
  - If the performance was average, make only minor adjustments to keep the experience fresh.

  Finally, provide a brief, one-sentence 'reasoning' to show the player. This should be encouraging and explain the change in a fun way. For example: "You're a natural! Let's ramp up the challenge a bit." or "That was a tough one. Let's try a slightly slower speed."

  Respond with the new parameters and the reasoning. Do not include any other conversational text.
`,
});

const adjustDifficultyFlow = ai.defineFlow(
  {
    name: 'adjustDifficultyFlow',
    inputSchema: AdjustDifficultyInputSchema,
    outputSchema: AdjustDifficultyOutputSchema,
  },
  async input => {
    const {output} = await adjustDifficultyPrompt(input);
    return output!;
  }
);
