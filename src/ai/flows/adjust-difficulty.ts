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
  successRate: z
    .number()
    .describe(
      'The player success rate, must be a floating point number between 0 and 1 inclusive.'
    ),
  timeTaken: z
    .number()
    .describe('The time taken to complete the level in seconds.'),
});
export type AdjustDifficultyInput = z.infer<typeof AdjustDifficultyInputSchema>;

const AdjustDifficultyOutputSchema = z.object({
  snakeSpeed: z
    .number()
    .describe('The new speed of the snake, in pixels per second.'),
  pelletSpawnRate: z
    .number()
    .describe('The new rate at which pellets spawn, in pellets per second.'),
  obstacleDensity: z
    .number()
    .describe(
      'The density of obstacles on the board, as a percentage between 0 and 100.'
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
  prompt: `You are an expert game designer, skilled at creating engaging game experiences.

  Based on the player's performance, adjust the game's difficulty by suggesting new values for snakeSpeed, pelletSpawnRate, and obstacleDensity.

  The goal is to keep the game challenging and fun.  If the player is doing well (high success rate, low time taken), increase the difficulty.  If the player is struggling (low success rate, high time taken), decrease the difficulty.

  Success Rate: {{{successRate}}}
  Time Taken: {{{timeTaken}}}

  Consider these factors when deciding on the difficulty adjustment:
  - snakeSpeed: Higher values make the game faster and more difficult.
  - pelletSpawnRate: Higher values make more food available, potentially making the game easier.
  - obstacleDensity: Higher values increase the number of obstacles, making the game more difficult.

  Respond with new game parameters.  Do not use values that would make the game unplayable, for example by setting obstacleDensity so high that the player can not move.
  The values should be reasonable and result in a playable game.
  Do not include any conversational text or explanation, only the new parameters.
  Do not change values if the success rate is about 0.5.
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
