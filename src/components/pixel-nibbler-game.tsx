
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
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


const INITIAL_SETTINGS: GameSettings = {
  snakeSpeed: 150,
  pelletSpawnRate: 1, // Placeholder
  obstacleDensity: 0,
  boardSize: 20,
};

const LEVEL_SCORE_TARGET = 5;

const generatePellet = (boardSize: number, snake: Coordinates[], obstacles: Coordinates[]): Coordinates => {
  let pelletPosition: Coordinates;
  const occupied = [...snake, ...obstacles];
  do {
    pelletPosition = {
      x: Math.floor(Math.random() * boardSize),
      y: Math.floor(Math.random() * boardSize),
    };
  } while (
    occupied.some(segment => segment.x === pelletPosition.x && segment.y === pelletPosition.y)
  );
  return pelletPosition;
};

const generateObstacles = (boardSize: number, snake: Coordinates[], density: number): Coordinates[] => {
    const obstacles: Coordinates[] = [];
    const totalCells = boardSize * boardSize;
    const numObstacles = Math.floor((totalCells * density) / 100);

    for (let i = 0; i < numObstacles; i++) {
        let obstaclePosition: Coordinates;
        let isOccupied: boolean;
        do {
            obstaclePosition = {
                x: Math.floor(Math.random() * boardSize),
                y: Math.floor(Math.random() * boardSize),
            };
            isOccupied = snake.some(pos => pos.x === obstaclePosition.x && pos.y === obstaclePosition.y) ||
                         obstacles.some(pos => pos.x === obstaclePosition.x && pos.y === obstaclePosition.y);
        } while (isOccupied);
        obstacles.push(obstaclePosition);
    }
    return obstacles;
}

const createInitialState = (settings: GameSettings) => {
  const startX = Math.floor(settings.boardSize / 2);
  const startY = Math.floor(settings.boardSize / 2);
  const snake = [{ x: startX, y: startY }];
  const obstacles = generateObstacles(settings.boardSize, snake, settings.obstacleDensity)
  
  return {
    snake: snake,
    pellet: generatePellet(settings.boardSize, snake, obstacles),
    obstacles: obstacles,
    direction: 'RIGHT' as Direction,
    nextDirection: 'RIGHT' as Direction,
    isGameOver: false,
    isRunning: false,
    score: 0,
    level: 1,
    startTime: 0,
  };
};


const getSegmentClasses = (segment: Coordinates, prev: Coordinates | null, next: Coordinates | null): string => {
    const isHead = !next;
    const isTail = !prev;

    if (isHead) {
        if (!prev) return 'bg-primary rounded-full'; // Snake of length 1
        const dx = segment.x - prev.x;
        const dy = segment.y - prev.y;
        if (dx === 1) return 'bg-primary rounded-r-full';
        if (dx === -1) return 'bg-primary rounded-l-full';
        if (dy === 1) return 'bg-primary rounded-b-full';
        if (dy === -1) return 'bg-primary rounded-t-full';
    }

    if (isTail) {
        if (!next) return '';
        const dx = segment.x - next.x;
        const dy = segment.y - next.y;
        if (dx === 1) return 'bg-primary rounded-r-full';
        if (dx === -1) return 'bg-primary rounded-l-full';
        if (dy === 1) return 'bg-primary rounded-b-full';
        if (dy === -1) return 'bg-primary rounded-t-full';
    }
    
    // Body segments
    if (prev && next) {
        const prevDx = segment.x - prev.x;
        const prevDy = segment.y - prev.y;
        const nextDx = next.x - segment.x;
        const nextDy = next.y - segment.y;

        // Straight
        if (prevDx === nextDx && prevDy === nextDy) {
            return `bg-primary ${prevDx !== 0 ? 'h-full w-[102%]' : 'w-full h-[102%]'}`;
        }

        // Corners
        if ((prevDy === -1 && nextDx === 1) || (prevDx === 1 && nextDy === -1)) return 'bg-primary rounded-tr-full'; // From Up to Right, or Right to Up
        if ((prevDy === -1 && nextDx === -1) || (prevDx === -1 && nextDy === -1)) return 'bg-primary rounded-tl-full'; // From Up to Left, or Left to Up
        if ((prevDy === 1 && nextDx === 1) || (prevDx === 1 && nextDy === 1)) return 'bg-primary rounded-br-full'; // From Down to Right, or Right to Down
        if ((prevDy === 1 && nextDx === -1) || (prevDx === -1 && nextDy === 1)) return 'bg-primary rounded-bl-full'; // From Down to Left, or Left to Down
    }

    return 'bg-primary';
};

