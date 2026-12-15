import React, { useState, useEffect, useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Terminal,
  Folder,
  Settings,
  Globe,
  FileText,
  Calculator,
  Activity,
  Clock,
  Wifi,
  WifiOff,
  Battery,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Power,
  Sparkles,
  Search,
  Lock,
  RotateCcw,
  ArrowUp,
  Download,
} from 'lucide-react';
import { downloadSource } from './lib/download-source';

/* ---------- types ---------- */
type AppId =
  | 'terminal'
  | 'files'
  | 'browser'
  | 'notes'
  | 'calc'
  | 'tasks'
  | 'clock'
  | 'settings';
type N = { t: 'd'; c: Record<string, N> } | { t: 'f'; v: string };
type D = Extract<N, { t: 'd' }>;
type Pwr = 'lock' | 'sleep' | 'off' | 'restart';
interface Win {
  id: number;
  app: AppId;
  arg?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  min: boolean;
  max: boolean;
  snap: '' | 'l' | 'r';
}
interface Cfg {
  wall: number;
  accent: string;
  dark: boolean;
  bright: number;
  vol: number;
  wifi: boolean;
  user: string;
  pass: string;
}
interface Sys {
  fs: D;
  edit: (fn: (r: D) => void) => void;
  open: (a: AppId, arg?: string) => void;
  cfg: Cfg;
  set: (p: Partial<Cfg>) => void;
  wins: Win[];
  close: (id: number) => void;
  notify: (m: string) => void;
  power: (a: Pwr) => void;
  reset: () => void;
}

/* ---------- virtual file system ---------- */
const HOME = '/home/user';
const d = (c: Record<string, N> = {}): D => ({ t: 'd', c });
const f = (v: string): N => ({ t: 'f', v });
const initFs = (): D =>
  d({
    home: d({
      user: d({
        Desktop: d(),
        Documents: d({
          'readme.txt': f(
            'Welcome to CrystOS!\nOpen files with Notes, or use the Terminal.'
          ),
        }),
        Downloads: d(),
        Pictures: d(),
        'todo.txt': f('- build an OS\n- boot it on a real PC\n'),
      }),
    }),
    etc: d({ 'os-release': f('NAME="CrystOS"\nVERSION="1.0"\n') }),
    boot: d({ vmlinuz: f('[binary]') }),
    tmp: d(),
  });
const parts = (p: string) => p.split('/').filter(Boolean);
const get = (r: D, p: string): N | null => {
  let n: N = r;
  for (const s of parts(p)) {
    if (n.t !== 'd' || !n.c[s]) return null;
    n = n.c[s];
  }
  return n;
};
const norm = (cwd: string, p: string) => {
  const st = p.startsWith('/') ? [] : parts(cwd);
  for (const s of parts(p)) {
    if (s === '..') st.pop();
    else if (s !== '.') st.push(s);
  }
  return '/' + st.join('/');
};

/* ---------- constants ---------- */
const APPS: Record<
  AppId,
  { n: string; i: LucideIcon; c: string; w: number; h: number; one?: boolean }
> = {
  terminal: { n: 'Terminal', i: Terminal, c: '#34d399', w: 580, h: 360 },
  files: { n: 'Files', i: Folder, c: '#fbbf24', w: 600, h: 380 },
  browser: { n: 'Browser', i: Globe, c: '#38bdf8', w: 720, h: 460 },
  notes: { n: 'Notes', i: FileText, c: '#f472b6', w: 460, h: 340 },
  calc: {
    n: 'Calculator',
    i: Calculator,
    c: '#fb923c',
    w: 280,
    h: 400,
    one: true,
  },
  tasks: {
    n: 'Task Manager',
    i: Activity,
    c: '#4ade80',
    w: 460,
    h: 340,
    one: true,
  },
  clock: { n: 'Clock', i: Clock, c: '#c084fc', w: 380, h: 440, one: true },
  settings: {
    n: 'Settings',
    i: Settings,
    c: '#a78bfa',
    w: 540,
    h: 400,
    one: true,
  },
};
const IDS = Object.keys(APPS) as AppId[];
const WALLS = [
  'radial-gradient(circle at 20% 20%,#4f46e5 0%,#1e1b4b 45%,#090d16 100%)',
  'radial-gradient(circle at 80% 20%,#0d9488 0%,#0f172a 50%,#020617 100%)',
  'radial-gradient(circle at 50% 0%,#be185d 0%,#1e1b4b 55%,#090d16 100%)',
  'linear-gradient(135deg,#f97316 0%,#be123c 45%,#1e1b4b 100%)',
  'linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#020617 100%)',
];
const ACCENTS = [
  '#38bdf8',
  '#a78bfa',
  '#f472b6',
  '#34d399',
  '#fbbf24',
  '#f87171',
];
const G: React.CSSProperties = {
  background: 'var(--bg)',
  backdropFilter: 'blur(22px)',
  WebkitBackdropFilter: 'blur(22px)',
  border: '1px solid var(--bd)',
  color: 'var(--fg)',
  boxShadow: '0 20px 50px rgba(0,0,0,.35)',
};
const btn: React.CSSProperties = {
  background: 'var(--hv)',
  border: '1px solid var(--bd)',
  color: 'inherit',
  borderRadius: 8,
  padding: '5px 10px',
  cursor: 'pointer',
  fontSize: 12,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
};
const inp: React.CSSProperties = {
  background: 'var(--hv)',
  border: '1px solid var(--bd)',
  color: 'inherit',
  borderRadius: 8,
  padding: '5px 10px',
  outline: 'none',
  fontSize: 12,
};
const WH = 'calc(100vh - 112px)';

function useLocal<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? (JSON.parse(s) as T) : init;
    } catch {
      return init;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  }, [key, v]);
  return [v, setV] as const;
}

