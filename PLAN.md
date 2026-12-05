# Velvet Ace Live — poker night plan

Sources: three audits run on 2026-12-05 (UI/UX with live screenshots, performance with Chrome traces, server design for buy-ins). Nothing in the app was changed.

## Order of work

| Phase | What | Effort | Why this order |
|---|---|---|---|
| 0 | Performance quick wins | ~half day | No visual change, TV LCP 4.6s → ~1.2s |
| 1 | Chip-leak fixes + host phone | 1 day | The ledger is wrong without them |
| 2 | Night ledger (buy-ins, rebuys, settle up) | 1.5–2 days | The headline feature |
| 3 | UI/UX: fewer buttons, right CTAs | 1–1.5 days | Easier once host phone exists |
| 4 | Poker night extras | pick à la carte | Fun layer on top |

---

## Phase 0 — Performance (keep the look, make it fast)

Measured baseline: TV LCP **4.57s** (LCP element = `dealer.png`), cold load **~3.9 MB**, every reload re-downloads everything (`cache-control: no-store`).

1. **Re-encode images** (−97%). `dealer.png` 1.68 MB → 48 KB WebP @600px; `casino-lounge.png` 1.9 MB → 40 KB WebP @1280px (24 KB AVIF); `avatars.png` sprite 2.08 MB → 41 KB @768×512 (same 300%/200% background math). Use `image-set(avif, webp)`; WebP is the safe floor for smart TVs. Bake the double `drop-shadow` (`styles.scss:359`) into the dealer image.
2. **Cache + compress** in `server/index.ts:104-110`: `immutable` for hashed `/assets/index-*`, long max-age for images, `no-store` only for HTML/API; gzip/brotli JS+CSS (JS ships 301 KB uncompressed, 95 KB gz). Add webp/avif MIME types (`:34`).
3. **Preload** the lounge background (and dealer on TV) in `index.html` with `fetchpriority="high"`; `width/height` on the dealer `<img>` (`Table.tsx:241`), `loading="lazy"` on the phone dealer (`Player.tsx:273`).
4. **Fonts**: drop the `@import` at `styles.scss:1` (~332 ms on FCP, 8 weights). Self-host the 3–4 used weights or `<link>` + `preconnect`; add `size-adjust` fallbacks to kill CLS 0.13.
5. **Socket**: `io({ transports: ["websocket"] })` in `main.tsx:52` — skips 5 polling round-trips (~520 ms on 4G).
6. **Paint cost on weak TVs**: `rail-breathe` animates `box-shadow` on a ~94vw×73vh 3D-transformed element forever (`styles.scss:2357/2541`); `turn-pulse` animates `filter` (`:2360/2553`). Move the shadow/glow to a pseudo-element and animate `opacity` only. Replace the `feTurbulence` felt noise (`:461`) with a ~2 KB tiled WebP. Remove `background-attachment: fixed` (`:1163`).
7. **React re-renders**: 500 ms `setNow` in `Table.tsx:49` / `Player.tsx:63` and a 250 ms root tick in `main.tsx:137` re-render every seat and card SVG. Move timers into a small `<Countdown deadline>`; `memo` `Seat`/`Card`/`Board`; `room:deadline` (`main.tsx:126`) shouldn't clone the whole room. Drop the unused `room:auto-deal` emit.
8. **CSS hygiene** (low): merge duplicated blocks — `.table-led`, `.card-corner`, `.card-pip`, `.hole-cards`, `.showdown-ribbon`, `.raise-button`, `.loading-screen`.

Not worth it yet: bundle splitting (~5–8 KB gz per view). Server snapshot size is fine (~2–3 KB/event, no tick broadcast).

---

## Phase 1 — Prerequisites

### Chip leaks (must fix before any ledger)
- Leaving poker between hands (`rooms.ts:655-664`) or disconnecting **deletes the stack**; rejoining gives a fresh `startingStack`.
- When one player has all chips, `scheduleAutoDeal` → `deal(fresh=true)` re-mints everyone to 1500 (`rooms.ts:934-952`, `529-532`).
- Fix: keep a per-player "held" stack on the room; `deal()` reads it instead of `startingStack`. Fresh reset only when the ledger is off.

### Host phone
Today the host is **only the TV** (`host:watch/deal/night:display`, `server/index.ts:130-172`). Starting a night from a phone turns that phone into the TV. Add a host token on a player identity so the host can play *and* control: display picker, ledger settings, rebuy approvals, end night.

---

## Phase 2 — Night ledger (the feature)

Name: **"Track buy-ins"** (setting) and **"Night ledger"** (the table). Avoid *bank, wallet, cash out, deposit*. Footer: *"For your own records. Velvet Ace never holds or moves money — settle up yourselves."*

