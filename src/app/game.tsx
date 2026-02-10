import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  useWindowDimensions,
  StyleSheet,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  runOnJS,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import * as AC from '@bacons/apple-colors';

const GRAVITY = 0.8;
const JUMP_HEIGHT = -12;
const PIPE_WIDTH = 80;
const PIPE_GAP = 200;
const PIPE_SPEED = 3;
const BIRD_SIZE = 40;

interface Pipe {
  x: number;
  gapY: number;
  passed: boolean;
}

export default function FlappyBirdGame() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const [gameState, setGameState] = useState<'waiting' | 'playing' | 'gameOver'>('waiting');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [pipes, setPipes] = useState<Pipe[]>([]);

  // Bird physics
  const birdY = useSharedValue(screenHeight / 2);
  const birdVelocity = useSharedValue(0);
  const birdRotation = useSharedValue(0);

  // Game loop
  const gameLoop = useSharedValue(false);

  const resetGame = () => {
    cancelAnimation(birdY);
    cancelAnimation(birdRotation);
    birdY.value = screenHeight / 2;
    birdVelocity.value = 0;
    birdRotation.value = 0;
    gameLoop.value = false;
    setScore(0);
    setPipes([]);
    setGameState('waiting');
  };

  const startGame = () => {
    setGameState('playing');
    gameLoop.value = true;
    generatePipes();
  };

  const gameOver = () => {
    gameLoop.value = false;
    setGameState('gameOver');
    if (score > highScore) {
      setHighScore(score);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };

  const jump = () => {
    if (gameState === 'waiting') {
      startGame();
    }

    if (gameState === 'playing') {
      birdVelocity.value = JUMP_HEIGHT;
      birdRotation.value = withSequence(
        withTiming(-20, { duration: 100 }),
        withTiming(0, { duration: 300 })
      );
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const generatePipes = () => {
    const newPipes: Pipe[] = [];
    const pipeCount = Math.ceil(screenWidth / 300) + 2;

    for (let i = 0; i < pipeCount; i++) {
      newPipes.push({
        x: screenWidth + i * 300,
        gapY: Math.random() * (screenHeight - PIPE_GAP - 200) + 100,
        passed: false,
      });
    }

    setPipes(newPipes);
  };

  const checkCollision = (birdCurrentY: number, currentPipes: Pipe[]) => {
    const birdX = 100;
    const birdRadius = BIRD_SIZE / 2;

    // Check ground/ceiling collision
    if (birdCurrentY <= 0 || birdCurrentY >= screenHeight - BIRD_SIZE) {
      return true;
    }

    // Check pipe collision
    for (const pipe of currentPipes) {
      const pipeLeft = pipe.x;
      const pipeRight = pipe.x + PIPE_WIDTH;

      if (birdX + birdRadius > pipeLeft && birdX - birdRadius < pipeRight) {
        if (birdCurrentY < pipe.gapY || birdCurrentY + BIRD_SIZE > pipe.gapY + PIPE_GAP) {
          return true;
        }
      }
    }

    return false;
  };

  const updateGame = () => {
    if (!gameLoop.value) return;

    // Update bird physics
    birdVelocity.value += GRAVITY;
    birdY.value += birdVelocity.value;

    // Update bird rotation based on velocity
    birdRotation.value = Math.max(-30, Math.min(30, birdVelocity.value * 3));

    // Update pipes and check collisions
    setPipes(currentPipes => {
      const updatedPipes = currentPipes.map(pipe => ({
        ...pipe,
        x: pipe.x - PIPE_SPEED
      }));

      // Check collision
      if (checkCollision(birdY.value, updatedPipes)) {
        runOnJS(gameOver)();
        return updatedPipes;
      }

      // Update score
      updatedPipes.forEach(pipe => {
        if (!pipe.passed && pipe.x + PIPE_WIDTH < 100) {
          pipe.passed = true;
          runOnJS(setScore)(prev => prev + 1);
          runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Light);
        }
      });

      // Add new pipes when needed
      const lastPipe = updatedPipes[updatedPipes.length - 1];
      if (lastPipe && lastPipe.x < screenWidth) {
        updatedPipes.push({
          x: lastPipe.x + 300,
          gapY: Math.random() * (screenHeight - PIPE_GAP - 200) + 100,
          passed: false,
        });
      }

      // Remove off-screen pipes
      return updatedPipes.filter(pipe => pipe.x + PIPE_WIDTH > -100);
    });

    // Continue game loop
    setTimeout(() => {
      if (gameLoop.value) {
        runOnJS(updateGame)();
      }
    }, 16); // ~60fps
  };

  useEffect(() => {
    if (gameState === 'playing') {
      updateGame();
    }
  }, [gameState]);

  const tapGesture = Gesture.Tap().onEnd(() => {
    jump();
  });

  const birdAnimatedStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateY: birdY.value },
        { rotateZ: `${birdRotation.value}deg` },
      ],
    };
  });

  return (
    <GestureDetector gesture={tapGesture}>
      <View style={[styles.container, { backgroundColor: AC.systemBlue }]}>
        {/* Sky gradient background */}
        <View style={[styles.sky, { height: screenHeight }]} />

        {/* Pipes */}
        {pipes.map((pipe, index) => (
          <View key={index}>
            {/* Top pipe */}
            <View
              style={[
                styles.pipe,
                {
                  left: pipe.x,
                  top: 0,
                  height: pipe.gapY,
                  backgroundColor: AC.systemGreen,
                },
              ]}
            />
            {/* Bottom pipe */}
            <View
              style={[
                styles.pipe,
                {
                  left: pipe.x,
                  top: pipe.gapY + PIPE_GAP,
                  height: screenHeight - pipe.gapY - PIPE_GAP,
                  backgroundColor: AC.systemGreen,
                },
              ]}
            />
          </View>
        ))}

        {/* Bird */}
        <Animated.View
          style={[
            styles.bird,
            {
              left: 100 - BIRD_SIZE / 2,
              backgroundColor: AC.systemYellow,
            },
            birdAnimatedStyle,
          ]}
        />

        {/* UI Overlay */}
        <View style={styles.uiOverlay}>
          {/* Score */}
          <Text style={[styles.scoreText, { color: AC.label }]}>
            {score}
          </Text>

          {/* Game state messages */}
          {gameState === 'waiting' && (
            <View style={styles.messageContainer}>
              <Text style={[styles.title, { color: AC.label }]}>
                🐦 Flappy Bird
              </Text>
              <Text style={[styles.instruction, { color: AC.secondaryLabel }]}>
                Tap to start flying!
              </Text>
            </View>
          )}

          {gameState === 'gameOver' && (
            <View style={styles.messageContainer}>
              <Text style={[styles.gameOverText, { color: AC.systemRed }]}>
                Game Over!
              </Text>
              <Text style={[styles.finalScore, { color: AC.label }]}>
                Score: {score}
              </Text>
              <Text style={[styles.highScoreText, { color: AC.secondaryLabel }]}>
                High Score: {highScore}
              </Text>

              <Pressable
                style={[styles.restartButton, { backgroundColor: AC.systemBlue }]}
                onPress={resetGame}
              >
                <Text style={[styles.restartButtonText, { color: AC.label }]}>
                  Play Again
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Instructions */}
        {gameState !== 'waiting' && (
          <View style={styles.instructionOverlay}>
            <Text style={[styles.smallInstruction, { color: AC.tertiaryLabel }]}>
              Tap to flap
            </Text>
          </View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  sky: {
    position: 'absolute',
    width: '100%',
    opacity: 0.3,
  },
  pipe: {
    position: 'absolute',
    width: PIPE_WIDTH,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#2d5a2d',
  },
  bird: {
    position: 'absolute',
    width: BIRD_SIZE,
    height: BIRD_SIZE,
    borderRadius: BIRD_SIZE / 2,
    borderWidth: 2,
    borderColor: '#d4a600',
  },
  uiOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'box-none',
  },
  scoreText: {
    position: 'absolute',
    top: 80,
    fontSize: 48,
    fontWeight: 'bold',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  messageContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    padding: 32,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
  },
  instruction: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 8,
  },
  gameOverText: {
    fontSize: 28,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
  },
  finalScore: {
    fontSize: 24,
    fontWeight: '600',
    marginBottom: 8,
    fontVariant: ['tabular-nums'],
  },
  highScoreText: {
    fontSize: 16,
    marginBottom: 24,
    fontVariant: ['tabular-nums'],
  },
  restartButton: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    borderCurve: 'continuous',
  },
  restartButtonText: {
    fontSize: 18,
    fontWeight: '600',
  },
  instructionOverlay: {
    position: 'absolute',
    bottom: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  smallInstruction: {
    fontSize: 14,
    textAlign: 'center',
  },
});