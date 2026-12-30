/** Contrasted hues that stay readable on light and dark backgrounds. */
export const PALETTE = [
  "#4e79a7", "#f28e2b", "#e15759", "#46a8a2", "#59a14f", "#c9a227",
  "#b07aa1", "#e8739a", "#9c755f", "#7b6fd6", "#3aa0d8", "#86a829",
];

export const CSS = `
.elili{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:320px;overflow:hidden;
  font:13px/1.4 system-ui,sans-serif;--bg:#fff;--fg:#1c2128;--muted:#656d76;--line:#d0d7de;--panel:#f6f8fa;background:var(--bg);color:var(--fg)}
@media (prefers-color-scheme:dark){.elili{--bg:#0d1117;--fg:#e6edf3;--muted:#8d96a0;--line:#30363d;--panel:#161b22}}
.elili header{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid var(--line)}
.elili nav{flex:1;display:flex;gap:4px;flex-wrap:wrap;align-items:center}
.elili button,.elili input{font:inherit;color:inherit;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:3px 8px}
.elili button{cursor:pointer}
.elili .banner{padding:4px 8px;background:var(--panel);color:var(--muted);border-bottom:1px solid var(--line)}
.elili button.chip{font-size:12px;border-radius:12px;color:var(--muted);text-align:left}
.elili main{flex:1;display:flex;min-height:0}
.elili .stage{flex:1;position:relative;min-width:0}
.elili .canvas{position:absolute;inset:0;transition:opacity .2s}
.elili .canvas.pending{opacity:.45}
.elili .busy{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;white-space:nowrap;
  padding:8px 14px;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:0 2px 8px #0004;pointer-events:none}
.elili .spinner{width:14px;height:14px;border:2px solid var(--line);border-top-color:#3aa0d8;border-radius:50%;animation:elili-turn .8s linear infinite}
@keyframes elili-turn{to{transform:rotate(360deg)}}
.elili .busy progress{width:120px}
.elili aside button.entry{display:block;width:100%;text-align:left;border:0;background:none;padding:2px 4px;overflow-wrap:anywhere}
.elili aside button.entry:hover,.elili aside button.entry[aria-pressed=true]{background:var(--bg);font-weight:600}
.elili .heading{display:flex;gap:8px;align-items:center;justify-content:space-between;margin-top:10px}
.elili aside .heading h3{min-width:0;margin:0}
.elili .status{position:absolute;left:8px;bottom:8px;color:var(--muted);pointer-events:none}
.elili .message{position:absolute;inset:0;overflow:auto;padding:24px;background:var(--bg)}
.elili aside{width:280px;display:flex;flex-direction:column;min-height:0;border-left:1px solid var(--line);background:var(--panel)}
.elili aside .settings{flex:none;max-height:45%;overflow:auto;padding:0 8px 8px;border-bottom:1px solid var(--line)}
.elili aside .details{flex:1;min-height:0;overflow:auto;padding:0 8px 8px}
.elili aside h3{font-size:13px;margin:10px 0 4px;overflow-wrap:anywhere}
.elili aside dl{display:grid;grid-template-columns:auto 1fr;gap:2px 8px;margin:0}
.elili aside dt{color:var(--muted)}.elili aside dd{margin:0;overflow-wrap:anywhere}
.elili label{display:block;cursor:pointer}
.elili .swatch{display:inline-block;width:10px;height:10px;border-radius:5px;margin-right:6px}
.elili .results{position:absolute;z-index:2;right:8px;top:4px;max-height:70%;overflow:auto;width:320px;max-width:90%;
  background:var(--panel);border:1px solid var(--line);border-radius:6px}
.elili .results button{display:block;width:100%;text-align:left;border:0;border-radius:0;overflow-wrap:anywhere}
.elili [hidden]{display:none}
@media (max-width:640px){.elili main{flex-direction:column}.elili aside{width:auto;max-height:40%;border-left:0;border-top:1px solid var(--line)}}
`;
