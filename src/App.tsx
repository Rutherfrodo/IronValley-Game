import { useEffect, useRef } from 'react';
import { clamp } from './game/color';
import { GameEngine } from './game/GameEngine';
import { AppScreen, TurnPhase } from './game/GameModels';
import { CameraTransform, GameRenderer } from './game/GameRenderer';
import { HudAndMenu } from './game/HudAndMenu';
import { SoundEngine } from './game/SoundEngine';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sound = new SoundEngine();
    const engine = new GameEngine(sound);
    const renderer = new GameRenderer();
    const hud = new HudAndMenu(engine);

    let lastTime = 0;
    let rafId = 0;
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let lastCam: CameraTransform = {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      playLeft: 0,
      playTop: 0,
      playRight: viewW,
      playBottom: viewH,
      playW: viewW,
      playH: viewH,
    };

    const resize = () => {
      viewW = Math.max(1, window.innerWidth);
      viewH = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      hud.onResize(viewW, viewH);
    };
    resize();

    const frame = (now: number) => {
      const dt = lastTime === 0 ? 0.016 : clamp((now - lastTime) / 1000, 0.001, 0.05);
      lastTime = now;

      hud.update(dt);
      if (hud.holdingMoveDir !== 0) {
        engine.moveActiveTank(hud.holdingMoveDir, dt);
      }
      engine.update(dt);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const safeRect = engine.screen === AppScreen.PLAYING ? hud.playAreaRect : null;
      const cam = renderer.renderWorld(ctx, engine, viewW, viewH, safeRect);
      lastCam = cam;
      hud.draw(ctx, cam);

      rafId = window.requestAnimationFrame(frame);
    };
    rafId = window.requestAnimationFrame(frame);

    const getPos = (ev: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    const onPointerDown = (ev: PointerEvent) => {
      canvas.setPointerCapture?.(ev.pointerId);
      const { x, y } = getPos(ev);
      hud.onPointerDown(ev.pointerId, x, y, lastCam);
    };
    const onPointerMove = (ev: PointerEvent) => {
      const { x, y } = getPos(ev);
      hud.onPointerMove(ev.pointerId, x, y, lastCam);
    };
    const onPointerUp = (ev: PointerEvent) => {
      const { x, y } = getPos(ev);
      hud.onPointerUp(ev.pointerId, x, y);
    };
    const onPointerCancel = (ev: PointerEvent) => {
      const { x, y } = getPos(ev);
      hud.onPointerUp(ev.pointerId, x, y);
    };
    const onWheel = (ev: WheelEvent) => {
      hud.onWheel(ev.deltaY);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      sound.unlock();
      if (ev.key === 'Escape' && engine.weaponDrawerOpen) {
        engine.weaponDrawerOpen = false;
        sound.playClick();
        return;
      }
      if (engine.screen !== AppScreen.PLAYING || engine.weaponDrawerOpen) return;
      const t = engine.activeTank();
      const canAct = engine.phase === TurnPhase.AIMING && t !== null && !t.isBot;
      if (ev.key === 'm' || ev.key === 'M') {
        engine.overviewZoom = !engine.overviewZoom;
        engine.userPanning = false;
        sound.playClick();
        return;
      }
      if (!canAct || !t) return;
      switch (ev.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          hud.holdingMoveDir = -1;
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          hud.holdingMoveDir = 1;
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          t.angleDeg = clamp(t.angleDeg + 1, 0, 180);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          t.angleDeg = clamp(t.angleDeg - 1, 0, 180);
          break;
        case 'e':
        case 'E':
        case '+':
        case '=':
          t.power = clamp(t.power + 1, 10, 100);
          break;
        case 'q':
        case 'Q':
        case '-':
          t.power = clamp(t.power - 1, 10, 100);
          break;
        case ' ':
        case 'Enter':
          ev.preventDefault();
          engine.fireActiveWeapon();
          break;
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      if (
        (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') &&
        hud.holdingMoveDir < 0
      ) {
        hud.holdingMoveDir = 0;
      } else if (
        (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') &&
        hud.holdingMoveDir > 0
      ) {
        hud.holdingMoveDir = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        hud.resetControls();
      } else {
        lastTime = 0;
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      engine.release();
      sound.release();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full touch-none select-none cursor-crosshair bg-black"
    />
  );
}

export default App;
