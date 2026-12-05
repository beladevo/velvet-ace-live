import { useState } from "react";
import { Brand, Card } from "./ui";

export function Home({ onError }: { onError: (message: string) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [trackBuyIns, setTrackBuyIns] = useState(false);
  async function create(display: boolean, night = false) {
    setBusy(true);
    try {
      const response = await fetch(night ? "/api/nights" : "/api/rooms", {
        method: "POST",
        headers: night ? undefined : { "content-type": "application/json" },
        body: night ? undefined : JSON.stringify({ trackBuyIns }),
      });
      const data = (await response.json()) as {
        tableUrl?: string;
        error?: string;
      };
      if (!response.ok || !data.tableUrl)
        throw new Error(data.error ?? "Could not create a table.");
      if (display) {
        location.href = data.tableUrl;
      } else {
        const roomCode = new URL(data.tableUrl).searchParams.get("table");
        if (!roomCode) throw new Error("Could not open the new table.");
        localStorage.setItem(`va-table-url-${roomCode}`, data.tableUrl);
        location.href = `/?join=${roomCode}`;
      }
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : "Could not create a table.",
      );
      setBusy(false);
    }
  }
  function go() {
    if (code.trim().length === 6)
      location.href = `/?join=${encodeURIComponent(code.trim().toUpperCase())}`;
    else onError("Enter the six-character table code.");
  }
  return (
    <main className="home-screen">
      <header className="home-header">
        <Brand />
        <span>PRIVATE GAME NIGHT</span>
      </header>
      <div className="home-content">
        <div className="home-copy">
          <span className="eyebrow">♠ &nbsp; YOUR NIGHT. YOUR TABLE.</span>
          <h1>
            Take a seat
            <br />
            at the <em>good table.</em>
          </h1>
          <p>
            Play poker, דמקה, and שש־בש with friends. Share one private room,
            play on your phones, and show one or two games on the TV.
          </p>
          <button
            className="gold-button"
            onClick={() => create(false, true)}
            disabled={busy}
          >
            START GAME NIGHT <span>→</span>
          </button>
          <div className="home-other-actions">
            <button
              onClick={() => (location.href = "/?quick=1")}
              disabled={busy}
            >
              PLAY POKER NOW
            </button>
            <label className="home-track-buyins">
              <input
                type="checkbox"
                checked={trackBuyIns}
                disabled={busy}
                onChange={(event) => setTrackBuyIns(event.target.checked)}
              />
              <span>
                <strong>Track buy-ins on private tables</strong>
                <small>Show the table ledger and settle-up list.</small>
              </span>
            </label>
            <button onClick={() => create(false)} disabled={busy}>
              CREATE PRIVATE TABLE
            </button>
            <button onClick={() => create(true)} disabled={busy}>
              DISPLAY TABLE ON THIS SCREEN
            </button>
          </div>
          <div className="code-entry">
            <label htmlFor="room-code">HAVE A TABLE CODE?</label>
            <div>
              <input
                id="room-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                onKeyDown={(event) => event.key === "Enter" && go()}
                placeholder="ENTER CODE"
              />
              <button onClick={go}>JOIN TABLE</button>
            </div>
          </div>
          <small>Private rooms · One or two TV views · Fictional chips</small>
        </div>
        <div className="home-preview">
          <div className="preview-glow" />
          <div className="preview-table">
            <div className="preview-felt">
              <div className="preview-cards">
                <Card card={{ rank: "A", suit: "♠", value: 14 }} />
                <Card card={{ rank: "K", suit: "♥", value: 13 }} />
              </div>
              <span>VELVET ACE</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
