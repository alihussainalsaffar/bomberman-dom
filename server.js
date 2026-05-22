import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const startPort = Number(process.env.PORT) || 3000;
const root = process.cwd();
const publicRoot = join(root, 'public');
const websocketGuid = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const lobbyConfig = {
  minPlayers: 2,
  maxPlayers: 4,
  waitMs: 20000,
  countdownMs: 10000,
  startingLives: 3
};

const clients = new Map();
const lobby = {
  openedAt: 0,
  countdownStartedAt: 0,
  started: false
};
let lobbyTicker = null;

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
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
    joined: false,
    buffer: Buffer.alloc(0)
  };

  clients.set(socket, client);
  sendToClient(client, {
    type: 'welcome',
    id: client.id,
    minPlayers: lobbyConfig.minPlayers,
    maxPlayers: lobbyConfig.maxPlayers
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
    joinLobby(client, message.nickname);
    return;
  }

  if (!client.joined) {
    sendToClient(client, { type: 'error', message: 'Join first' });
    return;
  }

  if (message.type === 'chat') {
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

  if (message.type === 'playerOut') {
    broadcastSystem(`${client.nickname} is out`);
  }
}

function joinLobby(client, rawNickname) {
  if (client.joined) {
    return;
  }

  if (lobby.started) {
    sendToClient(client, { type: 'error', message: 'Game already started' });
    client.socket.end();
    return;
  }

  if (getJoinedClients().length >= lobbyConfig.maxPlayers) {
    sendToClient(client, { type: 'error', message: 'Lobby is full' });
    client.socket.end();
    return;
  }

  client.nickname = makeUniqueNickname(cleanNickname(rawNickname));
  client.joined = true;

  if (!lobby.openedAt) {
    lobby.openedAt = Date.now();
  }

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
    broadcastSystem(`${client.nickname} left`);
  }

  if (getJoinedClients().length === 0) {
    lobby.openedAt = 0;
    lobby.countdownStartedAt = 0;
    lobby.started = false;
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

  const count = getJoinedClients().length;
  if (count < lobbyConfig.minPlayers) {
    lobby.countdownStartedAt = 0;
    return;
  }

  const now = Date.now();
  const waitExpired = lobby.openedAt && now - lobby.openedAt >= lobbyConfig.waitMs;
  if (!lobby.countdownStartedAt && (count >= lobbyConfig.maxPlayers || waitExpired)) {
    lobby.countdownStartedAt = now;
  }

  if (lobby.countdownStartedAt && now - lobby.countdownStartedAt >= lobbyConfig.countdownMs) {
    lobby.started = true;
    broadcast({
      type: 'start',
      players: getPlayerList(),
      lives: lobbyConfig.startingLives
    });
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
  const now = Date.now();
  const waitRemaining = lobby.openedAt
    ? Math.max(0, Math.ceil((lobbyConfig.waitMs - (now - lobby.openedAt)) / 1000))
    : Math.ceil(lobbyConfig.waitMs / 1000);
  const countdownRemaining = lobby.countdownStartedAt
    ? Math.max(0, Math.ceil((lobbyConfig.countdownMs - (now - lobby.countdownStartedAt)) / 1000))
    : null;

  return {
    type: 'lobby',
    players: getPlayerList(),
    minPlayers: lobbyConfig.minPlayers,
    maxPlayers: lobbyConfig.maxPlayers,
    waitRemaining,
    countdownRemaining,
    started: lobby.started
  };
}

function getJoinedClients() {
  return [...clients.values()].filter((client) => client.joined);
}

function getPlayerList() {
  return getJoinedClients().map((client) => ({
    id: client.id,
    nickname: client.nickname,
    lives: lobbyConfig.startingLives
  }));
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
