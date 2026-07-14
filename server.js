import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { POWER_UP_REGISTRY } from './public/js/config/GameRuntimeConfig.js';
const startPort = Number(process.env.PORT) || 3000;
const root = process.cwd();
const publicRoot = join(root, 'public');
const websocketGuid = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// shared timing so the three modes can never drift apart
const lobbyTimingDefaults = {
  waitMs: 20000,
  countdownMs: 10000,
  restartMs: 15000,
  startingLives: 3
};

const lobbyConfigs = {
  multiplayer: { ...lobbyTimingDefaults, minPlayers: 2, maxPlayers: 4 },
  team: { ...lobbyTimingDefaults, minPlayers: 1, maxPlayers: 2 },
  '2v2': { ...lobbyTimingDefaults, minPlayers: 4, maxPlayers: 4 }
};

const clients = new Map();
const lobby = {
  openedAt: 0,
  countdownStartedAt: 0,
  mode: 'multiplayer',
  started: false,
  gameSeed: '',
  gameStageIndex: 0,
  stageStartedAt: 0,
  restartAt: 0,
  stageWins: {}
};
let lobbyTicker = null;
let matchRestartTimer = null;

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav'
};

function resolveFile(urlPath) {
  const cleanPath = normalize(decodeURIComponent(urlPath.split('?')[0]));

  if (cleanPath === '/' || cleanPath === '\\') {
    return join(root, 'index.html');
  }

  return join(publicRoot, cleanPath);
}

function createStaticServer() {
  const server = createServer((request, response) => {
    const filePath = resolveFile(request.url || '/');

    if (
      !filePath.startsWith(root) ||
      !existsSync(filePath) ||
      !statSync(filePath).isFile()
    ) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    response.writeHead(200, {
      'Content-Type':
        contentTypes[extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });

    createReadStream(filePath).pipe(response);
  });

  server.on('upgrade', handleWebSocketUpgrade);
  return server;
}

function handleWebSocketUpgrade(request, socket) {
  if ((request.url || '').split('?')[0] !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  const key = request.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

  const accept = createHash('sha1')
    .update(`${key}${websocketGuid}`)
    .digest('base64');

  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '',
    ''
  ].join('\r\n'));

  const client = {
    id: randomUUID(),
    socket,
    nickname: '',
    mode: '',
    joined: false,
    playerState: null,
    buffer: Buffer.alloc(0)
  };

  clients.set(socket, client);
  sendToClient(client, {
    type: 'welcome',
    id: client.id,
    minPlayers: getLobbyConfig().minPlayers,
    maxPlayers: getLobbyConfig().maxPlayers,
    mode: lobby.mode
  });

  socket.on('data', (chunk) => handleSocketData(client, chunk));
  socket.on('close', () => removeClient(client));
  socket.on('end', () => removeClient(client));
  socket.on('error', () => removeClient(client));
}

function handleSocketData(client, chunk) {
  client.buffer = Buffer.concat([client.buffer, chunk]);

  while (client.buffer.length > 0) {
    const frame = readFrame(client.buffer);
    if (!frame) {
      return;
    }

    client.buffer = frame.remaining;

    if (frame.opcode === 8) {
      client.socket.end();
      removeClient(client);
      return;
    }

    if (frame.opcode !== 1) {
      continue;
    }

    try {
      handleClientMessage(client, JSON.parse(frame.payload));
    }
    catch {
      sendToClient(client, { type: 'error', message: 'Bad message' });
    }
  }
}

function readFrame(buffer) {
  if (buffer.length < 2) {
    return null;
  }

  const opcode = buffer[0] & 0x0f;
  const isMasked = (buffer[1] & 0x80) !== 0;
  let payloadLength = buffer[1] & 0x7f;
  let offset = 2;

  if (payloadLength === 126) {
    if (buffer.length < offset + 2) {
      return null;
    }
    payloadLength = buffer.readUInt16BE(offset);
    offset += 2;
  }
  else if (payloadLength === 127) {
    if (buffer.length < offset + 8) {
      return null;
    }
    const bigLength = buffer.readBigUInt64BE(offset);
    if (bigLength > BigInt(Number.MAX_SAFE_INTEGER)) {
      return null;
    }
    payloadLength = Number(bigLength);
    offset += 8;
  }

  let mask;
  if (isMasked) {
    if (buffer.length < offset + 4) {
      return null;
    }
    mask = buffer.subarray(offset, offset + 4);
    offset += 4;
  }

  if (buffer.length < offset + payloadLength) {
    return null;
  }

  const payload = Buffer.from(buffer.subarray(offset, offset + payloadLength));
  if (mask) {
    for (let index = 0; index < payload.length; index++) {
      payload[index] ^= mask[index % 4];
    }
  }

  return {
    opcode,
    payload: payload.toString('utf8'),
    remaining: buffer.subarray(offset + payloadLength)
  };
}

