# 🎨 CHUKKAL (Dots & Boxes) - Local WiFi Multiplayer Game

**Chukkal** (named after the Telugu word for "dots") is a premium, responsive local WiFi multiplayer game. It allows players on the same network (e.g., connected to the same home or office WiFi) to create lobbies, select custom grid sizes, and play the classic **Dots and Boxes** game from their smartphones, tablets, or computers.

---

## 🚀 How to Play (Step-by-Step)

### Step 1: Start the Server (The Host)
The player hosting the game should open a terminal in the project directory and run:
```bash
npm start
```
Upon starting, the server automatically scans your network adapters and displays connection links. For example:
```
==================================================
  🎨 CHUKKAL (Dots & Boxes) - LOCAL WIFI GAME  
==================================================
 Server started on port: 3000

 Players on the same WiFi network can join by opening:
   👉 http://192.168.1.100:3000
   👉 http://localhost:3000 (this device)
==================================================
```

### Step 2: Join the Lobby
1. **Lobby Host:** Click **Create Room** on the main page. You will get a 4-letter **Room Code** (e.g., `ABCD`).
2. **Other Players:** 
   * Connect your smartphones or computers to the **same WiFi network** as the host.
   * Open the URL displayed by the host's server in your browser (e.g. `http://192.168.1.100:3000`).
   * Enter your nickname, choose a color, type in the **Room Code**, and click **Join Room**.

### Step 3: Start the Game
* The host can select the board size (from `2x2` up to `8x8` boxes) using the slider in the lobby.
* Once at least 2 players (up to 4) have joined, the host clicks **Start Game**.

---

## 📜 Game Rules

1. **Draw a Line:** On your turn, tap or click an empty space between two dots to draw a line. You can only draw lines **horizontally** or **vertically** of length 1.
2. **Enclose a Box:** If you draw a line that completes the fourth side of a $1 \times 1$ box, that box is captured!
   * The box will be **filled with your color** and marked with your **name initial**.
   * You get **1 point** for each box captured.
3. **Extra Turn:** When you capture a box, **you get an extra turn** to draw another line. If that line completes another box, you get another turn, and so on!
4. **Winning:** The game ends when all boxes are captured. The player with the highest score wins!

---

## 🌟 Premium Features
* **Web Audio Sound Effects:** Real-time retro synth tones synthesized in the browser using the **Web Audio API** (perfect for offline WiFi networks!).
* **Responsive Styling:** Mobile-first design utilizing relative positioning and touch-friendly hitboxes.
* **Custom Color Selector:** Preset gradient colors and a custom HTML5 color picker.
* **Confetti Engine:** Custom canvas-based confetti particle system that fires upon victory.
* **Supports 2-4 Players:** Play duals or multi-player games.