/* ---------- small shared pieces ---------- */
function PowerRow({ s }: { s: Sys }) {
  const items: [Pwr, string, LucideIcon][] = [
    ['lock', 'Lock', Lock],
    ['sleep', 'Sleep', Moon],
    ['restart', 'Restart', RotateCcw],
    ['off', 'Shut down', Power],
  ];
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {items.map(([k, l, I]) => (
        <button key={k} style={btn} onClick={() => s.power(k)}>
          <I size={13} />
          {l}
        </button>
      ))}
    </div>
  );
}
function Toggle({ on, click }: { on: boolean; click: () => void }) {
  return (
    <button
      onClick={click}
      style={{
        width: 38,
        height: 22,
        borderRadius: 11,
        border: 'none',
        cursor: 'pointer',
        background: on ? 'var(--ac)' : 'var(--hv)',
        position: 'relative',
      }}
    >
      <span
        style={{
          position: 'absolute',
          top: 3,
          left: on ? 19 : 3,
          width: 16,
          height: 16,
          borderRadius: 8,
          background: '#fff',
          transition: 'left .15s',
        }}
      />
    </button>
  );
}
function CalGrid({ d: dt }: { d: Date }) {
  const first = new Date(dt.getFullYear(), dt.getMonth(), 1).getDay();
  const n = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  const cells: number[] = [
    ...Array<number>(first).fill(0),
    ...Array.from({ length: n }, (_, i) => i + 1),
  ];
  return (
    <div>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>
        {dt.toLocaleDateString([], { month: 'long', year: 'numeric' })}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7,1fr)',
          gap: 2,
          fontSize: 12,
          textAlign: 'center',
        }}
      >
        {'SMTWTFS'.split('').map((c, i) => (
          <div key={i} style={{ opacity: 0.5 }}>
            {c}
          </div>
        ))}
        {cells.map((c, i) => (
          <div
            key={i}
            style={{
              padding: 4,
              borderRadius: 8,
              background: c === dt.getDate() ? 'var(--ac)' : 'transparent',
              color: c === dt.getDate() ? '#0f172a' : undefined,
            }}
          >
            {c || ''}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- boot + login ---------- */
const BOOT_LOG = [
  'Loading kernel 6.1.0-crystos',
  'Mounting root filesystem',
  'Starting NetworkManager',
  'Starting audio service',
  'Starting display server',
  'Launching desktop',
];
function Boot({ done }: { done: () => void }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setP((v) => v + 4), 100);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (p >= 100) done();
  }, [p]); // eslint-disable-line
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#05070d',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 18,
        zIndex: 100,
      }}
    >
      <Sparkles size={46} color="#38bdf8" />
      <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: 2 }}>
        CrystOS
      </div>
      <div
        style={{
          width: 240,
          height: 4,
          borderRadius: 2,
          background: '#1e293b',
        }}
      >
        <div
          style={{
            width: `${Math.min(p, 100)}%`,
            height: '100%',
            borderRadius: 2,
            background: '#38bdf8',
          }}
        />
      </div>
      <div
        style={{
          fontFamily: 'monospace',
          fontSize: 11,
          opacity: 0.6,
          height: 14,
        }}
      >
        {BOOT_LOG[Math.min(BOOT_LOG.length - 1, Math.floor(p / 17))]}
      </div>
    </div>
  );
}
function Login({ s, time, ok }: { s: Sys; time: Date; ok: () => void }) {
  const [pw, setPw] = useState('');
  const [bad, setBad] = useState(false);
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (pw === s.cfg.pass) ok();
    else {
      setBad(true);
      setPw('');
    }
  };
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        zIndex: 90,
        backdropFilter: 'blur(26px)',
        WebkitBackdropFilter: 'blur(26px)',
        background: 'rgba(0,0,0,.35)',
        color: '#fff',
      }}
    >
      <div style={{ fontSize: 64, fontWeight: 200 }}>
        {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div style={{ opacity: 0.7, marginTop: -10 }}>
        {time.toLocaleDateString([], {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}
      </div>
      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          background: 'var(--ac)',
          color: '#0f172a',
          display: 'grid',
          placeItems: 'center',
          fontSize: 30,
          fontWeight: 700,
          marginTop: 20,
        }}
      >
        {s.cfg.user.charAt(0).toUpperCase()}
      </div>
      <div style={{ fontWeight: 600 }}>{s.cfg.user}</div>
      <form onSubmit={go} style={{ display: 'flex', gap: 8 }}>
        {s.cfg.pass && (
          <input
            autoFocus
            type="password"
            placeholder="Password"
            value={pw}
            onChange={(e) => {
              setPw(e.target.value);
              setBad(false);
            }}
            style={{
              ...inp,
              background: 'rgba(255,255,255,.15)',
              color: '#fff',
            }}
          />
        )}
        <button
          type="submit"
          autoFocus={!s.cfg.pass}
          style={{
            ...btn,
            background: 'var(--ac)',
            color: '#0f172a',
            fontWeight: 600,
          }}
        >
          Unlock
        </button>
      </form>
      <div style={{ height: 16, fontSize: 12, color: '#fca5a5' }}>
        {bad ? 'Wrong password. Try again.' : ''}
      </div>
    </div>
  );
}

