export type Coordinates = {
  x: number;
  y: number;
};

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface GameSettings {
  snakeSpeed: number; // ms per tick
  pelletSpawnRate: number; // Not directly used, AI influences speed
  obstacleDensity: number; // percentage
  boardSize: number;
}