function handleClientMessage(client, message) {
  if (message.type === 'join') {
    joinLobby(client, message.nickname, message.mode);
    return;
  }

  if (!client.joined) {
    sendToClient(client, { type: 'error', message: 'Join first' });
    return;
  }

  if (message.type === 'chat') {
    const now = Date.now();
    // light flood guard: at most ~3 chat messages per second per client
    if (now - (client.lastChatAt || 0) < 350) {
      return;
    }
    client.lastChatAt = now;
    const text = cleanMessage(message.text);
    if (text) {
      broadcast({
        type: 'chat',
        id: client.id,
        nickname: client.nickname,
        text,
        at: Date.now()
      });
    }
    return;
  }

  if (message.type === 'playerState') {
    const state = cleanPlayerState(message);
    client.playerState = state;
    broadcast({
      type: 'playerState',
      id: client.id,
      nickname: client.nickname,
      ...state
    });
    scheduleRestartIfAllPlayersOut();
    return;
  }

  if (message.type === 'mapUpdate') {
    broadcast({
      type: 'mapUpdate',
      id: client.id,
      nickname: client.nickname,
      ...cleanMapUpdate(message)
    });
    return;
  }

  if (message.type === 'bombPlace') {
    const bomb = cleanBombPlace(message);
    if (bomb) {
      broadcast({
        type: 'bombPlace',
        id: randomUUID(),
        ownerId: client.id,
        nickname: client.nickname,
        placedAt: Date.now(),
        ...bomb
      });
    }
    return;
  }

  if (message.type === 'bombDetonate') {
    const bombId = typeof message.id === 'string' ? message.id : '';
    if (bombId) {
      broadcast({
        type: 'bombDetonate',
        ownerId: client.id,
        stageIndex: Math.max(0, Math.trunc(Number(message.stageIndex)) || 0),
        id: bombId
      });
    }
    return;
  }

  if (message.type === 'bombMove') {
    const bombId = typeof message.id === 'string' ? message.id : '';
    const col = Math.trunc(Number(message.col));
    const row = Math.trunc(Number(message.row));
    if (bombId && Number.isFinite(col) && Number.isFinite(row)) {
      broadcast({
        type: 'bombMove',
        ownerId: client.id,
        stageIndex: Math.max(0, Math.trunc(Number(message.stageIndex)) || 0),
        id: bombId,
        col,
        row
      });
    }
    return;
  }

  if (message.type === 'playerHit') {
    const hit = cleanPlayerHit(message);
    if (hit) {
      broadcast({
        type: 'playerHit',
        hitId: randomUUID(),
        ownerId: client.id,
        nickname: client.nickname,
        ...hit
      });
    }
    return;
  }

  if (message.type === 'enemyState') {
    broadcast({
      type: 'enemyState',
      id: client.id,
      nickname: client.nickname,
      stageIndex: Math.max(0, Math.trunc(Number(message.stageIndex)) || 0),
      enemies: Array.isArray(message.enemies)
        ? message.enemies.map(cleanEnemyState).filter(Boolean).slice(0, 12)
        : []
    });
    return;
  }

  if (message.type === 'stageAdvance') {
    advanceStage(client, message);
    return;
  }

  if (message.type === 'playerOut') {
    client.playerState = {
      ...(client.playerState ?? {}),
      lives: 0,
      out: true
    };
    broadcast({
      type: 'playerState',
      id: client.id,
      nickname: client.nickname,
      lives: 0,
      out: true
    });
    broadcastSystem(`${client.nickname} is out`);
    scheduleRestartIfAllPlayersOut();
  }
}