/* ---------- apps ---------- */
function TermApp({ s }: { s: Sys }) {
  const [cwd, setCwd] = useState(HOME);
  const [lines, setLines] = useState<string[]>([
    'CrystOS terminal. Type "help" for commands.',
  ]);
  const [inp_, setInp] = useState('');
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [lines]);
  const prompt = `${s.cfg.user}@crystos:${
    cwd.startsWith(HOME) ? '~' + cwd.slice(HOME.length) : cwd
  }$`;
  const run = (line: string) => {
    const [c, ...a] = line.trim().split(/\s+/);
    const out: string[] = [];
    const P = (p: string) => norm(cwd, p);
    switch (c) {
      case '':
        return;
      case 'help':
        out.push(
          'help clear ls cd pwd cat mkdir touch rm echo whoami date uname uptime neofetch ps kill open history'
        );
        break;
      case 'clear':
        setLines([]);
        return;
      case 'pwd':
        out.push(cwd);
        break;
      case 'ls': {
        const n = get(s.fs, P(a[0] || '.'));
        if (!n) out.push('ls: no such file or directory');
        else if (n.t === 'f') out.push(a[0]);
        else
          out.push(
            Object.keys(n.c)
              .map((k) => (n.c[k].t === 'd' ? k + '/' : k))
              .join('  ')
          );
        break;
      }
      case 'cd': {
        const p = P(a[0] || HOME);
        const n = get(s.fs, p);
        if (n && n.t === 'd') setCwd(p);
        else out.push('cd: not a directory: ' + (a[0] || ''));
        break;
      }
      case 'cat': {
        const n = get(s.fs, P(a[0] || ''));
        out.push(n && n.t === 'f' ? n.v : 'cat: cannot read ' + (a[0] || ''));
        break;
      }
      case 'mkdir':
      case 'touch': {
        const p = P(a[0] || '');
        const name = parts(p).pop() || '';
        s.edit((r) => {
          const n = get(r, norm(p, '..'));
          if (n && n.t === 'd' && name && !n.c[name])
            n.c[name] = c === 'mkdir' ? d() : f('');
        });
        break;
      }
      case 'rm': {
        const p = P(a[0] || '');
        const name = parts(p).pop() || '';
        s.edit((r) => {
          const n = get(r, norm(p, '..'));
          if (n && n.t === 'd') delete n.c[name];
        });
        break;
      }
      case 'echo': {
        const i = a.indexOf('>');
        if (i < 0) out.push(a.join(' '));
        else {
          const txt = a.slice(0, i).join(' ');
          const p = P(a[i + 1] || '');
          const name = parts(p).pop() || '';
          s.edit((r) => {
            const n = get(r, norm(p, '..'));
            if (n && n.t === 'd' && name) n.c[name] = f(txt + '\n');
          });
        }
        break;
      }
      case 'whoami':
        out.push(s.cfg.user);
        break;
      case 'date':
        out.push(new Date().toString());
        break;
      case 'uname':
        out.push('CrystOS 1.0 6.1.0-crystos x86_64');
        break;
      case 'uptime':
        out.push(`up ${Math.floor(performance.now() / 60000)} min`);
        break;
      case 'neofetch':
        out.push(
          '  ✦ CrystOS 1.0',
          `  User: ${s.cfg.user}`,
          '  Kernel: 6.1.0-crystos',
          '  Shell: cryst-sh',
          `  Apps: ${IDS.length}  Windows: ${s.wins.length}`
        );
        break;
      case 'ps':
        s.wins.forEach((w) => out.push(`${w.id}\t${APPS[w.app].n}`));
        break;
      case 'kill':
        s.close(Number(a[0]));
        break;
      case 'history':
        hist.forEach((h, i) => out.push(`${i + 1}  ${h}`));
        break;
      case 'open': {
        if (a[0] in APPS) s.open(a[0] as AppId);
        else {
          const n = get(s.fs, P(a[0] || ''));
          if (n && n.t === 'f') s.open('notes', P(a[0]));
          else out.push('open: nothing to open');
        }
        break;
      }
      default:
        out.push(`cryst-sh: command not found: ${c}`);
    }
    setLines((l) => [...l, `${prompt} ${line}`, ...out]);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inp_.trim()) setHist((h) => [...h, inp_]);
    setHi(-1);
    if (inp_.trim() === 'clear') setLines([]);
    else run(inp_);
    setInp('');
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowUp' && hist.length) {
      const i = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1);
      setHi(i);
      setInp(hist[i]);
      e.preventDefault();
    }
    if (e.key === 'ArrowDown') {
      const i = hi + 1;
      if (i >= hist.length) {
        setHi(-1);
        setInp('');
      } else {
        setHi(i);
        setInp(hist[i]);
      }
    }
  };
  return (
    <div
      style={{
        fontFamily: 'monospace',
        fontSize: 13,
        padding: 12,
        userSelect: 'text',
      }}
    >
      {lines.map((l, i) => (
        <div
          key={i}
          style={{
            whiteSpace: 'pre-wrap',
            color:
              l.includes('$ ') && l.includes('@crystos')
                ? 'var(--ac)'
                : undefined,
          }}
        >
          {l}
        </div>
      ))}
      <form onSubmit={submit} style={{ display: 'flex', gap: 6 }}>
        <span style={{ color: '#34d399' }}>{prompt}</span>
        <input
          autoFocus
          value={inp_}
          onChange={(e) => setInp(e.target.value)}
          onKeyDown={key}
          spellCheck={false}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: 'inherit',
            font: 'inherit',
          }}
        />
      </form>
      <div ref={end} />
    </div>
  );
}

function FilesApp({ s }: { s: Sys }) {
  const [p, setP] = useState(HOME);
  const [nm, setNm] = useState('');
  const [sel, setSel] = useState('');
  const n = get(s.fs, p);
  const items =
    n && n.t === 'd'
      ? Object.entries(n.c).sort(([a, x], [b, y]) =>
          x.t === y.t ? a.localeCompare(b) : x.t === 'd' ? -1 : 1
        )
      : [];
  const add = (t: 'd' | 'f') => {
    const name = nm.trim();
    if (!name || name.includes('/')) return;
    s.edit((r) => {
      const x = get(r, p);
      if (x && x.t === 'd' && !x.c[name]) x.c[name] = t === 'd' ? d() : f('');
    });
    setNm('');
  };
  const del = () => {
    if (!sel) return;
    s.edit((r) => {
      const x = get(r, p);
      if (x && x.t === 'd') delete x.c[sel];
    });
    setSel('');
  };
  const side: [string, string][] = [
    ['Home', HOME],
    ['Desktop', HOME + '/Desktop'],
    ['Documents', HOME + '/Documents'],
    ['Downloads', HOME + '/Downloads'],
    ['Pictures', HOME + '/Pictures'],
    ['System (/)', '/'],
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: 8,
          alignItems: 'center',
          borderBottom: '1px solid var(--bd)',
          flexWrap: 'wrap',
        }}
      >
        <button
          style={btn}
          title="Up"
          onClick={() => {
            setP(norm(p, '..'));
            setSel('');
          }}
        >
          <ArrowUp size={13} />
        </button>
        <span style={{ fontSize: 12, opacity: 0.8, flex: 1, minWidth: 80 }}>
          {p}
        </span>
        <input
          style={{ ...inp, width: 110 }}
          placeholder="Name"
          value={nm}
          onChange={(e) => setNm(e.target.value)}
        />
        <button style={btn} onClick={() => add('d')}>
          + Folder
        </button>
        <button style={btn} onClick={() => add('f')}>
          + File
        </button>
        <button style={btn} onClick={del} disabled={!sel}>
          Delete
        </button>
      </div>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div
          style={{
            width: 130,
            padding: 8,
            borderRight: '1px solid var(--bd)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            fontSize: 12,
          }}
        >
          {side.map(([l, q]) => (
            <div
              key={q}
              onClick={() => {
                setP(q);
                setSel('');
              }}
              style={{
                padding: '5px 8px',
                borderRadius: 8,
                cursor: 'pointer',
                background: p === q ? 'var(--hv)' : 'transparent',
              }}
            >
              {l}
            </div>
          ))}
        </div>
        <div
          style={{
            flex: 1,
            padding: 10,
            overflow: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill,minmax(88px,1fr))',
            gap: 8,
            alignContent: 'start',
          }}
        >
          {items.map(([name, node]) => (
            <div
              key={name}
              onClick={() => setSel(name)}
              onDoubleClick={() => {
                if (node.t === 'd') {
                  setP(norm(p, name));
                  setSel('');
                } else s.open('notes', norm(p, name));
              }}
              style={{
                padding: 8,
                borderRadius: 10,
                textAlign: 'center',
                fontSize: 12,
                cursor: 'pointer',
                background: sel === name ? 'var(--hv)' : 'transparent',
                border:
                  sel === name
                    ? '1px solid var(--ac)'
                    : '1px solid transparent',
                wordBreak: 'break-all',
              }}
            >
              <div style={{ fontSize: 26 }}>{node.t === 'd' ? '📁' : '📄'}</div>
              {name}
            </div>
          ))}
          {!items.length && (
            <div style={{ opacity: 0.5, fontSize: 12 }}>
              This folder is empty.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NotesApp({ s, w }: { s: Sys; w: Win }) {
  const p = w.arg || HOME + '/notes.txt';
  const n = get(s.fs, p);
  const val = n && n.t === 'f' ? n.v : '';
  const change = (v: string) =>
    s.edit((r) => {
      const dir = get(r, norm(p, '..'));
      const name = parts(p).pop();
      if (dir && dir.t === 'd' && name) dir.c[name] = f(v);
    });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          padding: '6px 12px',
          fontSize: 11,
          opacity: 0.7,
          borderBottom: '1px solid var(--bd)',
        }}
      >
        {p} · {val.trim() ? val.trim().split(/\s+/).length : 0} words · saved
        automatically
      </div>
      <textarea
        value={val}
        onChange={(e) => change(e.target.value)}
        placeholder="Start typing..."
        style={{
          flex: 1,
          background: 'transparent',
          border: 'none',
          outline: 'none',
          resize: 'none',
          color: 'inherit',
          padding: 12,
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: 'inherit',
          userSelect: 'text',
        }}
      />
    </div>
  );
}

