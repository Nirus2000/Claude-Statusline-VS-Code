#!/usr/bin/env node
// Mehrzeilige, zweispaltige Statusline für Claude Code
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const C = {
  r: '\x1b[0m', gray: '\x1b[38;5;246m', faint: '\x1b[38;5;240m',
  cyan: '\x1b[38;5;45m', mag: '\x1b[38;5;177m',
  grn: '\x1b[32m', red: '\x1b[31m', yel: '\x1b[33m', b: '\x1b[1m',
};
const dim = (s) => C.gray + s + C.r;
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const vlen = (s) => [...strip(s)].length;

function bar(pct, n = 10, inverse = false) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const f = Math.round((p / 100) * n);
  const q = inverse ? 100 - p : p; // inverse: hoher Wert ist gut (Akku)
  const col = q >= 90 ? C.red : q >= 70 ? C.yel : C.grn;
  return col + '━'.repeat(f) + C.r + C.faint + '─'.repeat(n - f) + C.r;
}

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } }

function fmtDur(sec) {
  sec = Math.max(0, Math.floor(sec));
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m`;
}

function resetIn(ts) {
  if (ts == null) return '–';
  const t = Number(ts) > 1e12 ? Number(ts) / 1000 : Number(ts);
  return fmtDur(t - Date.now() / 1000);
}

function shortPath(p) {
  if (!p) return '';
  const home = os.homedir();
  let s = p.replace(/\\/g, '/');
  const h = home.replace(/\\/g, '/');
  if (s.toLowerCase().startsWith(h.toLowerCase())) s = '~' + s.slice(h.length);
  const parts = s.split('/').filter(Boolean);
  if (parts.length <= 3) return s;
  return '…/' + parts.slice(-2).join('/');
}

function gitBranch(cwd) {
  try {
    return execFileSync('git', ['-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500 }).trim() || 'kein Git';
  } catch { return 'kein Git'; }
}

// Transkript auswerten: Prompts, bearbeitete Dateien, zuletzt bearbeitete Datei
function transcriptStats(file) {
  const out = { prompts: 0, files: new Set(), last: '' };
  if (!file) return out;
  let txt;
  try { txt = fs.readFileSync(file, 'utf8'); } catch { return out; }
  for (const line of txt.split('\n')) {
    if (!line) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const m = e.message;
    if (!m) continue;
    if (e.type === 'user' && !e.isSidechain) {
      const c = m.content;
      const isPrompt = typeof c === 'string' ||
        (Array.isArray(c) && c.some((x) => x.type === 'text') && !c.some((x) => x.type === 'tool_result'));
      if (isPrompt && !e.isMeta) out.prompts++;
    } else if (e.type === 'assistant' && Array.isArray(m.content)) {
      for (const x of m.content) {
        if (x.type === 'tool_use' && ['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].includes(x.name)) {
          const fp = x.input && (x.input.file_path || x.input.notebook_path);
          if (fp) { out.files.add(fp); out.last = fp; }
        }
      }
    }
  }
  return out;
}

// Akku (Windows) – gecacht, da der Abruf langsam ist
function battery() {
  const cache = path.join(os.tmpdir(), 'claude-statusline-battery.json');
  try {
    const c = JSON.parse(fs.readFileSync(cache, 'utf8'));
    if (Date.now() - c.t < 60000) return c.v;
  } catch {}
  let v = { pct: 100, ac: true, none: true };
  try {
    if (process.platform === 'win32') {
      const o = execFileSync('powershell', ['-NoProfile', '-Command',
        '$b=Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue; if($b){"$($b.EstimatedChargeRemaining),$($b.BatteryStatus)"}'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 4000 }).trim();
      if (o) { const [p, s] = o.split(','); v = { pct: +p, ac: s !== '1', none: false }; }
    } else if (process.platform === 'linux') {
      const d = '/sys/class/power_supply/BAT0';
      v = { pct: +fs.readFileSync(d + '/capacity', 'utf8'), ac: fs.readFileSync(d + '/status', 'utf8').trim() !== 'Discharging', none: false };
    }
  } catch {}
  try { fs.writeFileSync(cache, JSON.stringify({ t: Date.now(), v })); } catch {}
  return v;
}

function diskInfo(cwd) {
  try {
    const root = path.parse(path.resolve(cwd || '.')).root || '/';
    const s = fs.statfsSync(root);
    const total = s.blocks * s.bsize, free = s.bavail * s.bsize;
    return { mount: root.replace(/[\\/]+$/, '') || '/', pct: ((total - free) / total) * 100, free: free / 1e9 };
  } catch { return { mount: '?', pct: 0, free: 0 }; }
}

function main(input) {
  const cwd = (input.workspace && input.workspace.current_dir) || input.cwd || process.cwd();
  const settings = readJson(path.join(os.homedir(), '.claude', 'settings.json'));
  const width = process.stdout.columns || Number(process.env.COLUMNS) || 120;

  const user = os.userInfo().username;
  const model = (input.model && (input.model.display_name || input.model.id)) || '?';
  const effort = (input.effort && (input.effort.level || input.effort)) || settings.effortLevel || '–';
  const thinkOn = input.thinking && input.thinking.enabled != null ? input.thinking.enabled : settings.alwaysThinkingEnabled;
  const thinking = thinkOn ? 'Thinking an' : 'Thinking aus';
  const session = input.session_name || (input.session_id ? String(input.session_id).slice(0, 8) : '–');
  const ts = transcriptStats(input.transcript_path);
  const lastFile = ts.last ? path.basename(ts.last) : '–';
  const version = input.version || '?';

  const cw = input.context_window || {};
  const size = cw.context_window_size || 200000;
  let used = cw.used_percentage;
  if (used == null) used = 0;
  const left = Math.max(0, Math.round((size * (100 - used)) / 100 / 1000));
  const cost = ((input.cost && input.cost.total_cost_usd) || 0).toFixed(2);
  const add = (input.cost && input.cost.total_lines_added) || 0;
  const rem = (input.cost && input.cost.total_lines_removed) || 0;

  const rl = input.rate_limits || {};
  const h5 = rl.five_hour || {}, d7 = rl.seven_day || {};
  const h5p = Math.round(h5.used_percentage || 0), d7p = Math.round(d7.used_percentage || 0);
  // Tempo: Verbrauch vs. verstrichene Zeit im 5h-Fenster
  let tempo = 'ok';
  if (h5.resets_at != null) {
    const t = Number(h5.resets_at) > 1e12 ? Number(h5.resets_at) / 1000 : Number(h5.resets_at);
    const elapsed = 1 - Math.max(0, t - Date.now() / 1000) / (5 * 3600);
    if (h5p > elapsed * 100 + 10) tempo = 'schnell';
  }

  const diamond = (c) => c + '◆' + C.r;
  const L = [
    `${dim('╭─')} ${diamond(C.cyan)} ${C.b}${user}${C.r} ${C.cyan}${shortPath(cwd)}${C.r} ${dim('·')} ${gitBranch(cwd)}`,
    `${dim('│─')} ${diamond(C.mag)} ${model} ${dim('· Aufwand')} ${effort} ${dim('·')} ${thinking} ${dim('· Sitzung')} ${session}`,
    `${dim('│─ Prompts')} ${ts.prompts} ${dim('· bearbeitet')} ${ts.files.size} ${dim('Dateien · zuletzt')} ${lastFile} ${dim('·')} v${version}`,
    `${dim('│─ Kontext')} ${bar(used)} ${Math.round(used)}% ${left}k ${dim('übrig · Kosten')} $${cost} ${dim('· Zeilen')} ${C.grn}+${add}${C.r} ${C.red}-${rem}${C.r}`,
    `${dim('╰─ 5h-Limit')} ${bar(h5p)} ${h5p}% ${dim('Reset in')} ${resetIn(h5.resets_at)} ${dim('· Tempo')} ${tempo} ${dim('· 7d-Limit')} ${bar(d7p)} ${d7p}% ${dim('Reset in')} ${resetIn(d7.resets_at)}`,
  ];

  const tot = os.totalmem(), fr = os.freemem();
  const ramPct = ((tot - fr) / tot) * 100;
  const dk = diskInfo(cwd);
  const bat = battery();
  const now = new Date();
  const wd = now.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  const hhmm = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const R = [
    '',
    `${dim('│ RAM')} ${bar(ramPct)} ${Math.round(ramPct)}% ${((tot - fr) / 2 ** 30).toFixed(1)}/${(tot / 2 ** 30).toFixed(1)}G`,
    `${dim('│ Festplatte')} ${bar(dk.pct)} ${Math.round(dk.pct)}% ${dk.mount} ${dk.free.toFixed(0)}G ${dim('frei')}`,
    `${dim('│ Power')} ${bar(bat.pct, 10, true)} ${bat.pct}% ${bat.ac ? 'am Stromnetz' : 'Akkubetrieb'}`,
    `${dim('│ Laufzeit')} ${fmtDur(os.uptime())} ${dim('·')} ${hhmm} ${wd} ${String(now.getDate()).padStart(2, '0')}`,
  ];

  // Rechte Spalte als Block am Terminalrand, linke Kante bündig
  const rw = Math.max(...R.map(vlen));
  const lines = L.map((l, i) => {
    const r = R[i] && R[i] + ' '.repeat(rw - vlen(R[i]));
    if (!r) return l;
    const gap = width - vlen(l) - vlen(r) - 4; // Rand, damit Claude Code nicht kürzt
    if (gap < 2) return l; // zu schmal: rechte Spalte ausblenden
    return l + ' '.repeat(gap) + r;
  });
  process.stdout.write(lines.join('\n') + '\n');
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (buf += d));
process.stdin.on('end', () => {
  let input = {};
  try { input = JSON.parse(buf || '{}'); } catch {}
  main(input);
});
