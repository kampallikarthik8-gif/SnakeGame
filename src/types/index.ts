export type Coordinates = {
  x: number;
  y: number;
};

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface GameSettings {
  initialSnakeSpeed: number; // ms per tick delay, lower is faster
  speedIncrement: number; // ms to decrease delay each level
  obstacleDensity: number; // initial percentage
}