### Host settings (game night + private tables; not quick play)
- Toggle **Track buy-ins**
- Min / max buy-in (chips), e.g. 500–3000
- Optional chip value: `100 chips = ₪10` + currency label (off = chips only)
- Rebuy approval: on/off

### Rules (server authoritative)
1. Players pick their buy-in when they sit (slider within min–max, shows money value).
2. **Top up** (stack + amount ≤ max) and **Rebuy** (after busting) can be requested any time but are credited **only at the start of the next hand**. Chips never move mid-hand.
3. With tracking on, no automatic chip reset. <2 players with chips → table waits: *"Waiting for a rebuy"*.
4. Leave/disconnect parks the stack; return restores it.
5. **Finish with N chips** (between hands) locks a final stack. Host can finish an absent player.
6. **End night** locks everyone and shows settle-up.
7. Invariant checked in tests: `Σ bought in = Σ stacks + Σ parked + Σ final + pot (in hand only)`.

### The table (TV panel, phone sheet, end-of-night screen)
| Player | Bought in | Stack | Net | ≈ ₪ |
|---|---|---|---|---|
| Dana | 2,000 (1 rebuy) | 3,450 | +1,450 | +₪145 |

Plus **Settle up**: "Avi → Dana ₪120". Greedy biggest-debtor→biggest-creditor, ≤ n−1 transfers, largest-remainder rounding so money sums to 0. Shown live as *"If the night ended now"*.

### Code shape
- `server/ledger.ts` (new): accounts, `settle()`, `assertConserved()` — pure, unit tested.
- `room.ledger` sits **outside** `room.config` (`adminSetConfig` replaces config wholesale).
- `shared/types.ts`: `LedgerConfig`, `LedgerRow`, `LedgerView`; `RoomView.ledger?`.
- Socket events: `host:ledger:configure`, `night:poker:join {buyIn}`, `player:ledger:top-up`, `host:ledger:approve|decline`, `player:ledger:finish`, `host:ledger:finish`, `host:ledger:close`.
- Persistence: optional `ledger?` on `SavedRoom`, keep `version: 1` (existing additive pattern; restore drops non-v1 rooms at `rooms.ts:128`).
- `AGENTS.md`: replace "no wallet/stakes" with *"An optional host-enabled night ledger may show a reference value per chip and a settle-up list; it must not imply payment, custody or transfer of money."*

### Tests
`tests/ledger.test.ts` (settlement sums to 0, ≤ n−1 transfers, rounding, determinism); room tests for buy-in bounds, top-up applied next hand, over-max rejected, no reset when busted, leave/rejoin + reconnect keep stack, random hands + rebuys keep `assertConserved`, restore mid-hand with pending requests, old saved room without ledger restores, non-host can't configure/approve, TV snapshot has ledger and no hole cards; e2e: enable → two buy-ins → play → top up → end night → check TV ledger.

---

## Phase 3 — UI/UX: fewer buttons, right CTAs

Screenshots: `/private/tmp/claude-501/-Users-omribeladev-open-source/94629bc7-ea1b-4f04-afe3-ecea61fa7543/scratchpad/ux/`

### CTA per screen
| Screen | Primary | Secondary (≤2) | Into ⋯ menu / removed |
|---|---|---|---|
| Home | **Start game night** ("open this on the TV") | Join with code (above the fold) | "Play poker with bots"; remove both private-table buttons |
| Join | **Join game night →** | — | eyebrow says "private game" on nights (`Join.tsx:26`) |
| Lobby (phone) | **Join open game / Join poker (2/6)** | Start board game, Copy invite | merge the two "Start game" buttons |
| Poker — waiting | Invite friends (only when alone) | — | ♫, invite, character, card privacy, leave |
| Poker — my turn | **Call / Check** (filled) | Raise (filled), Fold (outline) | confirm Fold when check is free |
| Showdown | Show cards | Hide cards | rename "Muck" |
| Board game | **Roll** → tap checker → tap point | — | Leave game (with confirm) |
| TV | none — glanceable; big QR until 2+ seated | — | display picker → host phone |