const HOME_PAGE =
  '<body style="font-family:system-ui;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;height:100vh;margin:0;text-align:center"><div><h1>✦ CrystOS Browser</h1><p>Type an address above, or pick a bookmark.<br>Some sites refuse to load inside other pages.</p></div></body>';
function BrowserApp({ s }: { s: Sys }) {
  const [url, setUrl] = useState('about:home');
  const [q, setQ] = useState('');
  const go = (v: string) => {
    const t = v.trim();
    if (!t) return;
    setUrl(
      /^https?:\/\//.test(t)
        ? t
        : t.includes('.') && !t.includes(' ')
        ? 'https://' + t
        : 'https://en.m.wikipedia.org/w/index.php?search=' +
          encodeURIComponent(t)
    );
  };
  const marks: [string, string][] = [
    ['Wikipedia', 'https://en.m.wikipedia.org'],
    ['Example', 'https://example.com'],
    ['OpenStreetMap', 'https://www.openstreetmap.org'],
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        style={{
          display: 'flex',
          gap: 6,
          padding: 8,
          borderBottom: '1px solid var(--bd)',
        }}
      >
        <button
          type="button"
          style={btn}
          onClick={() => {
            setUrl('about:home');
            setQ('');
          }}
        >
          Home
        </button>
        <input
          style={{ ...inp, flex: 1 }}
          placeholder="Search or enter address"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="submit"
          style={{
            ...btn,
            background: 'var(--ac)',
            color: '#0f172a',
            fontWeight: 600,
          }}
        >
          Go
        </button>
      </form>
      <div style={{ display: 'flex', gap: 6, padding: '6px 8px' }}>
        {marks.map(([l, u]) => (
          <button
            key={l}
            style={btn}
            onClick={() => {
              setQ(u);
              setUrl(u);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      {!s.cfg.wifi ? (
        <div
          style={{
            flex: 1,
            display: 'grid',
            placeItems: 'center',
            opacity: 0.7,
          }}
        >
          No internet connection. Turn on Wi-Fi in quick settings.
        </div>
      ) : (
        <iframe
          title="browser"
          src={url.startsWith('about:') ? undefined : url}
          srcDoc={url.startsWith('about:') ? HOME_PAGE : undefined}
          style={{ flex: 1, border: 'none', background: '#fff' }}
        />
      )}
    </div>
  );
}

function CalcApp() {
  const [disp, setDisp] = useState('0');
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState('');
  const [fresh, setFresh] = useState(true);
  const calc = (a: number, b: number, o: string) =>
    o === '+'
      ? a + b
      : o === '−'
      ? a - b
      : o === '×'
      ? a * b
      : o === '÷'
      ? a / b
      : b;
  const press = (k: string) => {
    if (/\d/.test(k)) {
      setDisp(fresh || disp === '0' ? k : disp + k);
      setFresh(false);
    } else if (k === '.') {
      if (fresh) {
        setDisp('0.');
        setFresh(false);
      } else if (!disp.includes('.')) setDisp(disp + '.');
    } else if (k === 'C') {
      setDisp('0');
      setAcc(null);
      setOp('');
      setFresh(true);
    } else if (k === '±') setDisp(String(-parseFloat(disp)));
    else if (k === '%') setDisp(String(parseFloat(disp) / 100));
    else {
      const v = parseFloat(disp);
      const r = acc !== null && op && !fresh ? calc(acc, v, op) : v;
      setDisp(String(+r.toPrecision(12)));
      setAcc(k === '=' ? null : r);
      setOp(k === '=' ? '' : k);
      setFresh(true);
    }
  };
  const keys = [
    'C',
    '±',
    '%',
    '÷',
    '7',
    '8',
    '9',
    '×',
    '4',
    '5',
    '6',
    '−',
    '1',
    '2',
    '3',
    '+',
    '0',
    '.',
    '=',
  ];
  return (
    <div
      style={{
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        height: '100%',
      }}
    >
      <div
        style={{
          ...inp,
          fontSize: 30,
          textAlign: 'right',
          padding: '12px 14px',
          overflow: 'hidden',
        }}
      >
        {disp}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4,1fr)',
          gap: 8,
          flex: 1,
        }}
      >
        {keys.map((k) => (
          <button
            key={k}
            onClick={() => press(k)}
            style={{
              ...btn,
              justifyContent: 'center',
              fontSize: 18,
              gridColumn: k === '0' ? 'span 2' : undefined,
              background: /[÷×−+=]/.test(k) ? 'var(--ac)' : 'var(--hv)',
              color: /[÷×−+=]/.test(k) ? '#0f172a' : 'inherit',
            }}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}

function TasksApp({ s }: { s: Sys }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setT((v) => v + 1), 2000);
    return () => clearInterval(i);
  }, []);
  const cpu = (w: Win) => ((w.id * 37 + t * 13) % 17) + 1;
  const total = Math.min(99, 4 + s.wins.reduce((a, w) => a + cpu(w), 0));
  const mem = Math.min(95, 18 + s.wins.length * 6);
  const bar = (l: string, v: number) => (
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 12, marginBottom: 4 }}>
        {l} {v}%
      </div>
      <div style={{ height: 6, borderRadius: 3, background: 'var(--hv)' }}>
        <div
          style={{
            width: v + '%',
            height: '100%',
            borderRadius: 3,
            background: 'var(--ac)',
          }}
        />
      </div>
    </div>
  );
  return (
    <div style={{ padding: 12, fontSize: 13 }}>
      <div style={{ display: 'flex', gap: 16, marginBottom: 14 }}>
        {bar('CPU', total)}
        {bar('Memory', mem)}
      </div>
      {!s.wins.length && (
        <div style={{ opacity: 0.6 }}>No apps are running.</div>
      )}
      {s.wins.map((w) => (
        <div
          key={w.id}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '6px 0',
            borderBottom: '1px solid var(--bd)',
          }}
        >
          <span style={{ width: 30, opacity: 0.5 }}>{w.id}</span>
          <span style={{ flex: 1 }}>{APPS[w.app].n}</span>
          <span style={{ width: 50 }}>{cpu(w)}%</span>
          <button style={btn} onClick={() => s.close(w.id)}>
            End task
          </button>
        </div>
      ))}
    </div>
  );
}

