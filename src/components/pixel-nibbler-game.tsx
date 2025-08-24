
"use client";

import { useState, useEffect, useCallback, useMemo, useReducer } from 'react';
import type { Coordinates, Direction, GameSettings } from '@/types';
import { useInterval } from '@/hooks/use-interval';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { getAdjustedDifficulty } from '@/app/actions';
import { Cog, Loader2, Trophy, Skull } from 'lucide-react';
import { useToast } from "@/hooks/use-toast"
import { cn } from '@/lib/utils';


const BOARD_SIZE = 20;
const LEVEL_SCORE_TARGET = 5;

const INITIAL_SETTINGS: GameSettings = {
  initialSnakeSpeed: 150, // ms per tick, delay. Lower is faster.
  speedIncrement: 10, // ms to decrease speed by each level
  obstacleDensity: 5, // percentage
};

// --- Helper Functions ---

const generatePellet = (boardSize: number, snake: Coordinates[], obstacles: Coordinates[]): Coordinates => {
  let pelletPosition: Coordinates;
  const occupied = new Set(
    [...snake, ...obstacles].map(p => `${p.x},${p.y}`)
  );
  do {
    pelletPosition = {
      x: Math.floor(Math.random() * boardSize),
      y: Math.floor(Math.random() * boardSize),
    };
  } while (occupied.has(`${pelletPosition.x},${pelletPosition.y}`));
  return pelletPosition;
};

const generateObstacles = (boardSize: number, snake: Coordinates[], density: number): Coordinates[] => {
    const obstacles: Coordinates[] = [];
    if (density === 0) return obstacles;
    
    const totalCells = boardSize * boardSize;
    const numObstacles = Math.floor((totalCells * density) / 100);
    const occupied = new Set(snake.map(p => `${p.x},${p.y}`));

    for (let i = 0; i < numObstacles; i++) {
        let obstaclePosition: Coordinates;
        do {
            obstaclePosition = {
                x: Math.floor(Math.random() * boardSize),
                y: Math.floor(Math.random() * boardSize),
            };
        } while (occupied.has(`${obstaclePosition.x},${obstaclePosition.y}`));
        
        obstacles.push(obstaclePosition);
        occupied.add(`${obstaclePosition.x},${obstaclePosition.y}`);
    }
    return obstacles;
}

// --- Game State and Reducer ---

type GameState = {
  snake: Coordinates[];
  pellet: Coordinates;
  obstacles: Coordinates[];
  direction: Direction;
  nextDirection: Direction;
  status: 'IDLE' | 'RUNNING' | 'GAME_OVER' | 'LEVEL_UP';
  score: number;
  level: number;
  currentSpeed: number; // The actual interval delay
  timeStarted: number;
};

type GameAction = 
  | { type: 'START_GAME' }
  | { type: 'RESTART_GAME'; payload?: GameSettings }
  | { type: 'CHANGE_DIRECTION'; payload: Direction }
  | { type: 'GAME_TICK' }
  | { type: 'LEVEL_UP_ACK' }
  | { type: 'SET_STATE'; payload: GameState };


const createInitialGameState = (settings: GameSettings): GameState => {
  const startX = Math.floor(BOARD_SIZE / 2);
  const startY = Math.floor(BOARD_SIZE / 2);
  const snake = [
    { x: startX, y: startY },
    { x: startX - 1, y: startY },
    { x: startX - 2, y: startY },
    { x: startX - 3, y: startY },
  ];
  const obstacles = generateObstacles(BOARD_SIZE, snake, settings.obstacleDensity)
  
  return {
    snake: snake,
    pellet: generatePellet(BOARD_SIZE, snake, obstacles),
    obstacles: obstacles,
    direction: 'RIGHT',
    nextDirection: 'RIGHT',
    status: 'IDLE',
    score: 0,
    level: 1,
    currentSpeed: settings.initialSnakeSpeed,
    timeStarted: 0,
  };
};