### Top fixes (by impact)
1. Home shows 4 overlapping concepts (`Home.tsx:55-72`) → one primary, one secondary, one link.
2. No host experience on a phone (see Phase 1).
3. "← Games" is the loudest header control and errors mid-hand (`Player.tsx:165-171`) → ⋯ menu, "Leave after this hand".
4. **Hole cards visible by default** (`Player.tsx:45-47`) so hold-to-peek never shows — privacy risk at a shared table. Default hidden + one-time "Hold to peek" coach mark.
5. Backgammon is a form (die `<select>`, From bar, Bear off; `Night.tsx:95-135`); Roll enabled with no opponent (`:160`). Tap-to-move, auto-pick die.
6. Gold "← Leave game" above the board (`Night.tsx:247-253`) — destructive action as primary.
7. Lobby: 3 identical gold buttons, open games below the fold, no copy-link (`Night.tsx:279-329`).
8. Phone header = 4 unlabeled icons (`Player.tsx:173-201`) → code + ⋯ + 💬 badge.
9. Fold as loud as Call; "RAISE TO" vs "RAISE 40" mismatch (`Player.tsx:499-522`) → "Raise to 40".
10. Game night TV lacks seats, actor, timer (`Night.tsx:394-410`) → reuse `Table` seats + status bar.

Small: "N / 6 seated" counts all guests (`Player.tsx:251`); checkers squares ~40px (<44); TV "+ OPEN SEAT" looks tappable but isn't.

---

## Phase 4 — Poker night extras (ranked by fun ÷ effort)

1. **Night awards** at End night (S–M): biggest pot, most hands won, comeback (lowest point → finish), "bluff shown" (won with worst hand shown), most all-ins. Computed from hand history; on TV + phones. Pairs perfectly with the ledger screen.
2. **Blind levels** (S): host picks "every 20 min" — TV shows *"Blinds up in 4:12 → 25/50"*. Today blinds are fixed 10/20 regardless of buy-in.
3. **Pizza break** (S): host pauses with a countdown on TV (`room.paused` exists); stacks frozen, ledger still visible.
4. **Biggest-pot replay** on TV (M): replay the night's biggest hand card by card between hands.
5. **Rabbit hunt** (S): after an uncontested hand, "What would have come?" reveals the remaining board on TV.
6. **Bounty mode** (M): knock someone out → bonus chips/₪ from their buy-in, shown in ledger.
7. **Ledger export** (S): "Copy settle-up" text for the WhatsApp group (rooms expire after 8h).

Out of scope until asked: cross-night leaderboards (need accounts), tournaments.

---

## Decisions for the owner (recommended default in bold)
1. Money values visible to **everyone** / TV + own row only?
2. Can host change min/max/ratio after the first buy-in? **No, only before**.
3. Rebuy approval applies to **rebuys/top-ups only** / first buy-ins too?
4. Ledger on standalone private tables too? **Yes** (same code path).
5. Blinds scale with buy-in (e.g. min buy-in / 50)? **Yes, when tracking is on**.

---

## Build prompts (paste one per phase into a fresh session)

**Phase 0**
> In velvet-ace-live, apply PLAN.md Phase 0 without changing the visual design. Re-encode the three PNGs in public/assets to WebP (+AVIF via image-set) at the sizes in the plan, add caching + gzip to server/index.ts, preload backgrounds, fix fonts, use websocket-only transport, replace box-shadow/filter infinite animations with opacity on pseudo-elements, swap feTurbulence for a tiled image, remove background-attachment: fixed, and move timers into a Countdown component with memoized Seat/Card. Before/after: Chrome trace on TV at 4x CPU + Fast 4G and screenshots of TV and phone to prove the look is unchanged. Run npm run build, npm test, npm run test:e2e.

**Phase 1 + 2**
> In velvet-ace-live, implement PLAN.md Phases 1 and 2. First fix the chip leaks (stack lost on leave/disconnect, fresh re-mint when one player has all chips) and add a host role on a player phone. Then build the Night ledger exactly as specified: server/ledger.ts with settle() and assertConserved(), room.ledger outside room.config, shared types, socket events, credits only at next hand start, no reset when tracking is on, persistence as an optional field on SavedRoom v1, and update AGENTS.md's product boundary with the wording in the plan. UI: buy-in slider on sit-down, Top up / Rebuy on phone, host settings + approval queue on host phone, ledger panel on TV, End night settle-up screen. Write every test listed in the plan first. Run npm run build, npm test, npm run test:e2e and screenshot TV + phone.

**Phase 3**
> In velvet-ace-live, apply PLAN.md Phase 3: the CTA-per-screen table and the top 10 fixes. Keep the existing visual language; this is hierarchy, labels and moving controls into a ⋯ menu, not a redesign. Screenshot every screen before and after at 390×844 and 1920×1080 and count visible controls per screen in the handoff.

**Phase 4**
> In velvet-ace-live, add PLAN.md Phase 4 items 1–3 (night awards, blind levels, pizza break). Awards are computed server-side from hand history and shown on the End night screen next to the ledger. Add tests for each award's computation and for blind level timing across pause/resume and server restore.
