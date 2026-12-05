# Velvet Ace Live — working rules

This repository is a local first, real time, private game night for friends. Keep one repository with a browser client and an authoritative Node server. Poker, checkers, and backgammon share a private room and can run at the same time. Use the supplied `zynga-poker-spec.zip` as product reference for the basic poker table experience. Its proposed larger systems are outside the current scope.

## Code

- Write application code in strict TypeScript and styles in SCSS. Keep shared wire types in `shared/`.
- Keep poker rules, random dealing, chip accounting, deadlines and legal action validation on the server. The browser renders server snapshots and sends player intent only.
- Keep checkers moves and captures, backgammon dice and legal moves, and game membership on the server. TV snapshots contain public game state only.
- Keep TV/table and phone/player flows distinct while reusing card, seat and avatar components. Aim for a later mobile wrapper without assuming it exists today.
- Prefer small modules with clear ownership over generic frameworks. Follow the repository's existing names and contracts when changing behavior.
- New visuals should evoke the supplied casino table references using original assets and custom styling. Do not ship screenshots, Zynga marks or copied art.
- Poker terms should match the product reference where they describe implemented behavior: blinds, pot, stack, dealer, preflop, flop, turn, river, showdown, fold, check, call, bet, raise and all in.
- Keep controls legible on TV and usable on touch screens, with sound optional and reduced motion respected.

## Product boundaries

- Game night uses one private invite for up to 16 guests, with a 2–6 player no limit Hold’em table and two-player checkers or backgammon games. The TV can show one or two games. Standalone poker tables and quick play remain available.
- An optional host-enabled night ledger may show a reference value per chip and a settle-up list; it must not imply payment, custody or transfer of money.
- Keep the room URL and host key private; never expose hole cards in the TV or another player's snapshot. Do not add a doubling cube, stakes, or account features by implication.

## Verification

- Run `npm run build`, `npm test` and `npm run test:e2e` after relevant changes. For visual changes, inspect the TV and phone layouts when a browser preview is reachable.
- Check chip conservation, legal turns, private cards, reconnect behavior and QR join flow when changing game or transport code.
- Record any unverified visual or network behavior plainly in the handoff.

Read [the local coding skill](.agents/skills/velvet-ace-development/SKILL.md) when implementing or reviewing this project.