function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SET_STATE':
        return action.payload;

    case 'START_GAME':
        if (state.status !== 'IDLE') return state;
        return {
        ...state,
        status: 'RUNNING',
        timeStarted: Date.now(),
      };
    
    case 'RESTART_GAME':
      return createInitialGameState(action.payload || INITIAL_SETTINGS);

    case 'CHANGE_DIRECTION': {
      const { direction } = state;
      const newDirection = action.payload;
      // Prevent reversing direction
      if (
        (newDirection === 'UP' && direction === 'DOWN') ||
        (newDirection === 'DOWN' && direction === 'UP') ||
        (newDirection === 'LEFT' && direction === 'RIGHT') ||
        (newDirection === 'RIGHT' && direction === 'LEFT')
      ) {
        return state;
      }
      return { ...state, nextDirection: newDirection };
    }

    case 'GAME_TICK': {
      if (state.status !== 'RUNNING') return state;

      const newSnake = [...state.snake];
      const head = { ...newSnake[0] };
      const currentDirection = state.nextDirection;

      switch (currentDirection) {
        case 'UP': head.y -= 1; break;
        case 'DOWN': head.y += 1; break;
        case 'LEFT': head.x -= 1; break;
        case 'RIGHT': head.x += 1; break;
      }

      // Check for collisions
      const isWallCollision = head.x < 0 || head.x >= BOARD_SIZE || head.y < 0 || head.y >= BOARD_SIZE;
      const isSelfCollision = newSnake.slice(1).some(segment => segment.x === head.x && segment.y === head.y);
      const isObstacleCollision = state.obstacles.some(obstacle => obstacle.x === head.x && obstacle.y === head.y);

      if (isWallCollision || isSelfCollision || isObstacleCollision) {
        return { ...state, status: 'GAME_OVER' };
      }

      newSnake.unshift(head);
      
      let newScore = state.score;
      let newPellet = state.pellet;
      let newLevel = state.level;
      let newStatus = state.status;
      let newObstacles = state.obstacles;

      // Check for pellet collision
      if (head.x === state.pellet.x && head.y === state.pellet.y) {
        newScore += 1;
        
        if (newScore > 0 && newScore % LEVEL_SCORE_TARGET === 0) {
            newLevel += 1;
            newStatus = 'LEVEL_UP';
        } else {
           newPellet = generatePellet(BOARD_SIZE, newSnake, newObstacles);
        }
      } else {
        newSnake.pop();
      }

      return { 
        ...state, 
        snake: newSnake, 
        pellet: newPellet, 
        score: newScore, 
        level: newLevel,
        status: newStatus,
        direction: currentDirection 
      };
    }
    
    case 'LEVEL_UP_ACK': {
      if(state.status !== 'LEVEL_UP') return state;
      const newSpeed = Math.max(50, state.currentSpeed - INITIAL_SETTINGS.speedIncrement);
      // Increase obstacle density slightly on level up
      const newObstacleDensity = settings.obstacleDensity + (state.level - 1) * 2;
      const newObstacles = generateObstacles(BOARD_SIZE, state.snake, newObstacleDensity);
      
      return {
        ...state,
        status: 'RUNNING',
        currentSpeed: newSpeed,
        obstacles: newObstacles,
        pellet: generatePellet(BOARD_SIZE, state.snake, newObstacles)
      }
    }

    default:
      return state;
  }
}

// --- Snake rendering logic ---
const getSegmentClasses = (segment: Coordinates, prev: Coordinates | null, next: Coordinates | null): string => {
    const isHead = !prev;
    const isTail = !next;

    if (isHead) {
        if (!next) return 'bg-primary rounded-full'; // Snake of length 1
        const dx = segment.x - next.x;
        const dy = segment.y - next.y;
        if (dx === 1) return 'bg-primary rounded-r-full';
        if (dx === -1) return 'bg-primary rounded-l-full';
        if (dy === 1) return 'bg-primary rounded-b-full';
        if (dy === -1) return 'bg-primary rounded-t-full';
    }

    if (isTail) {
        if (!prev) return ''; // Should not happen in a snake with length > 1
        const dx = segment.x - prev.x;
        const dy = segment.y - prev.y;
        if (dx === 1) return 'bg-primary rounded-l-full';
        if (dx === -1) return 'bg-primary rounded-r-full';
        if (dy === 1) return 'bg-primary rounded-t-full';
        if (dy === -1) return 'bg-primary rounded-b-full';
    }
    
    if (prev && next) {
        const prevDx = segment.x - prev.x;
        const prevDy = segment.y - prev.y;
        const nextDx = next.x - segment.x;
        const nextDy = next.y - segment.y;

        if ((prevDx === nextDx) && (prevDy === nextDy)) {
            return `bg-primary ${prevDx !== 0 ? 'h-full w-[102%]' : 'w-full h-[102%]'}`;
        }
        
        // Corner pieces
        if ((prevDy === -1 && nextDx === 1) || (prevDx === -1 && nextDy === 1)) return 'bg-primary rounded-bl-full';
        if ((prevDy === -1 && nextDx === -1) || (prevDx === 1 && nextDy === 1)) return 'bg-primary rounded-br-full';
        if ((prevDy === 1 && nextDx === 1) || (prevDx === -1 && nextDy === -1)) return 'bg-primary rounded-tl-full';
        if ((prevDy === 1 && nextDx === -1) || (prevDx === 1 && nextDy === -1)) return 'bg-primary rounded-tr-full';
    }

    return 'bg-primary';
};

