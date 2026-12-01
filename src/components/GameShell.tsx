import { useCallback, useEffect, useRef, useState, type FC } from 'react';
import { audioSynth } from '../game/audioSynth';
import { loadVerifiedBestScore } from '../game/scoringEngine';
import { AeroVaultSimulation } from '../game/simulation';
import type { GamePhase, HudDiscreteSnapshot, RunSnapshot } from '../game/types';
import { HudOverlay } from './HudOverlay';
import { ScriptInspectorModal } from './ScriptInspectorModal';
import { StatusModal } from './StatusModal';
import { TitleOverlay } from './TitleOverlay';

const INITIAL_HUD: HudDiscreteSnapshot = {
  score: 0,
  bestScore: 0,
  multiplier: 1,
  comboCount: 0,
  hull: 3,
  maxHull: 3,
  dashReady: true,
  survivalSeconds: 0,
  lowHullWarning: false,
};

export const GameShell: FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<AeroVaultSimulation | null>(null);
  const comboBarRef = useRef<HTMLDivElement | null>(null);
  const dashBarRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const phaseRef = useRef<GamePhase>('title');

  const [hud, setHud] = useState<HudDiscreteSnapshot>(() => ({
    ...INITIAL_HUD,
    bestScore: loadVerifiedBestScore(),
  }));
  const [runSnapshot, setRunSnapshot] = useState<RunSnapshot | null>(null);
  const [muted, setMuted] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const scriptOpenRef = useRef(false);

  const syncPhase = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    setPhase(next);
    document.body.dataset.state = next;
    simRef.current?.setPhase(next);
  }, []);

  const handleStartOrRestart = useCallback(() => {
    audioSynth.unlock();
    setRunSnapshot(null);
    setScriptOpen(false);
    scriptOpenRef.current = false;
    phaseRef.current = 'playing';
    setPhase('playing');
    document.body.dataset.state = 'playing';
    simRef.current?.startNewRun();
    canvasRef.current?.focus();
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current === 'playing') {
      syncPhase('paused');
    }
  }, [syncPhase]);

  const handleResume = useCallback(() => {
    if (phaseRef.current === 'paused') {
      audioSynth.unlock();
      syncPhase('playing');
      canvasRef.current?.focus();
    }
  }, [syncPhase]);

  const handleReturnTitle = useCallback(() => {
    setRunSnapshot(null);
    syncPhase('title');
    setHud((prev) => ({
      ...prev,
      bestScore: Math.max(prev.bestScore, loadVerifiedBestScore()),
    }));
  }, [syncPhase]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = audioSynth.toggleMuted();
    setMuted(nextMuted);
  }, []);

  const handleOpenScript = useCallback(() => {
    scriptOpenRef.current = true;
    setScriptOpen(true);
  }, []);

  const handleCloseScript = useCallback(() => {
    scriptOpenRef.current = false;
    setScriptOpen(false);
  }, []);

  // Mount Canvas simulation once and decouple from React re-renders
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sim = new AeroVaultSimulation(canvas, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameOver: (snapshot) => {
        setRunSnapshot(snapshot);
        phaseRef.current = 'gameover';
        setPhase('gameover');
        document.body.dataset.state = 'gameover';
      },
    });
    simRef.current = sim;
    sim.setDomBindings({
      comboBarEl: comboBarRef.current,
      dashBarEl: dashBarRef.current,
    });
    sim.startLoop();

    // Check ?autostart=1 query parameter
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      phaseRef.current = 'playing';
      setPhase('playing');
      document.body.dataset.state = 'playing';
      sim.startNewRun();
    } else {
      document.body.dataset.state = 'title';
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        sim.resize(width, height);
      }
    });
    resizeObserver.observe(canvas);

    return () => {
      resizeObserver.disconnect();
      sim.stopLoop();
      simRef.current = null;
    };
  }, []);

  // Keep DOM bar refs synced whenever HUD mounts/updates
  useEffect(() => {
    simRef.current?.setDomBindings({
      comboBarEl: comboBarRef.current,
      dashBarEl: dashBarRef.current,
    });
  }, [phase]);

  // Unified window keyboard & blur listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (scriptOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleCloseScript();
        }
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      const current = phaseRef.current;
      if (current === 'title') {
        if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          e.preventDefault();
          handleStartOrRestart();
        }
        return;
      }

      if (current === 'playing') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          handlePause();
          return;
        }
        if (e.code === 'KeyR' && !e.repeat) {
          e.preventDefault();
          handleStartOrRestart();
          return;
        }
        if (
          e.code === 'Space' ||
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight'
        ) {
          e.preventDefault();
        }
        simRef.current?.handleKeyDown(e.code, e.repeat);
        return;
      }

      if (current === 'paused') {
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          handleResume();
        }
        return;
      }

      if (current === 'gameover') {
        if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
          e.preventDefault();
          handleStartOrRestart();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current?.handleKeyUp(e.code);
    };

    const onBlur = () => {
      simRef.current?.clearHeldInputs();
    };

    const onVisibility = () => {
      if (document.hidden) {
        simRef.current?.clearHeldInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleCloseScript, handlePause, handleResume, handleStartOrRestart, handleToggleMute]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#141923]">
      {/* Isolated Canvas Mount — never unmounts or re-renders on HUD ticks */}
      <div className="fixed inset-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          tabIndex={0}
          onPointerDown={(e) => simRef.current?.handlePointerDown(e.clientX, e.clientY)}
          onPointerMove={(e) => simRef.current?.handlePointerMove(e.clientX, e.clientY)}
          onPointerUp={() => simRef.current?.handlePointerUp()}
          onPointerCancel={() => simRef.current?.handlePointerUp()}
          className="block w-full h-full outline-none"
        />
      </div>

      {phase === 'title' && (
        <TitleOverlay
          bestScore={hud.bestScore}
          muted={muted}
          onStart={handleStartOrRestart}
          onOpenScript={handleOpenScript}
          onToggleMute={handleToggleMute}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <HudOverlay
          hud={hud}
          muted={muted}
          comboBarRef={comboBarRef}
          dashBarRef={dashBarRef}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleStartOrRestart}
          onMobileDash={() => simRef.current?.triggerMobileDash()}
        />
      )}

      {(phase === 'paused' || phase === 'gameover') && (
        <StatusModal
          phase={phase}
          hud={hud}
          runSnapshot={runSnapshot}
          onResume={handleResume}
          onRestart={handleStartOrRestart}
          onReturnTitle={handleReturnTitle}
          onOpenScript={handleOpenScript}
        />
      )}

      {scriptOpen && <ScriptInspectorModal onClose={handleCloseScript} />}
    </main>
  );
};
