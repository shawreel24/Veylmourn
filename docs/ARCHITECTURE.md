# VEYLMOURN — Architecture & Mission System Documentation

## 1. Multiplayer & Server Architecture

VEYLMOURN uses a **server-authoritative** Node.js + Express + Socket.IO backend (`server/index.js`, `server/rooms/RoomManager.js`) running a 20 Hz simulation tick (`GAME_CONFIG.TICK_RATE_MS = 50`).

- **Room Lifecycle**: Players create or join 6-character room codes (`create_room`, `join_room`), toggle ready (`toggle_ready`), and enter the match (`start_match`). Disconnected in-game players can reconnect using their `sessionToken`.
- **State Synchronization**: Every tick broadcasts `game_state` containing player positions/rotations, elevator state, room light states, door states, active ghost state, revivals, and `missionState`.
- **Security & Validation**: `server/security/validation.js` enforces rate limiting, input sanitization, and distance checks on doors, containers, mission stations, and revivals.

---

## 2. 3-Floor Hospital Layout & Elevator

Defined in `shared/mansionLayout.js`:
- **Floor 1 (`y = 0`)**: Reception & Waiting, Cafeteria, Kitchen & Pantry, Security & Lockers, Boiler Room, Central Corridor, Chained Main Gate.
- **Floor 2 (`y = 4.2`)**: Operating Theater, Patient Ward, Pharmacy & Lab, X-Ray & Radiology, Doctor's Office, Central Corridor.
- **Floor 3 (`y = 8.4`)**: Morgue & Autopsy, Padded Isolation, Records Archive, Asylum Chapel, Director's Suite, Central Corridor.
- **Elevator (`ELEVATOR`)**: Located at the north end of the central corridor (`x: -2..2, z: -10..-6.5`). Players summon it via `elevator_select` and ride smoothly between floors.

---

## 3. Procedural Mission System (*The Three Cursed Keys*)

### Components
- **`shared/missionRegistry.js`**: Data-driven registry of **18 mission templates** (`W1–W6`, `S1–S6`, `C1–C6`), `VALID_MISSION_SPOTS`, and `SeededRNG` (Mulberry32).
- **`server/missions/MissionGenerator.js`**:
  - `generateMissionConfig(seed, { lastCombo, playerCount })`: Picks 1 Whispers + 1 Shadows + 1 Souls mission, prevents immediate combo repeats, assigns non-overlapping coordinates for stations and item containers, and generates deterministic codes/sequences/culprits.
  - `validateMissionConfig(config, playerCount)`: Verifies category coverage, key uniqueness, wall-free coordinates, item counts, and valid puzzle solutions.
- **`server/missions/MissionManager.js`**:
  - Tracks container openings (`openContainer`), anti-duplicate item pickups (`collectItem`), puzzle completions (`interactStation`), 3-seal gate unlocking (`unlockNextGateLock`), and 3-level progressive hints (`getProgressiveHint`).

### Escape Endings
- **Perfect Escape**: All players escape (`"EVERY SOUL HAS ESCAPED."`).
- **Partial Escape**: At least 1 player escapes (`"NOT EVERYONE MADE IT OUT."`).
- **Failed Escape**: All connected players are incapacitated (`"THE MANSION CLAIMS ANOTHER NIGHT."`).

---

## 4. Client 3D Rendering & UI

- **World & Props**: `MansionBuilder.js`, `HospitalRooms.js`, `HighPolyModels.js`, `AbandonedHospitalProps.js`, `ProceduralTextures.js`.
- **Entities**: `AvatarBuilder.js` (customizable 3D human), `RemotePlayer.js` (articulated limb animation), `GhostEntity.js` (humanoid ghost with tattered gown, sculpted face, and glowing eyes).
- **UI & Thumbnails**: `HUD.js` (Among Us-style task panels, vertical draggable lever, Inventory Page, Haunted Journal), `ItemIconRenderer.js` (renders 128×128 PNG thumbnails from live Three.js item meshes), `Minimap.js` (floor-aware map with room name labels).

