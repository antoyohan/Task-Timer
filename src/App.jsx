import React, { useEffect, useMemo, useState } from "react";

// --- Helpers ---------------------------------------------------------------
const todayKey = () => new Date().toISOString().slice(0, 10);

const fmtHMS = (ms) => {
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

// Accepts positive or negative segments like: 25m, 1h, 1h 15m, -5m, -1h 10m
const parseHM = (raw) => {
  if (!raw) return 0;
  let total = 0;
  const re = /([+-]?\d+)\s*(h|m)/gi;
  let match;
  while ((match = re.exec(raw))) {
    const n = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();
    if (Number.isNaN(n)) continue;
    if (unit === "h") total += n * 3600000;
    if (unit === "m") total += n * 60000;
  }
  return total;
};

// --- Component -------------------------------------------------------------
export default function App() {
  const [title, setTitle] = useState("");
  const [number, setNumber] = useState("");
  const [tasks, setTasks] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [editId, setEditId] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [showSummary, setShowSummary] = useState(false);

  // --- Core actions --------------------------------------------------------
  const addTask = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    setTasks((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        title: cleanTitle,
        number: number.trim(),
        elapsedMs: 0,
        isRunning: false,
        lastStart: null,
      },
    ]);
    setTitle("");
    setNumber("");
  };

  const toggleTask = (id) => {
    setTasks((prev) => {
      const nowTs = Date.now();
      const pausedPrev = prev.map((t) => {
        if (t.isRunning && t.lastStart) {
          const delta = nowTs - t.lastStart;
          return { ...t, isRunning: false, lastStart: null, elapsedMs: t.elapsedMs + delta };
        }
        return t.isRunning ? { ...t, isRunning: false, lastStart: null } : t;
      });
      return pausedPrev.map((t) => {
        if (t.id !== id) return t;
        if (t.isRunning) {
          const delta = t.lastStart ? nowTs - t.lastStart : 0;
          return { ...t, isRunning: false, lastStart: null, elapsedMs: t.elapsedMs + delta };
        }
        return { ...t, isRunning: true, lastStart: nowTs };
      });
    });
  };

  const pauseTask = (id) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (!t.isRunning) return t;
        const delta = t.lastStart ? Date.now() - t.lastStart : 0;
        return { ...t, isRunning: false, lastStart: null, elapsedMs: t.elapsedMs + delta };
      })
    );
  };

  const resetTaskTime = (id) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, elapsedMs: 0, isRunning: false, lastStart: null } : t)));
  };

  const adjustTime = (id, deltaMs) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const base = t.isRunning && t.lastStart ? t.elapsedMs + (Date.now() - t.lastStart) : t.elapsedMs;
        const next = Math.max(0, base + deltaMs);
        if (t.isRunning) {
          return { ...t, elapsedMs: next, lastStart: Date.now() };
        }
        return { ...t, elapsedMs: next };
      })
    );
  };

  const addManualTime = (id) => {
    const ms = parseHM(editValue);
    if (!ms) {
      alert("Enter time like '25m', '1h 15m', or negative like '-5m'.");
      return;
    }
    adjustTime(id, ms);
    setEditId(null);
    setEditValue("");
  };

  // --- Derived state -------------------------------------------------------
  const displayedElapsed = (t) => {
    if (t.isRunning && t.lastStart) {
      return t.elapsedMs + (Date.now() - t.lastStart);
    }
    return t.elapsedMs;
  };

  const totalTimeMs = useMemo(() => tasks.reduce((sum, t) => sum + displayedElapsed(t), 0), [tasks, now]);

  const summaryText = useMemo(() => {
    const lines = [
      `Date: ${todayKey()}`,
      `Total Active Time: ${fmtHMS(totalTimeMs)}`,
      "",
      "Tasks:",
      ...tasks.map((t, idx) => `  ${idx + 1}. ${t.title}${t.number ? ` [${t.number}]` : ""} — ${fmtHMS(displayedElapsed(t))}`),
    ];
    return lines.join("\n");
  }, [tasks, now]);

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      alert("Summary copied to clipboard ✅");
    } catch {
      alert("Could not copy. Your browser may block clipboard access.");
    }
  };

  const endOfDay = () => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.isRunning && t.lastStart) {
          const delta = Date.now() - t.lastStart;
          return { ...t, isRunning: false, lastStart: null, elapsedMs: t.elapsedMs + delta };
        }
        return { ...t, isRunning: false, lastStart: null };
      })
    );
    setTimeout(() => setShowSummary(true), 50);
  };

  // Global ticker — only tick while any task is running
  const anyRunning = tasks.some((t) => t.isRunning);
  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [anyRunning]);

  // --- Render --------------------------------------------------------------
  return (
    <div className="container mx-auto max-w-screen-xl px-6 py-8">

      <div className="mx-auto max-w-none px-4 sm:px-8 md:px-16 lg:px-24 xl:px-32 2xl:px-40 py-8">

        {/* Add Task */}
        <section className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <input
              className="sm:col-span-7 rounded-xl border border-neutral-800 bg-neutral-950/60 px-3 py-2"
              placeholder="Task title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addTask(); }}
            />
            <input
              className="sm:col-span-3 rounded-xl border border-neutral-800 bg-neutral-950/60 px-3 py-2"
              placeholder="Number"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") addTask(); }}
            />
            <button
              onClick={addTask}
              className="sm:col-span-2 rounded-xl bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500"
            >
              Add
            </button>
          </div>
        </section>

        {/* Task List */}
        <section className="mt-6 space-y-3">
          {tasks.map((t) => {
            const elapsed = displayedElapsed(t);
            const isEditing = editId === t.id;
            return (
              <div key={t.id} className="flex flex-col gap-2 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3">
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <button
                    onClick={() => toggleTask(t.id)}
                    className={`shrink-0 rounded-xl px-3 py-2 font-medium transition ${t.isRunning ? "bg-emerald-600 hover:bg-emerald-500" : "bg-neutral-800 hover:bg-neutral-700"
                      }`}
                  >
                    {t.isRunning ? "Running" : "Start"}
                  </button>

                  <div className="min-w-0 grow">
                    <div className="truncate font-medium">{t.title}</div>
                    {t.number && <div className="text-xs text-neutral-400">Number: {t.number}</div>}
                  </div>

                  <div className="font-mono tabular-nums text-lg">{fmtHMS(elapsed)}</div>

                  <div className="flex items-center gap-1 pl-1">
                    <button
                      onClick={() => pauseTask(t.id)}
                      className="rounded-lg border border-neutral-700 px-2 py-1 text-sm hover:bg-neutral-800"
                    >Pause</button>
                    <button
                      onClick={() => resetTaskTime(t.id)}
                      className="rounded-lg border border-neutral-700 px-2 py-1 text-sm hover:bg-neutral-800"
                    >Reset</button>
                    <button
                      onClick={() => { setEditId(isEditing ? null : t.id); setEditValue(""); }}
                      className="rounded-lg border border-indigo-700/70 px-2 py-1 text-sm text-indigo-300 hover:bg-indigo-900/20"
                      title="Manually add or subtract time (e.g., 25m, 1h 15m, -5m)"
                    >Adjust</button>

                    {/* Quick presets */}
                    <div className="ml-1 hidden items-center gap-1 sm:flex">
                      <button onClick={() => adjustTime(t.id, 15 * 60000)} className="rounded-lg border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">+15m</button>
                      <button onClick={() => adjustTime(t.id, 30 * 60000)} className="rounded-lg border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">+30m</button>
                      <button onClick={() => adjustTime(t.id, 60 * 60000)} className="rounded-lg border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">+1h</button>
                      <button onClick={() => adjustTime(t.id, -5 * 60000)} className="rounded-lg border border-rose-700/60 px-2 py-1 text-xs text-rose-300 hover:bg-rose-900/30">-5m</button>
                    </div>
                  </div>
                </div>

                {isEditing && (
                  <div className="flex flex-wrap items-center gap-2 pl-[76px] sm:pl-[92px]">
                    <input
                      autoFocus
                      className="w-48 rounded-xl border border-neutral-700 bg-neutral-950/60 px-3 py-2 text-sm"
                      placeholder="e.g., 25m, 1h 10m, -5m"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") addManualTime(t.id);
                        if (e.key === "Escape") { setEditId(null); setEditValue(""); }
                      }}
                    />
                    <button
                      onClick={() => addManualTime(t.id)}
                      className="rounded-xl border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800"
                    >Apply</button>
                    <button
                      onClick={() => { setEditId(null); setEditValue(""); }}
                      className="rounded-xl border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800"
                    >Cancel</button>

                    {/* Mobile-friendly quick presets */}
                    <div className="flex items-center gap-1">
                      <button onClick={() => adjustTime(t.id, 15 * 60000)} className="rounded-lg border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">+15m</button>
                      <button onClick={() => adjustTime(t.id, 30 * 60000)} className="rounded-lg border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">+30m</button>
                      <button onClick={() => adjustTime(t.id, 60 * 60000)} className="rounded-lg border border-neutral-700 px-2 py-1 text-xs hover:bg-neutral-800">+1h</button>
                      <button onClick={() => adjustTime(t.id, -5 * 60000)} className="rounded-lg border border-rose-700/60 px-2 py-1 text-xs text-rose-300 hover:bg-rose-900/30">-5m</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* Footer */}
        <footer className="mt-8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="text-xs uppercase text-neutral-400">Total</div>
            <div className="font-mono text-base">{fmtHMS(totalTimeMs)}</div>
          </div>
          <button
            onClick={endOfDay}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500"
          >
            End Day & Summary
          </button>
        </footer>

        {showSummary && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4">
            <div className="w-full max-w-2xl rounded-2xl border border-neutral-800 bg-neutral-950 p-4 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold">End-of-Day Summary</h2>
                <button
                  className="rounded-lg border border-neutral-700 px-2 py-1 text-sm hover:bg-neutral-800"
                  onClick={() => setShowSummary(false)}
                >
                  Close
                </button>
              </div>
              <pre className="max-h-[50vh] overflow-auto rounded-xl bg-neutral-900 p-3 text-sm leading-6">{summaryText}</pre>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <button onClick={copySummary} className="rounded-xl border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800">Copy</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
