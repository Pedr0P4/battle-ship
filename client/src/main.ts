import './style.css'
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000');
let currentRoom = "";

let myShips: {row: number, col: number}[] = [];
const TOTAL_SHIPS = 10;
let currentPhase: "waiting" | "setup" | "playing" = "waiting";
let myTurn = false;

const appContainer = document.getElementById('app-container')!;
const mainPage = document.getElementById('main-page')!;
const viewCreateRoom = document.getElementById('view-create-room')!;
const viewEnterRoom = document.getElementById('view-enter-room')!;
const viewGame = document.getElementById('view-game')!;

const btnCreateRoom = document.getElementById('btn-create-room')!;
const btnEnterRoom = document.getElementById('btn-enter-room')!;
const btnEnterGame = document.getElementById('btn-enter-game')!;
const btnExitCreated = document.getElementById('btn-exit-created')!;
const btnExitEnter = document.getElementById('btn-exit-enter')!;
const btnReady = document.getElementById('btn-ready')!;

const generatedCodeText = document.getElementById('generated-code')!;
const codeInput = document.getElementById('code-input') as HTMLInputElement;
const gameStatus = document.getElementById('game-status')!;
const gameInstruction = document.getElementById('game-instruction')!;

const playerBoard = document.getElementById('player-board')!;
const enemyBoard = document.getElementById('enemy-board')!;
const enemyOverlay = document.getElementById('enemy-overlay')!;

function createBoard(container: HTMLElement, isEnemy: boolean) {
  container.innerHTML = '';

  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      const cell = document.createElement('div');

      const cellId = isEnemy ? `enemy-${row}-${col}` : `player-${row}-${col}`;
      cell.id = cellId;
      cell.className = "w-8 h-8 sm:w-10 sm:h-10 bg-blue-900/50 hover:bg-blue-400/50 border border-blue-400/30 cursor-pointer transition-colors";

      cell.addEventListener('click', () => {
        if (!isEnemy && currentPhase === "setup") {
          const index = myShips.findIndex(n => n.row === row && n.col === col);

          if (index > -1) {
            myShips.splice(index, 1);
            cell.classList.replace('bg-slate-400', 'bg-blue-900/50');
          } else if (myShips.length < TOTAL_SHIPS) {
            myShips.push({ row: row, col: col });
            cell.classList.replace('bg-blue-900/50', 'bg-slate-400');
          }

          gameInstruction.innerText = `Navios posicionados: ${myShips.length} de ${TOTAL_SHIPS}`;
          if (myShips.length === TOTAL_SHIPS) btnReady.classList.remove('hidden');
          else btnReady.classList.add('hidden');
        }

        if (isEnemy && currentPhase === "setup") {
            alert("A batalha ainda não começou! Confirme seus 10 navios e aguarde o inimigo.");
            return;
        }

        if (isEnemy && currentPhase === "playing" && !myTurn) {
            alert("Acalme-se, almirante! É a vez do inimigo atirar.");
            return;
        }

        if (isEnemy && currentPhase === "playing" && myTurn) {
          socket.emit('shoot', { room: currentRoom, row: row, col: col });
          myTurn = false;
        }
      });

      container.appendChild(cell);
    }
  }
}

socket.on('connect', () => console.log('Conectado!', socket.id));

socket.on('game_started', (data) => {
  currentPhase = "setup";
  myShips = [];
  showScreen(viewGame);
  createBoard(playerBoard, false);
  createBoard(enemyBoard, true);

  gameStatus.innerText = "Fase de Preparação";
  gameInstruction.innerText = "Clique no seu quadro azul para posicionar 10 navios.";
  enemyOverlay.classList.remove('hidden');
});

socket.on('start_shooting', (data) => {
  currentPhase = "playing";
  btnReady.classList.add('hidden');
  updateTurnUI(data.turn);
});

socket.on('update_turn', (data) => {
  updateTurnUI(data.turn);
});

socket.on('shot_result', (data) => {
  const isMyBomb = data.shooter === socket.id;
  const prefix = isMyBomb ? 'enemy' : 'player';
  const targetCell = document.getElementById(`${prefix}-${data.row}-${data.col}`);

  if (targetCell) {
    targetCell.classList.remove('bg-blue-900/50', 'bg-slate-400');

    if (data.hit) {
      targetCell.classList.add('bg-red-500');
    } else {
      targetCell.classList.add('bg-yellow-400/40');
    }
  }
});

socket.on('game_over', (data) => {
  currentPhase = "waiting";
  if (data.winner === socket.id) {
    gameStatus.innerText = "🏆 VOCÊ VENCEU!";
    gameStatus.classList.replace('text-yellow-400', 'text-emerald-400');
  } else {
    gameStatus.innerText = "💥 VOCÊ PERDEU!";
    gameStatus.classList.replace('text-yellow-400', 'text-red-500');
  }
  gameInstruction.innerText = "A partida acabou. Voltando ao menu...";
  enemyOverlay.classList.remove('hidden');

  setTimeout(() => showScreen(mainPage), 5000);
});

socket.on('error', (message) => alert(message));

function updateTurnUI(turnPlayerId: string) {
  myTurn = turnPlayerId === socket.id;

  if (myTurn) {
    gameStatus.innerText = "SUA VEZ DE ATIRAR!";
    gameInstruction.innerText = "Clique no mar inimigo para lançar a bomba.";
    enemyOverlay.classList.add('hidden');
  } else {
    gameStatus.innerText = "VEZ DO INIMIGO";
    gameInstruction.innerText = "Aguarde o oponente fazer a jogada dele...";
    enemyOverlay.classList.remove('hidden');
  }
}

function showScreen(activeScreen: HTMLElement) {
  [mainPage, viewCreateRoom, viewEnterRoom, viewGame].forEach(t => t.classList.add('hidden'));
  activeScreen.classList.remove('hidden');

  if (activeScreen === viewGame) {
    appContainer.classList.remove('max-w-md');
    appContainer.classList.add('max-w-4xl');
  } else {
    appContainer.classList.remove('max-w-4xl');
    appContainer.classList.add('max-w-md');
  }
}

btnCreateRoom.addEventListener('click', () => {
  currentRoom = Math.random().toString(36).substring(2, 7).toUpperCase();
  generatedCodeText.innerText = currentRoom;
  socket.emit('create_room', { room: currentRoom });
  showScreen(viewCreateRoom);
});

btnEnterRoom.addEventListener('click', () => {
  codeInput.value = "";
  showScreen(viewEnterRoom);
});

btnEnterGame.addEventListener('click', () => {
  currentRoom = codeInput.value.trim().toUpperCase();
  if (currentRoom.length === 5) socket.emit('enter_room', { room: currentRoom });
});

btnExitCreated.addEventListener('click', () => {
  if (currentRoom) socket.emit('exit_room', { room: currentRoom });
  showScreen(mainPage);
});

btnExitEnter.addEventListener('click', () => showScreen(mainPage));

btnReady.addEventListener('click', () => {
  socket.emit('player_ready', { room: currentRoom, ships: myShips });
  gameStatus.innerText = "Aguardando Oponente...";
  gameInstruction.innerText = "Esperando o inimigo terminar a estratégia dele.";
  btnReady.classList.add('hidden');
});