function joinLobby(client, rawNickname, rawMode) {
  if (client.joined) {
    return;
  }

  if (lobby.started) {
    sendToClient(client, { type: 'error', message: 'Game already started' });
    client.socket.end();
    return;
  }

  const requestedMode = cleanGameMode(rawMode);
  const currentPlayers = getJoinedClients();
  if (currentPlayers.length === 0) {
    lobby.mode = requestedMode;
  }
  else if (requestedMode !== lobby.mode) {
    sendToClient(client, { type: 'error', message: `Lobby is for ${getModeLabel(lobby.mode)}` });
    client.socket.end();
    return;
  }

  const config = getLobbyConfig();
  if (currentPlayers.length >= config.maxPlayers) {
    sendToClient(client, { type: 'error', message: 'Lobby is full' });
    client.socket.end();
    return;
  }

  client.nickname = makeUniqueNickname(cleanNickname(rawNickname));
  client.mode = lobby.mode;
  client.joined = true;

  broadcastSystem(`${client.nickname} joined`);
  evaluateLobby();
  broadcastLobby();
  startLobbyTicker();
}

function removeClient(client) {
  if (!clients.has(client.socket)) {
    return;
  }

  clients.delete(client.socket);
  if (client.joined) {
    broadcast({
      type: 'playerLeft',
      id: client.id
    });
    broadcastSystem(`${client.nickname} left`);
  }

  if (getJoinedClients().length === 0) {
    lobby.openedAt = 0;
    lobby.countdownStartedAt = 0;
    lobby.mode = 'multiplayer';
    lobby.started = false;
    lobby.gameSeed = '';
    lobby.gameStageIndex = 0;
    lobby.stageStartedAt = 0;
    lobby.restartAt = 0;
    lobby.stageWins = {};
    clearMatchRestartTimer();
    stopLobbyTicker();
    return;
  }

  evaluateLobby();
  broadcastLobby();
}

function evaluateLobby() {
  if (lobby.started) {
    return;
  }

  const config = getLobbyConfig();
  const count = getJoinedClients().length;
  if (count < config.minPlayers) {
    lobby.openedAt = 0;
    lobby.countdownStartedAt = 0;
    return;
  }

  const now = Date.now();
  if (!lobby.openedAt) {
    lobby.openedAt = now;
  }

  const waitExpired = lobby.openedAt && now - lobby.openedAt >= config.waitMs;
  if (!lobby.countdownStartedAt && (count >= config.maxPlayers || waitExpired)) {
    lobby.countdownStartedAt = now;
  }

  if (lobby.countdownStartedAt && now - lobby.countdownStartedAt >= config.countdownMs) {
    startMatch(now);
  }
}

function startMatch(now = Date.now()) {
  const config = getLobbyConfig();
  clearMatchRestartTimer();
  lobby.started = true;
  lobby.gameSeed = randomUUID();
  lobby.gameStageIndex = 0;
  lobby.stageStartedAt = now;
  lobby.restartAt = 0;
  lobby.stageWins = {};

  for (const client of getJoinedClients()) {
    client.playerState = {
      ...(client.playerState ?? {}),
      lives: config.startingLives,
      out: false
    };
  }

  broadcast({
    type: 'start',
    players: getPlayerList(),
    lives: config.startingLives,
    seed: lobby.gameSeed,
    mode: lobby.mode,
    minPlayers: config.minPlayers,
    maxPlayers: config.maxPlayers,
    stageIndex: lobby.gameStageIndex,
    stageStartedAt: lobby.stageStartedAt
  });
}

function scheduleRestartIfAllPlayersOut() {
  const config = getLobbyConfig();
  if (!lobby.started || lobby.restartAt) {
    return;
  }

  const players = getJoinedClients();
  if (players.length < config.minPlayers) {
    return;
  }

  const allOut = players.every((client) => (
    client.playerState?.out || client.playerState?.lives <= 0
  ));
  if (!allOut) {
    return;
  }

  lobby.restartAt = Date.now() + config.restartMs;
  broadcast({
    type: 'matchOver',
    players: getPlayerList(),
    mode: lobby.mode,
    minPlayers: config.minPlayers,
    maxPlayers: config.maxPlayers,
    restartAt: lobby.restartAt,
    delayMs: config.restartMs
  });
  broadcastSystem(`All players are out. Restarting in ${Math.ceil(config.restartMs / 1000)} seconds`);

  clearMatchRestartTimer();
  matchRestartTimer = setTimeout(restartAfterMatchOver, config.restartMs);
}