function ClockApp() {
  const [now, setNow] = useState(new Date());
  const [ms, setMs] = useState(0);
  const [run, setRun] = useState(false);
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(i);
  }, []);
  useEffect(() => {
    if (!run) return;
    const i = setInterval(() => setMs((v) => v + 50), 50);
    return () => clearInterval(i);
  }, [run]);
  const sw = `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(
    Math.floor(ms / 1000) % 60
  ).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
  return (
    <div
      style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 44, fontWeight: 200 }}>
          {now.toLocaleTimeString()}
        </div>
        <div style={{ opacity: 0.7 }}>
          {now.toLocaleDateString([], {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}
        </div>
      </div>
      <CalGrid d={now} />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          justifyContent: 'center',
        }}
      >
        <span style={{ fontFamily: 'monospace', fontSize: 22 }}>{sw}</span>
        <button style={btn} onClick={() => setRun(!run)}>
          {run ? 'Stop' : 'Start'}
        </button>
        <button
          style={btn}
          onClick={() => {
            setRun(false);
            setMs(0);
          }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

function SettingsApp({ s }: { s: Sys }) {
  const [tab, setTab] = useState<'look' | 'system'>('look');
  const row = (l: string, c: React.ReactNode) => (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '8px 0',
        fontSize: 13,
        gap: 12,
      }}
    >
      <span>{l}</span>
      {c}
    </div>
  );
  return (
    <div style={{ display: 'flex', height: '100%' }}>
      <div
        style={{
          width: 120,
          padding: 8,
          borderRight: '1px solid var(--bd)',
          fontSize: 13,
        }}
      >
        {(
          [
            ['look', 'Appearance'],
            ['system', 'System'],
          ] as const
        ).map(([k, l]) => (
          <div
            key={k}
            onClick={() => setTab(k)}
            style={{
              padding: '7px 10px',
              borderRadius: 8,
              cursor: 'pointer',
              background: tab === k ? 'var(--hv)' : 'transparent',
            }}
          >
            {l}
          </div>
        ))}
      </div>
      <div style={{ flex: 1, padding: 14, overflow: 'auto' }}>
        {tab === 'look' ? (
          <>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Wallpaper</div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5,1fr)',
                gap: 8,
              }}
            >
              {WALLS.map((w, i) => (
                <button
                  key={i}
                  onClick={() => s.set({ wall: i })}
                  style={{
                    height: 46,
                    borderRadius: 10,
                    background: w,
                    cursor: 'pointer',
                    border:
                      s.cfg.wall === i
                        ? '2px solid var(--ac)'
                        : '1px solid var(--bd)',
                  }}
                />
              ))}
            </div>
            {row(
              'Accent color',
              <div style={{ display: 'flex', gap: 6 }}>
                {ACCENTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => s.set({ accent: a })}
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      background: a,
                      cursor: 'pointer',
                      border: s.cfg.accent === a ? '2px solid #fff' : 'none',
                    }}
                  />
                ))}
              </div>
            )}
            {row(
              'Dark mode',
              <Toggle
                on={s.cfg.dark}
                click={() => s.set({ dark: !s.cfg.dark })}
              />
            )}
            {row(
              'Brightness',
              <input
                type="range"
                min={20}
                max={100}
                value={s.cfg.bright}
                onChange={(e) => s.set({ bright: +e.target.value })}
                style={{ accentColor: 'var(--ac)' }}
              />
            )}
          </>
        ) : (
          <>
            {row(
              'Wi-Fi',
              <Toggle
                on={s.cfg.wifi}
                click={() => s.set({ wifi: !s.cfg.wifi })}
              />
            )}
            {row(
              'Volume',
              <input
                type="range"
                min={0}
                max={100}
                value={s.cfg.vol}
                onChange={(e) => s.set({ vol: +e.target.value })}
                style={{ accentColor: 'var(--ac)' }}
              />
            )}
            {row(
              'Username',
              <input
                style={inp}
                value={s.cfg.user}
                onChange={(e) => s.set({ user: e.target.value || 'user' })}
              />
            )}
            {row(
              'Lock password',
              <input
                style={inp}
                type="password"
                placeholder="None"
                value={s.cfg.pass}
                onChange={(e) => s.set({ pass: e.target.value })}
              />
            )}
            {row(
              'Source code',
              <button style={btn} onClick={downloadSource}>
                <Download size={13} />
                Download .zip
              </button>
            )}
            {row(
              'About',
              <span style={{ opacity: 0.7, fontSize: 12 }}>
                CrystOS 1.0 · kernel 6.1.0-crystos
              </span>
            )}
            {row(
              'Factory reset',
              <button style={{ ...btn, color: '#f87171' }} onClick={s.reset}>
                Erase files and settings
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function AppView({ s, w }: { s: Sys; w: Win }) {
  switch (w.app) {
    case 'terminal':
      return <TermApp s={s} />;
    case 'files':
      return <FilesApp s={s} />;
    case 'browser':
      return <BrowserApp s={s} />;
    case 'notes':
      return <NotesApp s={s} w={w} />;
    case 'calc':
      return <CalcApp />;
    case 'tasks':
      return <TasksApp s={s} />;
    case 'clock':
      return <ClockApp />;
    case 'settings':
      return <SettingsApp s={s} />;
  }
}

/* ---------- the OS ---------- */
export default function App() {
  const [cfg, setCfg] = useLocal<Cfg>('cryst_cfg', {
    wall: 0,
    accent: '#38bdf8',
    dark: true,
    bright: 100,
    vol: 60,
    wifi: true,
    user: 'user',
    pass: '',
  });
  const [fs, setFs] = useLocal<D>('cryst_fs', initFs());
  const [phase, setPhase] = useState<
    'boot' | 'login' | 'desktop' | 'sleep' | 'off'
  >('boot');
  const [wins, setWins] = useState<Win[]>([]);
  const [panel, setPanel] = useState<'' | 'launcher' | 'qs' | 'cal'>('');
  const [ctx, setCtx] = useState<{ x: number; y: number } | null>(null);
  const [toasts, setToasts] = useState<{ id: number; m: string }[]>([]);
  const [time, setTime] = useState(new Date());
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState<AppId | ''>('');
  const [hov, setHov] = useState<AppId | ''>('');
  const [batt, setBatt] = useState(87);
  const z = useRef(10);
  const nid = useRef(1);

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number }>;
    };
    nav
      .getBattery?.()
      .then((b) => setBatt(Math.round(b.level * 100)))
      .catch(() => undefined);
  }, []);

  const set = (p: Partial<Cfg>) => setCfg((c) => ({ ...c, ...p }));
  const edit = (fn: (r: D) => void) =>
    setFs((p) => {
      const n = structuredClone(p);
      fn(n);
      return n;
    });
  const notify = (m: string) => {
    const id = nid.current++;
    setToasts((t) => [...t, { id, m }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  };
  const upd = (id: number, p: Partial<Win>) =>
    setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...p } : w)));
  const focus = (id: number) => {
    const nz = ++z.current;
    setWins((ws) =>
      ws.map((w) => (w.id === id ? { ...w, min: false, z: nz } : w))
    );
  };
  const close = (id: number) => setWins((ws) => ws.filter((w) => w.id !== id));
  const open = (app: AppId, arg?: string) => {
    setPanel('');
    setQuery('');
    const ex = wins.filter((w) => w.app === app);
    if (APPS[app].one && ex.length) {
      focus(ex[ex.length - 1].id);
      return;
    }
    const id = nid.current++;
    const o = (wins.length % 6) * 28;
    const nz = ++z.current;
    setWins((ws) => [
      ...ws,
      {
        id,
        app,
        arg,
        x: 150 + o,
        y: 60 + o,
        w: APPS[app].w,
        h: APPS[app].h,
        z: nz,
        min: false,
        max: false,
        snap: '',
      },
    ]);
  };
  const power = (a: Pwr) => {
    setPanel('');
    setCtx(null);
    if (a === 'restart') {
      setWins([]);
      setPhase('boot');
    } else if (a === 'lock') setPhase('login');
    else {
      if (a === 'off') setWins([]);
      setPhase(a);
    }
  };
  const reset = () => {
    try {
      localStorage.removeItem('cryst_fs');
      localStorage.removeItem('cryst_cfg');
    } catch {
      /* ignore */
    }
    location.reload();
  };
  const sys: Sys = {
    fs,
    edit,
    open,
    cfg,
    set,
    wins,
    close,
    notify,
    power,
    reset,
  };

  const top = wins
    .filter((w) => !w.min)
    .reduce<Win | null>((a, w) => (!a || w.z > a.z ? w : a), null);
  const dockClick = (a: AppId) => {
    const ex = wins.filter((w) => w.app === a);
    if (!ex.length) return open(a);
    const l = ex.reduce((x, y) => (y.z > x.z ? y : x));
    if (l.min) focus(l.id);
    else if (top?.id === l.id) upd(l.id, { min: true });
    else focus(l.id);
  };
  const drag = (w: Win, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    focus(w.id);
    let ox = w.x;
    const oy0 = w.y;
    const sx = e.clientX;
    const sy = e.clientY;
    if (w.max || w.snap) {
      ox = e.clientX - w.w / 2;
      upd(w.id, { max: false, snap: '', x: ox, y: 40 });
    }
    const oy = w.max || w.snap ? 40 : oy0;
    const mv = (ev: MouseEvent) =>
      upd(w.id, {
        x: ox + ev.clientX - sx,
        y: Math.max(34, oy + ev.clientY - sy),
      });
    const up = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', mv);
      window.removeEventListener('mouseup', up);
      if (ev.clientY <= 34) upd(w.id, { max: true });
      else if (ev.clientX <= 4) upd(w.id, { snap: 'l' });
      else if (ev.clientX >= window.innerWidth - 4) upd(w.id, { snap: 'r' });
    };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  };
  const resize = (w: Win, e: React.MouseEvent) => {
    e.stopPropagation();
    const sx = e.clientX;
    const sy = e.clientY;
    const mv = (ev: MouseEvent) =>
      upd(w.id, {
        w: Math.max(280, w.w + ev.clientX - sx),
        h: Math.max(180, w.h + ev.clientY - sy),
      });
    const up = () => {
      window.removeEventListener('mousemove', mv);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', mv);
    window.addEventListener('mouseup', up);
  };
  const geo = (w: Win): React.CSSProperties =>
    w.max
      ? { left: 0, top: 34, width: '100vw', height: WH }
      : w.snap === 'l'
      ? { left: 0, top: 34, width: '50vw', height: WH }
      : w.snap === 'r'
      ? { left: '50vw', top: 34, width: '50vw', height: WH }
      : { left: w.x, top: w.y, width: w.w, height: w.h };

  if (phase === 'off')
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: '#000',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <button
          onClick={() => setPhase('boot')}
          style={{
            padding: '12px 22px',
            borderRadius: 10,
            border: '1px solid #444',
            background: '#111',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          Power on
        </button>
      </div>
    );
  if (phase === 'sleep')
    return (
      <div
        tabIndex={0}
        autoFocus
        onMouseDown={() => setPhase('login')}
        onKeyDown={() => setPhase('login')}
        style={{ position: 'fixed', inset: 0, background: '#000' }}
      />
    );

  const vars = {
    '--bg': cfg.dark ? 'rgba(15,23,42,.62)' : 'rgba(255,255,255,.66)',
    '--fg': cfg.dark ? '#f1f5f9' : '#0f172a',
    '--bd': cfg.dark ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.12)',
    '--hv': cfg.dark ? 'rgba(255,255,255,.1)' : 'rgba(0,0,0,.08)',
    '--ac': cfg.accent,
  } as React.CSSProperties;
  const shown = IDS.filter((a) =>
    APPS[a].n.toLowerCase().includes(query.toLowerCase())
  );
  const clock = time.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const backdrop = (close_: () => void) => (
    <div
      onMouseDown={close_}
      onContextMenu={(e) => {
        e.preventDefault();
        close_();
      }}
      style={{ position: 'absolute', inset: 0, zIndex: 6500 }}
    />
  );

  return (
    <div
      style={{
        ...vars,
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
        fontFamily: 'system-ui,sans-serif',
        userSelect: 'none',
        color: 'var(--fg)',
        background: '#000',
      }}
    >
      <div
        onContextMenu={(e) => {
          e.preventDefault();
          if (phase === 'desktop') setCtx({ x: e.clientX, y: e.clientY });
        }}
        onMouseDown={() => setSel('')}
        style={{
          position: 'absolute',
          inset: 0,
          background: WALLS[cfg.wall],
          transition: 'background .6s',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: '#000',
          opacity: ((100 - cfg.bright) / 100) * 0.7,
          pointerEvents: 'none',
          zIndex: 9999,
        }}
      />

      {phase === 'boot' && <Boot done={() => setPhase('login')} />}
      {phase === 'login' && (
        <Login
          s={sys}
          time={time}
          ok={() => {
            setPhase('desktop');
            notify('Welcome, ' + cfg.user);
          }}
        />
      )}

      {phase === 'desktop' && (
        <>
          {/* top bar */}
          <div
            style={{
              ...G,
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 34,
              borderRadius: 0,
              border: 'none',
              borderBottom: '1px solid var(--bd)',
              boxShadow: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 12px',
              fontSize: 13,
              zIndex: 7000,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                onClick={() => setPanel(panel === 'launcher' ? '' : 'launcher')}
                style={{
                  ...btn,
                  border: 'none',
                  background:
                    panel === 'launcher' ? 'var(--hv)' : 'transparent',
                  fontWeight: 700,
                }}
              >
                <Sparkles size={15} color="var(--ac)" />
                CrystOS
              </button>
              <span style={{ opacity: 0.8 }}>
                {top ? APPS[top.app].n : 'Desktop'}
              </span>
            </div>
            <button
              onClick={() => setPanel(panel === 'cal' ? '' : 'cal')}
              style={{
                ...btn,
                border: 'none',
                background: 'transparent',
                position: 'absolute',
                left: '50%',
                transform: 'translateX(-50%)',
              }}
            >
              {time.toLocaleDateString([], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}{' '}
              {clock}
            </button>
            <button
              onClick={() => setPanel(panel === 'qs' ? '' : 'qs')}
              style={{
                ...btn,
                border: 'none',
                background: panel === 'qs' ? 'var(--hv)' : 'transparent',
                gap: 10,
              }}
            >
              {cfg.wifi ? <Wifi size={14} /> : <WifiOff size={14} />}
              {cfg.vol ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <Battery size={14} />
                {batt}%
              </span>
            </button>
          </div>

          {/* desktop icons */}
          <div
            style={{
              position: 'absolute',
              top: 46,
              left: 14,
              bottom: 100,
              display: 'flex',
              flexDirection: 'column',
              flexWrap: 'wrap',
              gap: 10,
              alignContent: 'flex-start',
              zIndex: 5,
            }}
          >
            {IDS.map((a) => {
              const I = APPS[a].i;
              return (
                <div
                  key={a}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setSel(a);
                  }}
                  onDoubleClick={() => open(a)}
                  style={{
                    width: 76,
                    padding: '6px 0',
                    borderRadius: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer',
                    background:
                      sel === a ? 'rgba(255,255,255,.18)' : 'transparent',
                  }}
                >
                  <div
                    style={{
                      ...G,
                      width: 44,
                      height: 44,
                      borderRadius: 13,
                      display: 'grid',
                      placeItems: 'center',
                      color: APPS[a].c,
                    }}
                  >
                    <I size={20} />
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      color: '#fff',
                      textShadow: '0 1px 4px rgba(0,0,0,.9)',
                    }}
                  >
                    {APPS[a].n}
                  </span>
                </div>
              );
            })}
          </div>

          {/* windows */}
          {wins.map((w) => {
            const m = APPS[w.app];
            const I = m.i;
            const tile = w.max || !!w.snap;
            return (
              <div
                key={w.id}
                onMouseDown={() => {
                  focus(w.id);
                  setPanel('');
                }}
                style={{
                  ...G,
                  position: 'absolute',
                  ...geo(w),
                  zIndex: w.z,
                  display: w.min ? 'none' : 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  borderRadius: tile ? 0 : 14,
                  opacity: top?.id === w.id ? 1 : 0.93,
                }}
              >
                <div
                  onMouseDown={(e) => drag(w, e)}
                  onDoubleClick={() => upd(w.id, { max: !w.max, snap: '' })}
                  style={{
                    height: 38,
                    flexShrink: 0,
                    padding: '0 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    background: 'var(--hv)',
                    cursor: 'grab',
                  }}
                >
                  <div style={{ display: 'flex', gap: 7 }}>
                    <button
                      title="Close"
                      onClick={() => close(w.id)}
                      style={{
                        background: '#ef4444',
                        border: 'none',
                        borderRadius: '50%',
                        width: 12,
                        height: 12,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                    <button
                      title="Minimize"
                      onClick={() => upd(w.id, { min: true })}
                      style={{
                        background: '#f59e0b',
                        border: 'none',
                        borderRadius: '50%',
                        width: 12,
                        height: 12,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                    <button
                      title="Maximize"
                      onClick={() => upd(w.id, { max: !w.max, snap: '' })}
                      style={{
                        background: '#10b981',
                        border: 'none',
                        borderRadius: '50%',
                        width: 12,
                        height: 12,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                  </div>
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    <I size={14} color={m.c} />
                    {m.n}
                  </span>
                </div>
                <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
                  <AppView s={sys} w={w} />
                </div>
                {!tile && (
                  <div
                    onMouseDown={(e) => resize(w, e)}
                    style={{
                      position: 'absolute',
                      right: 0,
                      bottom: 0,
                      width: 16,
                      height: 16,
                      cursor: 'nwse-resize',
                    }}
                  />
                )}
              </div>
            );
          })}

          {/* dock */}
          <div
            style={{
              ...G,
              position: 'absolute',
              bottom: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 22,
              display: 'flex',
              gap: 10,
              alignItems: 'flex-end',
              zIndex: 5000,
            }}
          >
            {IDS.map((a) => {
              const I = APPS[a].i;
              const run = wins.some((w) => w.app === a);
              return (
                <div
                  key={a}
                  title={APPS[a].n}
                  onMouseEnter={() => setHov(a)}
                  onMouseLeave={() => setHov('')}
                  onClick={() => dockClick(a)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 11,
                      display: 'grid',
                      placeItems: 'center',
                      background: 'var(--hv)',
                      color: APPS[a].c,
                      transition: 'transform .12s',
                      transform:
                        hov === a ? 'scale(1.35) translateY(-6px)' : 'none',
                    }}
                  >
                    <I size={20} />
                  </div>
                  <div
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      background: run ? 'var(--fg)' : 'transparent',
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* launcher */}
          {panel === 'launcher' && (
            <>
              {backdrop(() => setPanel(''))}
              <div
                style={{
                  ...G,
                  position: 'absolute',
                  top: 40,
                  left: 10,
                  width: 340,
                  borderRadius: 16,
                  padding: 14,
                  zIndex: 7100,
                }}
              >
                <div style={{ position: 'relative', marginBottom: 12 }}>
                  <Search
                    size={14}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: 8,
                      opacity: 0.6,
                    }}
                  />
                  <input
                    autoFocus
                    placeholder="Search apps"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && shown[0]) open(shown[0]);
                    }}
                    style={{
                      ...inp,
                      width: '100%',
                      boxSizing: 'border-box',
                      paddingLeft: 30,
                    }}
                  />
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4,1fr)',
                    gap: 8,
                    marginBottom: 14,
                  }}
                >
                  {shown.map((a) => {
                    const I = APPS[a].i;
                    return (
                      <div
                        key={a}
                        onClick={() => open(a)}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                          padding: 8,
                          borderRadius: 10,
                          cursor: 'pointer',
                          fontSize: 11,
                          textAlign: 'center',
                        }}
                      >
                        <I size={22} color={APPS[a].c} />
                        {APPS[a].n}
                      </div>
                    );
                  })}
                  {!shown.length && (
                    <div
                      style={{
                        gridColumn: 'span 4',
                        opacity: 0.6,
                        fontSize: 12,
                      }}
                    >
                      No apps match "{query}".
                    </div>
                  )}
                </div>
                <PowerRow s={sys} />
              </div>
            </>
          )}

          {/* quick settings */}
          {panel === 'qs' && (
            <>
              {backdrop(() => setPanel(''))}
              <div
                style={{
                  ...G,
                  position: 'absolute',
                  top: 40,
                  right: 10,
                  width: 290,
                  borderRadius: 16,
                  padding: 14,
                  zIndex: 7100,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    style={{
                      ...btn,
                      flex: 1,
                      justifyContent: 'center',
                      background: cfg.wifi ? 'var(--ac)' : 'var(--hv)',
                      color: cfg.wifi ? '#0f172a' : 'inherit',
                    }}
                    onClick={() => {
                      set({ wifi: !cfg.wifi });
                      notify(cfg.wifi ? 'Wi-Fi turned off' : 'Wi-Fi connected');
                    }}
                  >
                    {cfg.wifi ? <Wifi size={13} /> : <WifiOff size={13} />}Wi-Fi
                  </button>
                  <button
                    style={{
                      ...btn,
                      flex: 1,
                      justifyContent: 'center',
                      background: cfg.dark ? 'var(--ac)' : 'var(--hv)',
                      color: cfg.dark ? '#0f172a' : 'inherit',
                    }}
                    onClick={() => set({ dark: !cfg.dark })}
                  >
                    {cfg.dark ? <Moon size={13} /> : <Sun size={13} />}
                    {cfg.dark ? 'Dark' : 'Light'}
                  </button>
                </div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <Volume2 size={14} />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={cfg.vol}
                    onChange={(e) => set({ vol: +e.target.value })}
                    style={{ flex: 1, accentColor: 'var(--ac)' }}
                  />
                </label>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <Sun size={14} />
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={cfg.bright}
                    onChange={(e) => set({ bright: +e.target.value })}
                    style={{ flex: 1, accentColor: 'var(--ac)' }}
                  />
                </label>
                <button
                  style={{ ...btn, justifyContent: 'center' }}
                  onClick={() => open('settings')}
                >
                  <Settings size={13} />
                  All settings
                </button>
                <PowerRow s={sys} />
              </div>
            </>
          )}

          {/* calendar */}
          {panel === 'cal' && (
            <>
              {backdrop(() => setPanel(''))}
              <div
                style={{
                  ...G,
                  position: 'absolute',
                  top: 40,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  width: 270,
                  borderRadius: 16,
                  padding: 14,
                  zIndex: 7100,
                }}
              >
                <CalGrid d={time} />
              </div>
            </>
          )}

          {/* desktop context menu */}
          {ctx && (
            <>
              {backdrop(() => setCtx(null))}
              <div
                style={{
                  ...G,
                  position: 'absolute',
                  left: ctx.x,
                  top: ctx.y,
                  width: 180,
                  borderRadius: 12,
                  padding: 6,
                  zIndex: 7100,
                  fontSize: 13,
                }}
              >
                {(
                  [
                    ['Open Terminal', () => open('terminal')],
                    ['Open Files', () => open('files')],
                    [
                      'Next wallpaper',
                      () => set({ wall: (cfg.wall + 1) % WALLS.length }),
                    ],
                    ['Settings', () => open('settings')],
                    ['Lock screen', () => power('lock')],
                  ] as [string, () => void][]
                ).map(([l, fn]) => (
                  <div
                    key={l}
                    onClick={() => {
                      setCtx(null);
                      fn();
                    }}
                    style={{
                      padding: '7px 10px',
                      borderRadius: 8,
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = 'var(--hv)')
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = 'transparent')
                    }
                  >
                    {l}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* notifications */}
          <div
            style={{
              position: 'absolute',
              top: 42,
              right: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              zIndex: 7500,
              pointerEvents: 'none',
            }}
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                style={{
                  ...G,
                  padding: '10px 14px',
                  borderRadius: 12,
                  fontSize: 13,
                  borderLeft: '3px solid var(--ac)',
                }}
              >
                {t.m}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
