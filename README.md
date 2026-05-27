![gameimg](https://github.com/pr0mming/Bomberman-JS/assets/20020612/a1cf0725-91d7-4447-91c3-e93e2d23189a)

## Bomberman JS

A small simulator of the popular game Bomberman (NES). This little game was born as an inspiration to learn about the awesome universe of Web Game Development using [Phaser 3](https://phaser.io).

## Technologies :fire:

- Plain HTML
- Plain JavaScript (ES modules)
- A tiny Node.js static server (`server.js`)
- Static game assets
- No build step

## Requirements :clipboard:

- [Node.js](https://nodejs.org) (v16 or newer)
- [Git](https://git-scm.com)

## Run it locally :rocket:

1. **Clone the repository** (skip if you already have it):

   ```bash
   git clone <repository-url>
   cd bomberman-dom
   ```

2. **Install dependencies** (there are no external dependencies, but this is safe to run):

   ```bash
   npm install
   ```

3. **Start the game server:**

   ```bash
   npm start
   ```

   This runs `node server.js` and serves the game.

4. **Open the game** in your browser:

   ```
   http://localhost:3000
   ```

To stop the server, press `Ctrl + C` in the terminal.

## Controls :video_game:

- **Direction Keys:** Move the player
- **X Key:** Put a bomb
- **Space Bar:** Explode a bomb
- **S Key:** Save the game

## Commit and push your changes :arrow_up:

After making changes, save them to git and publish them to the remote:

1. **Check what changed:**

   ```bash
   git status
   ```

2. **Stage your changes** (all of them, or specific files):

   ```bash
   git add .
   # or stage a single file:
   git add path/to/file
   ```

3. **Commit with a clear message:**

   ```bash
   git commit -m "Describe what you changed"
   ```

4. **Push to the remote (`origin`, branch `main`):**

   ```bash
   git push origin main
   ```

To get the latest changes from the remote before you start working:

```bash
git pull origin main
```

## Demo :sunglasses:

- Simple demonstration on [YouTube](https://www.youtube.com/watch?v=W5vcOb7laG0)
- Or play it right [here](https://bomberman.pr0mming.dev)!

## References :books:

- [Phaser 3 Games Demo](https://labs.phaser.io/index.html?dir=games/&q=)
- [TiledMap Editor](https://www.mapeditor.org/)