export default function PixelNibblerGame() {
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  const [gameState, setGameState] = useState(() => createInitialState(settings));
  const [isAdjusting, setIsAdjusting] = useState(false);
  const { toast } = useToast();
  const [lastAnnouncedLevel, setLastAnnouncedLevel] = useState(0);
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)
  }, []);

  const resetGame = useCallback((newSettings: GameSettings, keepLevelAndScore = false) => {
    setSettings(newSettings);
    setGameState(prevState => {
      const freshState = createInitialState(newSettings);
      if (keepLevelAndScore) {
        return {
          ...freshState,
          level: prevState.level,
          score: prevState.score,
          isRunning: true,
          startTime: Date.now(),
        };
      }
      return {
        ...freshState,
        isRunning: true,
        startTime: Date.now(),
      };
    });
    if (!keepLevelAndScore) {
      setLastAnnouncedLevel(0);
    }
  }, []);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    setGameState(prev => {
      if (!prev.isRunning) return prev;
      let newDirection: Direction | null = null;
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
          if (prev.direction !== 'DOWN') newDirection = 'UP';
          break;
        case 'ArrowDown':
        case 's':
          if (prev.direction !== 'UP') newDirection = 'DOWN';
          break;
        case 'ArrowLeft':
        case 'a':
          if (prev.direction !== 'RIGHT') newDirection = 'LEFT';
          break;
        case 'ArrowRight':
        case 'd':
          if (prev.direction !== 'LEFT') newDirection = 'RIGHT';
          break;
      }
      return newDirection ? { ...prev, nextDirection: newDirection } : prev;
    });
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);
  
  const gameLoop = () => {
    setGameState(prev => {
      if (!prev.isRunning || prev.isGameOver) return prev;

      const newSnake = [...prev.snake];
      const head = { ...newSnake[0] };
      const currentDirection = prev.nextDirection;

      switch (currentDirection) {
        case 'UP': head.y -= 1; break;
        case 'DOWN': head.y += 1; break;
        case 'LEFT': head.x -= 1; break;
        case 'RIGHT': head.x += 1; break;
      }

      // Wall collision
      if (head.x < 0 || head.x >= settings.boardSize || head.y < 0 || head.y >= settings.boardSize) {
        return { ...prev, isGameOver: true, isRunning: false };
      }

      // Self collision
      for (let i = 1; i < newSnake.length; i++) {
        if (head.x === newSnake[i].x && head.y === newSnake[i].y) {
          return { ...prev, isGameOver: true, isRunning: false };
        }
      }
      
      // Obstacle collision
      if(prev.obstacles.some(obstacle => obstacle.x === head.x && obstacle.y === head.y)) {
         return { ...prev, isGameOver: true, isRunning: false };
      }

      newSnake.unshift(head);
      
      let newScore = prev.score;
      let newLevel = prev.level;
      let pellet = prev.pellet;
      let shouldLevelUp = false;

      // Pellet collision
      if (head.x === prev.pellet.x && head.y === prev.pellet.y) {
        newScore += 1;
        pellet = generatePellet(settings.boardSize, newSnake, prev.obstacles);
        if (newScore > 0 && newScore % LEVEL_SCORE_TARGET === 0) {
            newLevel += 1;
            shouldLevelUp = true;
        }
      } else {
        newSnake.pop();
      }
      
      if (shouldLevelUp) {
          const newSettings = {
              ...settings,
              snakeSpeed: Math.max(50, settings.snakeSpeed - 10),
              obstacleDensity: Math.min(25, settings.obstacleDensity + 2),
          };
          setSettings(newSettings);
          const newObstacles = generateObstacles(newSettings.boardSize, newSnake, newSettings.obstacleDensity);
          return { 
            ...prev, 
            snake: newSnake, 
            pellet: generatePellet(newSettings.boardSize, newSnake, newObstacles),
            obstacles: newObstacles,
            score: newScore, 
            level: newLevel, 
            direction: currentDirection
          };
      }

      return { ...prev, snake: newSnake, pellet, score: newScore, direction: currentDirection };
    });
  };

  useEffect(() => {
    if (gameState.level > 1 && gameState.level > lastAnnouncedLevel) {
      toast({
        title: "Level Up!",
        description: `You've reached level ${gameState.level}. The challenge increases!`,
      });
      setLastAnnouncedLevel(gameState.level);
    }
  }, [gameState.level, toast, lastAnnouncedLevel]);

  useInterval(gameLoop, gameState.isRunning ? settings.snakeSpeed : null);
  
  const handleStart = () => {
      setGameState(prev => ({
          ...prev,
          ...createInitialState(settings),
          isRunning: true,
          startTime: Date.now(),
      }));
  }
  
  const handleRestart = () => {
      resetGame(settings);
  }
  
  const handleAdjustDifficulty = async () => {
      if (!gameState) return;
      setIsAdjusting(true);
      const timeTaken = gameState.startTime > 0 ? (Date.now() - gameState.startTime) / 1000 : 30; // seconds, with fallback
      // Success rate is based on whether the game ended by game over (0) or level up (1).
      // Since this is only called on game over, success rate is 0.
      const successRate = 0; 

      const result = await getAdjustedDifficulty({ successRate, timeTaken });

      if (result.success && result.data) {
          const { snakeSpeed, obstacleDensity } = result.data;
          const newSettings: GameSettings = {
              ...settings,
              // AI returns speed in px/s, we need ms/tick. Assuming 1 tick = 1 cell.
              // Let's convert it to a delay. Higher speed = lower delay.
              // Let's cap it to make it playable.
              snakeSpeed: Math.max(50, 300 - Math.min(snakeSpeed, 250)),
              obstacleDensity: Math.max(0, Math.min(25, obstacleDensity)),
          };
          toast({
              title: "Difficulty Adjusted by AI!",
              description: `New speed and obstacles set. Good luck!`,
          });
          resetGame(newSettings);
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
  
  const Board = useMemo(() => {
    const cells = Array.from({ length: settings.boardSize * settings.boardSize }, (_, i) => {
        const x = i % settings.boardSize;
        const y = Math.floor(i / settings.boardSize);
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
        case 'DOWN': return { eye1: { bottom: '25%', left: '25%' }, eye2: { bottom: '25%', right: '25%'} };
        case 'LEFT': return { eye1: { top: '25%', left: '25%' }, eye2: { bottom: '25%', left: '25%' } };
        case 'RIGHT': return { eye1: { top: '25%', right: '25%' }, eye2: { bottom: '25%', right: '25%' } };
        default: return { eye1: {}, eye2: {} };
      }
    }
    const eyeStyle = getEyeStyle(gameState.direction);

    return (
        <div
            className={cn("grid bg-card p-2 rounded-md shadow-inner relative", gameState.isGameOver && "animate-flash")}
            style={{ gridTemplateColumns: `repeat(${settings.boardSize}, 1fr)` }}
        >
            {cells}
            {gameState.snake.map((segment, index) => {
                const prev = index > 0 ? gameState.snake[index-1] : null;
                const next = index < gameState.snake.length - 1 ? gameState.snake[index+1] : null;
                const segmentClasses = getSegmentClasses(segment, next, prev);
                const isHead = index === 0;

                return (
                    <div
                        key={index}
                        className={cn("absolute flex items-center justify-center", segmentClasses)}
                        style={{ 
                            left: `${(segment.x / settings.boardSize) * 100}%`,
                            top: `${(segment.y / settings.boardSize) * 100}%`,
                            width: `${100 / settings.boardSize}%`,
                            height: `${100 / settings.boardSize}%`,
                            zIndex: isHead ? 11 : 10,
                        }}
                    >
                      {isHead && (
                         <div className="w-full h-full relative">
                            <div className="absolute bg-background rounded-full w-1/4 h-1/4" style={{...eyeStyle.eye1, transform: 'translate(-50%, -50%)'}} />
                            <div className="absolute bg-background rounded-full w-1/4 h-1/4" style={{...eyeStyle.eye2, transform: 'translate(50%, -50%)'}}/>
                        </div>
                      )}
                    </div>
                );
            })}
        </div>
    );
  }, [gameState.snake, gameState.pellet, gameState.obstacles, gameState.direction, gameState.isGameOver, settings.boardSize]);

  if (!isClient) {
    return (
        <Card className="w-full max-w-lg md:max-w-xl lg:max-w-2xl border-2 border-primary/20 shadow-lg shadow-primary/10">
            <CardHeader className="text-center">
                <CardTitle className="text-4xl md:text-5xl font-bold tracking-wider text-primary font-headline">
                PIXEL NIBBLER
                </CardTitle>
            </CardHeader>
            <CardContent>
                 <div className="grid bg-card p-2 rounded-md shadow-inner" style={{ gridTemplateColumns: `repeat(${settings.boardSize}, 1fr)`, aspectRatio: '1 / 1' }}>
                 </div>
            </CardContent>
        </Card>
    );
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
              <Button variant="ghost" size="icon"><Cog className="h-6 w-6" /></Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Game Settings</SheetTitle>
              </SheetHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="speed">Snake Speed</Label>
                  <Slider
                    id="speed"
                    min={50}
                    max={250}
                    step={10}
                    value={[300 - settings.snakeSpeed]}
                    onValueChange={([val]) => setSettings(s => ({ ...s, snakeSpeed: 300 - val }))}
                    disabled={gameState.isRunning}
                  />
                  <p className="text-xs text-muted-foreground">Slower to Faster</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="obstacles">Obstacle Density</Label>
                  <Slider
                    id="obstacles"
                    min={0}
                    max={25}
                    step={1}
                    value={[settings.obstacleDensity]}
                    onValueChange={([val]) => setSettings(s => ({ ...s, obstacleDensity: val }))}
                    disabled={gameState.isRunning}
                  />
                  <p className="text-xs text-muted-foreground">{settings.obstacleDensity}%</p>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {Board}

        {!gameState.isRunning && !gameState.isGameOver && (
          <div className="mt-4 text-center">
            <Button size="lg" onClick={handleStart} className="text-lg">
              Start Game
            </Button>
          </div>
        )}

        <Dialog open={gameState.isGameOver} onOpenChange={(open) => !open && handleRestart()}>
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
