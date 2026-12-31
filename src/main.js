import './styles/main.css';
import { NammaDrive4DGame, isWebGLAvailable } from './core/Game.js';
import { UIController } from './ui/HUD.js';

function bootstrap() {
  const container = document.getElementById('game-canvas');
  const ui = new UIController();

  if (!isWebGLAvailable()) {
    ui.showLoadingError('WebGL is not supported in this browser. Please enable hardware acceleration.');
    return;
  }

  const game = new NammaDrive4DGame(container, ui);
  ui.bindGame(game);
  game.init();

  window.addEventListener('beforeunload', () => game.dispose());
}

bootstrap();
