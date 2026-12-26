import { HorrorGame } from './game.js';

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    console.error('Canvas #game-canvas not found');
    return;
  }
  const game = new HorrorGame(canvas);
  // Лёгкий доступ для отладки и автопроверки без загрязнения глобальной области
  window.__NE_OTKRYVAI_GAME__ = game;
});
