# VEYLMOURN

**A 3-floor abandoned hospital & Victorian asylum hiding a dark supernatural secret.**

VEYLMOURN is a 1–4 player online co-op 3D survival horror escape game built with **Three.js**, **Node.js**, **Express**, and **Socket.IO**.

---

## Key Features

### 1. 3-Floor Abandoned Hospital & Working Elevator
- **15 Distinct Rooms across 3 Floors** (5 rooms per floor + cyan-lit central corridors):
  - **Floor 1**: Reception & Waiting, Cafeteria, Kitchen & Pantry, Security & Lockers, Boiler Room
  - **Floor 2**: Operating Theater, Patient Ward, Pharmacy & Lab, X-Ray & Radiology, Doctor's Office
  - **Floor 3**: Morgue & Autopsy, Padded Isolation Cell, Records Archive, Asylum Chapel, Director's Suite
- **Working 3-Floor Elevator**: Call the elevator on any floor (`E`) and select Floor 1, 2, or 3 from the interior panel.
- **High-Poly & Abandoned Hospital Props**: Hinged doors (`clinical`, `industrial`, `victorian`, and chained `gate`), multi-bulb surgical lamps, tubular hospital beds, wheelchairs, scrub sinks, rolling medical carts, 4-drawer filing cabinets, swivel chairs, blood-splatter decals, and flickering fluorescent lights.
- **Interactive Room Light Switches**: Visible wall switches inside every room next to the door (`E` to toggle ON/OFF).

### 2. Procedurally Randomized Mission System: *The Three Cursed Keys*
Every match uses a **server-side Mulberry32 seeded PRNG** to select and validate a fresh combination of **3 missions** from **18 templates** (6 per category):
1. **Key of Whispers (W1–W6)**: *The Forgotten Diary*, *The Silent Piano*, *The Family Portraits*, *The Broken Clock*, *The Library Cipher*, *The Voices in the Walls*.
2. **Key of Shadows (S1–S6)**: *The Dark Generator*, *The Mirror Passage*, *The Lightless Hallway*, *The Hidden Basement*, *The Candle Ritual*, *The Watcher's Path*.
3. **Key of Souls (C1–C6)**: *The Twin Levers*, *The Spirit Seance*, *The Cursed Statues*, *The Soul Transfer*, *The Bell of the Dead*, *The Final Confession*.

- **Drawers & Supply Boxes**: Items spawn inside 3D drawers and supply crates (`E` to view inside with 3D object thumbnails and take items; containers stay in the room after looting).
- **Among Us-Style Tactile Task Panels**: Keypad, lit sequence buttons, flip-ON power switches, hold-to-channel scanner bar, vertical draggable lever, and culprit accusation cards.
- **Chained Main Gate**: All 3 Cursed Keys are required to break the 3 gate seals on Floor 1 and escape.

### 3. Ghost AI, Hiding & Survival
- **Delayed, Slow, Room-Probing Entity**: Appears after 2 minutes, alternates between manifested and vanished phases across rooms and hallways, and is physically blocked by closed doors.
- **Metal Lockers**: Press `E` at any locker to hide inside and peek out through the eye-level louvered vent slats.
- **Health & Revival**: Teammates can revive incapacitated players (`E` for 4s).
- **Flashlight**: Press `F` to toggle; slowly recharges when turned off.

### 4. 3D Avatar Creator, Inventory Page & Mission Journal
- **3D Avatar Creator**: Customize skin tone, hair style & color, outfit, pants, and accessories with a live 3D WebGL preview, synced to all players in multiplayer.
- **Inventory Page (`I`)**: View all carried supplies, mission items, and Cursed Keys with rendered 3D object thumbnails.
- **Haunted Mission Journal (`J`)**: View the match seed, key status, discovered clues, and `[ ]` / `[✓]` objectives.
- **Progressive Hints (`H`)**: 3-level hint system matched to the current randomized seed.

---

## Controls

| Key | Action |
| :--- | :--- |
| `W A S D` | Move |
| `SHIFT` | Sprint |
| `CTRL` | Crouch |
| `SPACE` | Jump |
| `E` | Interact (Doors, Elevator, Lockers, Drawers/Boxes, Light Switches, Mission Reliquaries, Revive) |
| `F` | Toggle Flashlight (recharges slowly when OFF) |
| `I` | Open / Close Inventory Page (with 3D item images) |
| `J` | Open / Close Haunted Mission Journal |
| `H` | Request Progressive Hint |
| `1–4` / `TAB` | Use or Drop Utility Item |
| `T` | In-game Text Chat |
| `V` | Toggle Proximity Voice Chat (WebRTC) |
| `ESC` | Close Modal / Pause Menu |

---

## Project Structure

```text
Veylmourn/
├── client/
│   ├── index.html
│   └── src/
│       ├── audio/AudioManager.js
│       ├── entities/
│       │   ├── AvatarBuilder.js
│       │   ├── GhostEntity.js
│       │   └── RemotePlayer.js
│       ├── networking/
│       │   ├── NetworkClient.js
│       │   └── VoiceChat.js
│       ├── player/FirstPersonController.js
│       ├── ui/
│       │   ├── HUD.js
│       │   ├── ItemIconRenderer.js
│       │   ├── MenuUI.js
│       │   └── Minimap.js
│       ├── world/
│       │   ├── AbandonedHospitalProps.js
│       │   ├── HighPolyModels.js
│       │   ├── HospitalRooms.js
│       │   ├── MansionBuilder.js
│       │   └── ProceduralTextures.js
│       ├── main.js
│       └── styles.css
├── docs/
│   └── ARCHITECTURE.md
├── server/
│   ├── ghost/GhostAI.js
│   ├── missions/
│   │   ├── MissionGenerator.js
│   │   └── MissionManager.js
│   ├── puzzles/PuzzleManager.js
│   ├── rooms/RoomManager.js
│   ├── security/validation.js
│   └── index.js
├── shared/
│   ├── constants.js
│   ├── mansionLayout.js
│   └── missionRegistry.js
├── tests/
│   ├── missions.test.js
│   └── multiplayer.test.js
├── package.json
└── vite.config.js
```

---

## Local Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Build the client bundle
npm run build

# 3. Run automated tests (includes 1,050-seed mission validation)
npm test

# 4. Start the multiplayer server
npm start
```

Open `http://localhost:3000` in your browser to play.