function restartAfterMatchOver() {
  matchRestartTimer = null;
  if (!lobby.restartAt) {
    return;
  }

  lobby.restartAt = 0;
  if (getJoinedClients().length >= getLobbyConfig().minPlayers) {
    startMatch(Date.now());
    return;
  }

  lobby.started = false;
  lobby.openedAt = getJoinedClients().length > 0 ? Date.now() : 0;
  lobby.countdownStartedAt = 0;
  lobby.gameSeed = '';
  lobby.gameStageIndex = 0;
  lobby.stageStartedAt = 0;
  broadcastLobby();
  startLobbyTicker();
}

function clearMatchRestartTimer() {
  if (matchRestartTimer) {
    clearTimeout(matchRestartTimer);
    matchRestartTimer = null;
  }
}

function startLobbyTicker() {
  if (lobbyTicker) {
    return;
  }

  lobbyTicker = setInterval(() => {
    evaluateLobby();
    broadcastLobby();
    if (getJoinedClients().length === 0) {
      stopLobbyTicker();
    }
  }, 500);
}

function stopLobbyTicker() {
  if (!lobbyTicker) {
    return;
  }
  clearInterval(lobbyTicker);
  lobbyTicker = null;
}

function getLobbySnapshot() {
  const config = getLobbyConfig();
  const now = Date.now();
  const waitElapsed = lobby.openedAt
    ? Math.min(
        Math.ceil(config.waitMs / 1000),
        Math.floor((now - lobby.openedAt) / 1000) + 1
      )
    : 1;
  const waitRemaining = lobby.openedAt
    ? Math.max(0, Math.ceil((config.waitMs - (now - lobby.openedAt)) / 1000))
    : Math.ceil(config.waitMs / 1000);
  const countdownRemaining = lobby.countdownStartedAt
    ? Math.max(0, Math.ceil((config.countdownMs - (now - lobby.countdownStartedAt)) / 1000))
    : null;

  return {
    type: 'lobby',
    players: getPlayerList(),
    mode: lobby.mode,
    minPlayers: config.minPlayers,
    maxPlayers: config.maxPlayers,
    waitElapsed,
    waitRemaining,
    countdownRemaining,
    started: lobby.started,
    stageIndex: lobby.gameStageIndex,
    stageStartedAt: lobby.stageStartedAt
  };
}

function getJoinedClients() {
  return [...clients.values()].filter((client) => client.joined);
}

function getLobbyConfig() {
  return lobbyConfigs[lobby.mode] ?? lobbyConfigs.multiplayer;
}

function cleanGameMode(mode) {
  if (mode === 'team' || mode === '2v2') {
    return mode;
  }
  return 'multiplayer';
}

function getModeLabel(mode) {
  if (mode === 'team') {
    return 'TEAM';
  }
  if (mode === '2v2') {
    return '2 VS 2';
  }
  return 'MULTIPLAYER';
}

function getPlayerList() {
  const config = getLobbyConfig();
  return getJoinedClients().map((client, index) => ({
    id: client.id,
    nickname: client.nickname,
    spawnIndex: index,
    teamIndex: getTeamIndexForPlayerIndex(index),
    lives: client.playerState?.lives ?? config.startingLives
  }));
}

function getTeamIndexForPlayerIndex(index) {
  if (lobby.mode !== '2v2') {
    return null;
  }
  return index < 2 ? 0 : 1;
}

function getTeamPlayersForClient(client) {
  if (lobby.mode !== '2v2') {
    return [];
  }
  const players = getJoinedClients();
  const playerIndex = players.findIndex((joinedClient) => joinedClient.id === client.id);
  const teamIndex = getTeamIndexForPlayerIndex(playerIndex);
  return players.filter((_, index) => getTeamIndexForPlayerIndex(index) === teamIndex);
}

function makeUniqueNickname(nickname) {
  const used = new Set(getJoinedClients().map((client) => client.nickname.toLowerCase()));
  if (!used.has(nickname.toLowerCase())) {
    return nickname;
  }

  let suffix = 2;
  while (used.has(`${nickname}${suffix}`.toLowerCase())) {
    suffix++;
  }
  return `${nickname}${suffix}`;
}

