# Duel Atlas changelog

## 0.9.1 · 2027-01-02

- Made home Wi-Fi the first option in Multiplayer. The release ZIP includes the Windows x64 runtime and a launcher that opens the local game.
- Added a scannable room link, six-digit fallback and a choice of home network addresses for PCs with multiple adapters. QR codes are generated on the PC.
- Added visible waiting states, timeouts and connection confirmation for both players. Direct invites remain available for devices without a PC.

## 0.9.0 · 2027-01-02

- Added local two-player duels across phone, tablet and desktop browsers. Exchange a direct invite and reply on the same network. Either player can host.
- Added an optional downloadable Wi-Fi host kit with six-digit rooms. One Node.js device serves the game and carries local messages. No outside matchmaking service is required.
- Added saved or random decks, readiness indicators, legal move checks, player-relative fields, private hands and rematches. The host device holds both decks. Play on a trusted network with friends.
- Included mobile and desktop pairing instructions and an update to offline pack verification for local HTTP addresses. Multiplayer sessions end on disconnect. Solo saves remain separate.

## 0.8.0 · 2027-01-01

- Made Edison the default across the archive, deck builder and Solo. All 3,675 historical entries are searchable. The 3,632 legal cards follow March 2010 copy limits in saved, generated and resized decks.
- Added the opening draw, ignition priority, shared Field Spell rule and selected historical card effects. Older duels retain their original rules. Lab remains available for free building and modern play.
- Highlighted eligible responses in the hand, on the field and in piles. Read and activate from the side panel, pass once, or change timing with Field, Auto and Ask. Desktop supports Space, right-click and R.
- Matched resolution feedback to each chain link and removed duplicate negation cues. Required ordering, payments and targets remain explicit.
- Historical coverage is partial. Some cards still use later text and rulings.

## 0.7.1 · 2027-01-01

- Tap a card to read its effect, current stats and counters alongside the field. The panel docks on wide boards and opens opposite your selection on phones. Enlarge the art, browse visible neighbors, or return to the pile. Legal actions stay at the bottom.
- Use Left and Right to browse, 1–9 for hand cards and Escape to close. An outside tap dismisses the panel without advancing the duel. Opposing face-down cards stay hidden.
- The monitor shortcut and the duel pause menu open Display settings. Desktop stays upright and fits the window, with optional 720p, 900p and 1080p limits. Mobile keeps landscape controls on portrait phones. Full screen appears in supported browsers.
- Updated the Home, Archive, Deck Builder and Solo menus, text contrast, navigation, focus feedback and transitions. Select larger reading text or reduce effects on this device. The Solo difficulty badge now follows your choice.

## 0.7.0 · 2026-12-31

### Duel screen

- Opposing crimson and jade zones, a rotating brass compass, distinct Monster and Spell/Trap markings, LP gauges and a central turn banner make the board easier to read.
- The phase rail expands on desktop. Tap **Last move** to inspect the log. Long hands scroll horizontally and the **2×** control enlarges them without resizing the board.
- Summons, attacks and impacts have new visual cues. Reduced motion and the animation switch are respected. Missing art falls back to a named card with a type color.
- Home now carries the arena motif into the launch menu. The archive and deck workshop have larger quantity buttons with separate tap areas, larger desktop thumbnails and legible offline labels.
- Solo setup shows the eligible pool, deck choices and rules profile. The 2010 Lab uses current errata, modern turns and no banlist.

### Decks and opponents

- Fixed alternate artwork IDs for Dark Magician Girl, Dramatic Rescue, Familiar-Possessed - Aussa, Senju of the Thousand Hands and Stardust Dragon across archive data, deck imports, copy limits and native play. Restored Change of Heart’s March 29, 2002 TCG date from Starter Deck: Yugi.
- Random decks check material counts against the final Main Deck. Balanced generation also reserves starters and summon enablers. Extra Deck checks recognize a conservative subset of legal procedures.
- Saved AI decks keep their composition by default. Review proposed changes before resizing or supplementing a set. Your original deck stays in the workshop.
- Choose Casual, Standard or Strategic independently of decision speed. Revised LP evaluation distinguishes the recipient, paid costs, mutual damage and uncertain outcomes.

### Offline play and recovery

- Solo ships with 4,136 playable cards and 368 dated sets. After installation the full archive and remote artwork are optional for dueling.
- Saved duels and automatic checkpoints use IndexedDB transactions. Saved duels can export a JSON backup, preview it on another device and restore verified copies. Previous local storage is retained for rollback.
- The game verifies rules and runtime files before starting. Replays also verify command identity, ordered cards and the native prompt state. Compatible older checkpoints retain their prior behavior.
- New builds use content-based cache names. Incomplete upgrades preserve the installed release. Settings offers offline pack repair. The image cache now has count and estimated byte limits.

See the [validation notes](docs/0.7-audit.md) for the tested scenarios and limits. Earlier releases are recorded in the [README](README.md#previous-test-releases).
