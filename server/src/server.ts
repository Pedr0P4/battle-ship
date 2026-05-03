import { Server, Socket } from "socket.io";

const io = new Server(3000, { cors: { origin: "*" } });

interface Coordinate {
  row: number;
  col: number;
  hit: boolean;
}

interface GameRoom {
  player1: string;
  player2: string | null;
  status: "waiting" | "setup" | "playing" | "finished";
  boardP1: Coordinate[];
  boardP2: Coordinate[];
  p1Ready: boolean;
  p2Ready: boolean;
  turn: string | null;
}

const activeMatches = new Map<string, GameRoom>();

io.on("connection", (socket: Socket) => {
  console.log(`[CONNECT] Player: ${socket.id}`);

  socket.on("create_room", (data: { room: string }) => {
    socket.join(data.room);
    activeMatches.set(data.room, {
      player1: socket.id,
      player2: null,
      status: "waiting",
      boardP1: [],
      boardP2: [],
      p1Ready: false,
      p2Ready: false,
      turn: null,
    });
  });

  socket.on("enter_room", (data: { room: string }) => {
    const room = activeMatches.get(data.room);
    if (!room || room.status !== "waiting" || room.player2 !== null) {
      socket.emit("error", "Cannot join this room.");
      return;
    }

    socket.join(data.room);
    room.player2 = socket.id;
    room.status = "setup";

    io.to(data.room).emit("game_started", { room: data.room });
  });

  socket.on("player_ready", (data: { room: string, ships: {row: number, col: number}[] }) => {
    const room = activeMatches.get(data.room);
    if (!room) return;

    const fleet = data.ships.map(ship => ({ ...ship, hit: false }));

    if (socket.id === room.player1) {
      room.boardP1 = fleet;
      room.p1Ready = true;
      console.log(`Player 1 na sala ${data.room} confirmou frota!`);
    } else {
      room.boardP2 = fleet;
      room.p2Ready = true;
      console.log(`Player 2 na sala ${data.room} confirmou frota!`);
    }

    if (room.p1Ready && room.p2Ready) {
      room.status = "playing";
      room.turn = room.player1;

      console.log(`Tiroteio liberado na sala ${data.room}! Turno do: ${room.turn}`);
      io.to(data.room).emit("start_shooting", { turn: room.turn });
    }
  });

  socket.on("shoot", (data: { room: string, row: number, col: number }) => {
    const room = activeMatches.get(data.room);
    if (!room || room.status !== "playing" || room.turn !== socket.id) return;

    const isPlayer1Shooting = socket.id === room.player1;
    const targetBoard = isPlayer1Shooting ? room.boardP2 : room.boardP1;

    let isHit = false;
    for (const ship of targetBoard) {
      if (ship.row === data.row && ship.col === data.col) {
        ship.hit = true;
        isHit = true;
        break;
      }
    }

    io.to(data.room).emit("shot_result", {
      shooter: socket.id,
      row: data.row,
      col: data.col,
      hit: isHit
    });

    const allSunk = targetBoard.every(ship => ship.hit);

    if (allSunk) {
      room.status = "finished";
      io.to(data.room).emit("game_over", { winner: socket.id });
      activeMatches.delete(data.room);
      return;
    }

    room.turn = isPlayer1Shooting ? room.player2 : room.player1;
    io.to(data.room).emit("update_turn", { turn: room.turn });
  });

  socket.on("exit_room", (data: { room: string }) => {
    socket.leave(data.room);
    activeMatches.delete(data.room);
  });
  socket.on("disconnect", () => {
    for (const [roomCode, roomData] of activeMatches.entries()) {
      if (roomData.player1 === socket.id || roomData.player2 === socket.id) {
        io.to(roomCode).emit("error", "Your opponent disconnected.");
        activeMatches.delete(roomCode);
        break;
      }
    }
  });
});

console.log("Battleship Server is running on port 3000...");