// --- Main Component ---
export default function PixelNibblerGame() {
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  
  const [gameState, dispatch] = useReducer(gameReducer, createInitialGameState(settings));

  const [isClient, setIsClient] = useState(false);
  const [isAdjusting, setIsAdjusting] = useState(false);
  const { toast } = useToast();
  
  // Ensure game state is only initialized on the client
  useEffect(() => {
    setIsClient(true);
    // Initialize game state on client to avoid hydration mismatch
    dispatch({ type: 'RESTART_GAME', payload: settings });
  }, []);


  // Game Tick Interval
  useInterval(() => {
    dispatch({ type: 'GAME_TICK' });
  }, gameState.status === 'RUNNING' ? gameState.currentSpeed : null);

  // Keyboard controls
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    let newDirection: Direction | null = null;
    switch (e.key) {
      case 'ArrowUp': case 'w': newDirection = 'UP'; break;
      case 'ArrowDown': case 's': newDirection = 'DOWN'; break;
      case 'ArrowLeft': case 'a': newDirection = 'LEFT'; break;
      case 'ArrowRight': case 'd': newDirection = 'RIGHT'; break;
    }
    if (newDirection) {
      e.preventDefault();
      dispatch({ type: 'CHANGE_DIRECTION', payload: newDirection });
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
  
  // Handle Level Up Toast
  useEffect(() => {
    if (gameState.status === 'LEVEL_UP') {
      toast({
        title: "Level Up!",
        description: `You've reached level ${gameState.level}. The challenge increases!`,
      });
      // Acknowledge level up to continue the game with new settings
      const ackTimeout = setTimeout(() => {
          dispatch({ type: 'LEVEL_UP_ACK' });
      }, 500); // give a slight delay for the toast to be seen
      return () => clearTimeout(ackTimeout);
    }
  }, [gameState.status, gameState.level, toast]);
  

  // --- Handlers ---
  
  const handleStart = () => dispatch({ type: 'START_GAME' });
  
  const handleRestart = () => dispatch({ type: 'RESTART_GAME', payload: settings });
  
  const handleAdjustDifficulty = async () => {
      setIsAdjusting(true);
      const timePlayed = gameState.timeStarted > 0 ? (Date.now() - gameState.timeStarted) / 1000 : 0;
      
      const result = await getAdjustedDifficulty({ score: gameState.score, level: gameState.level, timePlayed });

      if (result.success && result.data) {
          const { snakeSpeed, obstacleDensity, reasoning } = result.data;
          const newSettings: GameSettings = {
              ...INITIAL_SETTINGS,
              initialSnakeSpeed: snakeSpeed,
              obstacleDensity: obstacleDensity,
          };
          setSettings(newSettings);
          toast({
              title: "Difficulty Adjusted by AI!",
              description: reasoning,
          });
          dispatch({ type: 'RESTART_GAME', payload: newSettings });
      } else {
          toast({
              variant: "destructive",
              title: "AI Error",
              description: result.error || "Could not adjust difficulty.",
          })
          handleRestart();
      }
      
      setIsAdjusting(false);
  };
  
    useEffect(() => {
        if(isClient) {
            dispatch({ type: 'RESTART_GAME', payload: settings });
        }
    }, [settings, isClient]);

  
  // --- Rendering ---
  
  const Board = useMemo(() => {
    // Prevent rendering on the server
    if (!isClient) {
      return (
        <div className="aspect-square bg-card rounded-md flex items-center justify-center">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
        </div>
      );
    }

    const cells = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => {
        const x = i % BOARD_SIZE;
        const y = Math.floor(i / BOARD_SIZE);
        const isPellet = gameState.pellet.x === x && gameState.pellet.y === y;
        const isObstacle = gameState.obstacles.some(obs => obs.x === x && obs.y === y);

        return (
            <div
                key={i}
                className={cn('aspect-square rounded-[2px] flex items-center justify-center', {
                    'bg-accent shadow-[0_0_8px_hsl(var(--accent))] animate-pulse': isPellet,
                    'bg-secondary': isObstacle,
                })}
            />
        );
    });

    const getEyeStyle = (direction: Direction) => {
      switch (direction) {
        case 'UP': return { eye1: { top: '25%', left: '25%' }, eye2: { top: '25%', right: '25%' } };
        case 'DOWN': return { eye1: { bottom: '25%', left: '25%' }, eye2: { bottom: '25%', right: '25%' } };
        case 'LEFT': return { eye1: { top: '25%', left: '25%' }, eye2: { bottom: '25%', left: '25%' } };
        case 'RIGHT': return { eye1: { top: '25%', right: '25%' }, eye2: { bottom: '25%', right: '25%' } };
        default: return { eye1: {}, eye2: {} };
      }
    }
    const eyeStyle = getEyeStyle(gameState.direction);

    return (
        <div
            className={cn("grid bg-card p-2 rounded-md shadow-inner relative", gameState.status === 'GAME_OVER' && "animate-flash")}
            style={{ gridTemplateColumns: `repeat(${BOARD_SIZE}, 1fr)` }}
        >
            {cells}
            {gameState.snake.map((segment, index) => {
                const prev = index === 0 ? null : gameState.snake[index - 1];
                const next = index === gameState.snake.length - 1 ? null : gameState.snake[index + 1];
                const segmentClasses = getSegmentClasses(segment, prev, next);
                const isHead = index === 0;

                return (
                    <div
                        key={index}
                        className={cn("absolute flex items-center justify-center", segmentClasses)}
                        style={{ 
                            left: `${(segment.x / BOARD_SIZE) * 100}%`,
                            top: `${(segment.y / BOARD_SIZE) * 100}%`,
                            width: `${100 / BOARD_SIZE}%`,
                            height: `${100 / BOARD_SIZE}%`,
                            zIndex: isHead ? 11 : 10-index, // head on top, then body segments
                        }}
                    >
                      {isHead && (
                         <div className="w-full h-full relative">
                            <div className="absolute bg-background rounded-full w-1/4 h-1/4" style={{...eyeStyle.eye1}} />
                            <div className="absolute bg-background rounded-full w-1/4 h-1/4" style={{...eyeStyle.eye2}}/>
                        </div>
                      )}
                    </div>
                );
            })}
        </div>
    );
  }, [isClient, gameState.snake, gameState.pellet, gameState.obstacles, gameState.direction, gameState.status]);

  if (!isClient) {
    return (
        <Card className="w-full max-w-lg md:max-w-xl lg:max-w-2xl border-2 border-primary/20 shadow-lg shadow-primary/10">
            <CardHeader className="text-center">
                <CardTitle className="text-4xl md:text-5xl font-bold tracking-wider text-primary font-headline">
                PIXEL NIBBLER
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="aspect-square bg-card rounded-md flex items-center justify-center">
                    <Loader2 className="h-12 w-12 animate-spin text-primary" />
                </div>
            </CardContent>
        </Card>
    )
  }

  return (
    <Card className="w-full max-w-lg md:max-w-xl lg:max-w-2xl border-2 border-primary/20 shadow-lg shadow-primary/10">
      <CardHeader className="text-center">
        <CardTitle className="text-4xl md:text-5xl font-bold tracking-wider text-primary font-headline">
          PIXEL NIBBLER
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex justify-between items-center mb-4 p-2 bg-card rounded-lg">
          <div className="flex gap-4">
            <div className="font-bold text-lg">SCORE: <span className="text-primary">{gameState.score}</span></div>
            <div className="font-bold text-lg">LEVEL: <span className="text-primary">{gameState.level}</span></div>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" disabled={gameState.status === 'RUNNING'}><Cog className="h-6 w-6" /></Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Game Settings</SheetTitle>
              </SheetHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="speed">Initial Snake Speed</Label>
                  <Slider
                    id="speed"
                    min={50}
                    max={250}
                    step={10}
                    value={[settings.initialSnakeSpeed]}
                    onValueChange={([val]) => setSettings(s => ({ ...s, initialSnakeSpeed: val }))}
                    inverted
                  />
                  <p className="text-xs text-muted-foreground">Slower to Faster</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="obstacles">Initial Obstacle Density</Label>
                  <Slider
                    id="obstacles"
                    min={0}
                    max={25}
                    step={1}
                    value={[settings.obstacleDensity]}
                    onValueChange={([val]) => setSettings(s => ({ ...s, obstacleDensity: val }))}
                  />
                  <p className="text-xs text-muted-foreground">{settings.obstacleDensity}%</p>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {Board}

        {gameState.status === 'IDLE' && (
          <div className="mt-4 text-center">
            <Button size="lg" onClick={handleStart} className="text-lg">
              Start Game
            </Button>
          </div>
        )}

        <Dialog open={gameState.status === 'GAME_OVER'} onOpenChange={(open) => !open && handleRestart()}>
          <DialogContent className="text-center" onPointerDownOutside={(e) => e.preventDefault()}>
            <DialogHeader>
              <DialogTitle className="mx-auto">
                 <div className="flex items-center gap-4 text-4xl font-bold">
                    <Skull className="h-10 w-10 text-destructive" />
                    GAME OVER
                 </div>
              </DialogTitle>
              <DialogDescription className="text-lg">
                Your final score is <span className="font-bold text-primary">{gameState.score}</span>
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4 mt-4">
                <Button size="lg" onClick={handleRestart}>Restart</Button>
                <Button size="lg" variant="outline" onClick={handleAdjustDifficulty} disabled={isAdjusting}>
                    {isAdjusting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trophy className="mr-2 h-4 w-4" />}
                    Adjust with AI & Restart
                </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

    