function cleanNickname(nickname) {
  const cleaned = String(nickname || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned || `Player${getJoinedClients().length + 1}`;
}

function cleanMessage(message) {
  return String(message || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function advanceStage(client, message) {
  if (!lobby.started) {
    return;
  }

  const maxStages = Math.max(1, Math.trunc(Number(message.maxStages)) || 1);
  const requestedStage = Math.trunc(Number(message.stageIndex));
  const expectedStage = lobby.gameStageIndex + 1;
  const complete = requestedStage >= maxStages;

  if (requestedStage !== expectedStage) {
    return;
  }

  lobby.gameStageIndex = Math.min(expectedStage, maxStages);
  lobby.stageStartedAt = Date.now();
  lobby.stageWins[client.id] = (lobby.stageWins[client.id] || 0) + 1;

  // every stage is an independent round: refill lives and clear the out
  // flag for everyone so the new stage starts with a full respawn
  if (!complete) {
    const config = getLobbyConfig();
    for (const joinedClient of getJoinedClients()) {
      joinedClient.playerState = {
        ...(joinedClient.playerState ?? {}),
        lives: config.startingLives,
        out: false
      };
    }
  }

  const clearedStage = Math.max(1, Math.trunc(Number(message.clearedStage)) || expectedStage);
  const results = complete ? buildMatchResults() : null;
  const stageWinners = lobby.mode === 'team'
    ? getJoinedClients().map((joinedClient) => joinedClient.nickname)
    : lobby.mode === '2v2'
      ? getTeamPlayersForClient(client).map((joinedClient) => joinedClient.nickname)
      : [client.nickname];
  const syncMessage = {
    type: 'stageSync',
    stageIndex: lobby.gameStageIndex,
    stageStartedAt: lobby.stageStartedAt,
    winner: client.nickname,
    winnerTeam: lobby.mode === '2v2'
      ? getTeamIndexForPlayerIndex(getJoinedClients().findIndex((joinedClient) => joinedClient.id === client.id))
      : null,
    winners: results ? results.winners : stageWinners,
    clearedStage,
    complete,
    results
  };

  broadcast(syncMessage);
}

// one point per cleared stage: most points wins the match, total score breaks
// ties, and a remaining tie keeps every tied entry as a winner
function pickWinners(entries) {
  const topWins = Math.max(...entries.map((entry) => entry.stageWins));
  const byWins = entries.filter((entry) => entry.stageWins === topWins);
  if (byWins.length <= 1) {
    return byWins;
  }
  const topScore = Math.max(...byWins.map((entry) => entry.score));
  return byWins.filter((entry) => entry.score === topScore);
}

function buildMatchResults() {
  const players = getJoinedClients().map((client, index) => ({
    id: client.id,
    nickname: client.nickname,
    teamIndex: getTeamIndexForPlayerIndex(index),
    stageWins: lobby.stageWins[client.id] || 0,
    score: client.playerState?.score || 0
  }));

  if (lobby.mode === '2v2') {
    const teams = [0, 1].map((teamIndex) => {
      const members = players.filter((player) => player.teamIndex === teamIndex);
      return {
        teamIndex,
        label: `TEAM ${teamIndex + 1}`,
        stageWins: members.reduce((sum, player) => sum + player.stageWins, 0),
        score: members.reduce((sum, player) => sum + player.score, 0),
        players: members.map((player) => player.nickname)
      };
    });
    const winningTeams = pickWinners(teams);
    return {
      mode: lobby.mode,
      players,
      teams,
      winnerTeams: winningTeams.map((team) => team.teamIndex),
      winners: winningTeams.flatMap((team) => team.players)
    };
  }

  if (lobby.mode === 'team') {
    return {
      mode: lobby.mode,
      players,
      winners: players.map((player) => player.nickname)
    };
  }

  return {
    mode: lobby.mode,
    players,
    winners: pickWinners(players).map((player) => player.nickname)
  };
}

function cleanPlayerState(message) {
  const config = getLobbyConfig();
  return {
    x: cleanNumber(message.x),
    y: cleanNumber(message.y),
    direction: cleanDirection(message.direction),
    moving: Boolean(message.moving),
    lives: Math.max(0, Math.min(9, Number(message.lives) || 0)),
    score: Math.max(0, Math.min(9999999, Math.trunc(Number(message.score)) || 0)),
    ghost: Boolean(message.ghost),
    ghostMs: Math.max(0, Math.min(120000, Math.round(Number(message.ghostMs) || 0))),
    out: Boolean(message.out),
    at: Date.now()
  };
}

function cleanMapUpdate(message) {
  return {
    stageIndex: Math.max(0, Math.trunc(Number(message.stageIndex)) || 0),
    destroyedWalls: Array.isArray(message.destroyedWalls)
      ? message.destroyedWalls.filter(isCellKey).slice(0, 30)
      : [],
    doorVisible: Boolean(message.doorVisible),
    powerUps: Array.isArray(message.powerUps)
      ? message.powerUps.map(cleanPowerUp).filter(Boolean).slice(0, 30)
      : [],
    removedPowerUps: Array.isArray(message.removedPowerUps)
      ? message.removedPowerUps.map(cleanCell).filter(Boolean).slice(0, 30)
      : []
  };
}

function cleanBombPlace(message) {
  const cell = cleanCell(message);
  if (!cell) {
    return null;
  }
  return {
    ...cell,
    stageIndex: Math.max(0, Math.trunc(Number(message.stageIndex)) || 0),
    fuseMs: Math.max(600, Math.min(5000, Math.trunc(Number(message.fuseMs)) || 2000)),
    flameLength: Math.max(1, Math.min(25, Math.trunc(Number(message.flameLength)) || 1))
  };
}

function cleanPlayerHit(message) {
  const targetId = String(message.targetId || '');
  if (!targetId || !getJoinedClients().some((client) => client.id === targetId)) {
    return null;
  }
  return {
    stageIndex: Math.max(0, Math.trunc(Number(message.stageIndex)) || 0),
    targetId,
    bombId: String(message.bombId || '').slice(0, 80)
  };
}

function cleanEnemyState(enemy) {
  const x = cleanNumber(enemy?.x);
  const y = cleanNumber(enemy?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return {
    x,
    y,
    col: Math.max(0, Math.trunc(Number(enemy?.col)) || 0),
    row: Math.max(0, Math.trunc(Number(enemy?.row)) || 0),
    targetCol: Math.max(0, Math.trunc(Number(enemy?.targetCol)) || 0),
    targetRow: Math.max(0, Math.trunc(Number(enemy?.targetRow)) || 0),
    direction: cleanDirection(enemy?.direction),
    moving: Boolean(enemy?.moving)
  };
}

function cleanPowerUp(powerUp) {
  const col = Math.trunc(Number(powerUp?.col));
  const row = Math.trunc(Number(powerUp?.row));
  const type = String(powerUp?.type || '');
  if (!Number.isFinite(col) || !Number.isFinite(row) || !(type in POWER_UP_REGISTRY)){
    return null;
  }
  return { col, row, type };
}

function cleanCell(cell) {
  const col = Math.trunc(Number(cell?.col));
  const row = Math.trunc(Number(cell?.row));
  if (!Number.isFinite(col) || !Number.isFinite(row)) {
    return null;
  }
  return { col, row };
}

function isCellKey(value) {
  return /^\d+,\d+$/.test(String(value));
}

function cleanNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return 0;
  }
  return Math.round(number * 10) / 10;
}

function cleanDirection(direction) {
  return ['up', 'down', 'left', 'right'].includes(direction) ? direction : 'down';
}

function broadcastLobby() {
  broadcast(getLobbySnapshot());
}

function broadcastSystem(text) {
  broadcast({
    type: 'chat',
    nickname: 'SYSTEM',
    text,
    system: true,
    at: Date.now()
  });
}

function broadcast(message) {
  for (const client of getJoinedClients()) {
    sendToClient(client, message);
  }
}

function sendToClient(client, message) {
  if (!client.socket.writable || client.socket.destroyed) {
    return;
  }

  const payload = Buffer.from(JSON.stringify(message), 'utf8');
  const header = createFrameHeader(payload.length);
  client.socket.write(Buffer.concat([header, payload]));
}

function createFrameHeader(payloadLength) {
  if (payloadLength < 126) {
    return Buffer.from([0x81, payloadLength]);
  }

  if (payloadLength < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payloadLength, 2);
    return header;
  }

  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payloadLength), 2);
  return header;
}

function listen(port) {
  const server = createStaticServer();

  server
    .once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        listen(port + 1);
        return;
      }

      throw error;
    })
    .listen(port, () => {
      console.log(`Bomberman is running at http://localhost:${port}`);
    });
}

listen(startPort);
