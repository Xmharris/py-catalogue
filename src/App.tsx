import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Play,
  Plus,
  Download,
  Sun,
  Moon,
  Terminal,
  Loader2,
  Trash2,
  RotateCcw,
  X,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import catalogData from './data/catalog.json';
import { CATEGORIES, type Category, type PyProgram } from './types';
import { PythonCodeViewer } from './components/PythonCodeViewer';
import { AddProgramModal } from './components/AddProgramModal';
import { runPythonInBrowser } from './utils/pyodideRunner';

const CUSTOM_STORAGE_KEY = 'pyvault_custom_programs_v1';
const THEME_STORAGE_KEY = 'pyvault_theme_v1';

const CATEGORY_CLASS: Record<Category, string> = {
  Algorithms: 'type-algorithms',
  'Data Structures': 'type-structures',
  Games: 'type-games',
  'File Utilities': 'type-utilities',
  'CLI & Mini-Apps': 'type-cli',
};

interface TerminalLine {
  type: 'stdout' | 'stderr' | 'system';
  text: string;
}

export function App() {
  const [customPrograms, setCustomPrograms] = useState<PyProgram[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as PyProgram[]) : [];
    } catch {
      return [];
    }
  });

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Category | 'All'>('All');
  const [showAddModal, setShowAddModal] = useState(false);

  const allPrograms = useMemo<PyProgram[]>(() => {
    return [...customPrograms, ...(catalogData as PyProgram[])];
  }, [customPrograms]);

  const [selectedId, setSelectedId] = useState<string>(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#program=')) {
      return decodeURIComponent(hash.slice('#program='.length));
    }
    return allPrograms[0]?.id ?? '';
  });

  const selectedProgram = useMemo(
    () => allPrograms.find((p) => p.id === selectedId) ?? allPrograms[0] ?? null,
    [allPrograms, selectedId]
  );

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    [selectedProgram?.category ?? 'Algorithms']: true,
  }));

  const toggleGroup = (cat: string) => {
    setOpenGroups((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const [workingCode, setWorkingCode] = useState(selectedProgram?.code ?? '');
  const [runCodeSnapshot, setRunCodeSnapshot] = useState(selectedProgram?.code ?? '');
  const [isRunning, setIsRunning] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [logs, setLogs] = useState<TerminalLine[]>([]);
  const [awaitingPrompt, setAwaitingPrompt] = useState<string | null>(null);
  const [stdinValue, setStdinValue] = useState('');
  const [runInputs, setRunInputs] = useState<string[]>([]);
  const [runSeed, setRunSeed] = useState<number>(() => Date.now());

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);
  const terminalInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(customPrograms));
    } catch {
      // ignore quota errors
    }
  }, [customPrograms]);

  useEffect(() => {
    if (!selectedProgram) return;
    setWorkingCode(selectedProgram.code);
    setAwaitingPrompt(null);
    setStdinValue('');
    setRunInputs([]);
    setLogs([
      {
        type: 'system',
        text: selectedProgram.runnableInBrowser
          ? `Ready to run ${selectedProgram.filename} in browser.`
          : `Note: ${selectedProgram.filename} uses local/network imports (${selectedProgram.imports.join(', ') || 'file I/O'}) and is meant to be downloaded and run locally.`,
      },
    ]);
    window.history.replaceState(null, '', `#program=${encodeURIComponent(selectedProgram.id)}`);
  }, [selectedProgram]);

  useEffect(() => {
    consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs, awaitingPrompt]);

  useEffect(() => {
    if (awaitingPrompt !== null) {
      terminalInputRef.current?.focus();
    }
  }, [awaitingPrompt]);

  const filteredPrograms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPrograms.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.filename.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [allPrograms, search, selectedCategory]);

  const groupedPrograms = useMemo(() => {
    const groups: Array<{ category: Category; items: PyProgram[] }> = [];
    for (const cat of CATEGORIES) {
      const items = filteredPrograms.filter((p) => p.category === cat);
      if (items.length > 0) groups.push({ category: cat, items });
    }
    return groups;
  }, [filteredPrograms]);

  const executeWithInputs = async (codeToRun: string, inputs: string[], seed: number) => {
    if (!selectedProgram) return;
    setIsRunning(true);
    setAwaitingPrompt(null);

    const res = await runPythonInBrowser(codeToRun, inputs, seed, {
      onStdout: (line) => setLogs((prev) => [...prev, { type: 'stdout', text: line }]),
      onStderr: (line) => setLogs((prev) => [...prev, { type: 'stderr', text: line }]),
      onStatus: (msg) => setStatusText(msg),
    });

    setStatusText(null);
    setIsRunning(false);

    if (res.status === 'need_input') {
      setAwaitingPrompt(res.promptText ?? '');
      return;
    }

    setLogs((prev) => [
      ...prev,
      {
        type: 'system',
        text:
          res.status === 'completed'
            ? `Exited with code 0 (${res.durationMs}ms)`
            : `Exited with error (${res.durationMs}ms)`,
      },
    ]);
  };

  const handleRun = async () => {
    if (!selectedProgram || isRunning) return;
    const newSeed = Math.floor(Math.random() * 1_000_000_000);
    const snapshot = workingCode;
    setRunSeed(newSeed);
    setRunCodeSnapshot(snapshot);
    setRunInputs([]);
    setStdinValue('');
    setLogs([{ type: 'system', text: `$ python ${selectedProgram.filename}` }]);
    await executeWithInputs(snapshot, [], newSeed);
  };

  const handleSubmitStdin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (awaitingPrompt === null || isRunning) return;
    const val = stdinValue;
    const promptShown = awaitingPrompt;
    const nextInputs = [...runInputs, val];
    setRunInputs(nextInputs);
    setStdinValue('');
    setAwaitingPrompt(null);
    setLogs((prev) => [...prev, { type: 'stdout', text: `${promptShown}${val}` }]);
    await executeWithInputs(runCodeSnapshot, nextInputs, runSeed);
  };

  const handleCancelStdin = () => {
    if (awaitingPrompt === null) return;
    setAwaitingPrompt(null);
    setStdinValue('');
    setLogs((prev) => [...prev, { type: 'system', text: '^C (Input cancelled)' }]);
  };

  const handleDeleteCustom = (id: string) => {
    setCustomPrograms((prev) => prev.filter((p) => p.id !== id));
    if (selectedId === id && allPrograms.length > 1) {
      const next = allPrograms.find((p) => p.id !== id);
      if (next) setSelectedId(next.id);
    }
  };

  const handleExportCatalog = () => {
    const blob = new Blob([JSON.stringify(allPrograms, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'catalog.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isModified = selectedProgram ? workingCode !== selectedProgram.code : false;

  return (
    <div className="split-app">
      {/* Left Sidebar: Program List */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="brand">
            <Terminal size={18} className="brand-mark" />
            <span className="brand-name">PyVault</span>
            <span className="brand-count">{allPrograms.length}</span>
          </div>
          <div className="sidebar-top-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowAddModal(true)}
              title="Add .py program"
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={handleExportCatalog}
              title="Export catalog.json"
            >
              <Download size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </div>

        <div className="sidebar-filters">
          <div className="sidebar-search">
            <Search size={14} className="search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Filter programs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="clear-btn"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            className="sidebar-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as Category | 'All')}
            aria-label="Filter by category"
          >
            <option value="All">All Categories ({allPrograms.length})</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <nav className="program-nav" aria-label="Python programs">
          {groupedPrograms.length === 0 ? (
            <div className="nav-empty">No matching programs</div>
          ) : (
            groupedPrograms.map((group) => {
              const isOpen =
                Boolean(search.trim()) ||
                selectedCategory !== 'All' ||
                Boolean(openGroups[group.category]);
              return (
                <div key={group.category} className="nav-group">
                  <button
                    type="button"
                    className={`nav-group-header ${CATEGORY_CLASS[group.category]}`}
                    onClick={() => toggleGroup(group.category)}
                    aria-expanded={isOpen}
                  >
                    <span className="nav-group-label">
                      {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      <span>{group.category}</span>
                    </span>
                    <span className="nav-group-count">{group.items.length}</span>
                  </button>
                  {isOpen && (
                    <div className="nav-group-items">
                      {group.items.map((prog) => {
                        const active = selectedProgram?.id === prog.id;
                        return (
                          <button
                            key={prog.id}
                            type="button"
                            className={`nav-item ${active ? 'active' : ''}`}
                            onClick={() => setSelectedId(prog.id)}
                          >
                            <div className="nav-item-title">{prog.name}</div>
                            <div className="nav-item-sub">
                              <span className="mono">{prog.filename}</span>
                              <span>{prog.lines}L</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </nav>
      </aside>

      {/* Right Main Window: Selected Program */}
      <main className="detail-pane">
        {selectedProgram ? (
          <>
            <header className="detail-header">
              <div className="detail-info">
                <div className="detail-meta">
                  <span className={`cat-badge ${CATEGORY_CLASS[selectedProgram.category]}`}>
                    {selectedProgram.category}
                  </span>
                  <span className="mono path-text">{selectedProgram.relativePath}</span>
                </div>
                <h1>{selectedProgram.name}</h1>
                <p>{selectedProgram.description}</p>
              </div>

              <div className="detail-actions">
                {isModified && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setWorkingCode(selectedProgram.code)}
                  >
                    <RotateCcw size={14} />
                    <span>Reset</span>
                  </button>
                )}
                {selectedProgram.isCustom && (
                  <button
                    type="button"
                    className="btn-ghost danger"
                    onClick={() => handleDeleteCustom(selectedProgram.id)}
                    title="Delete custom program"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleRun}
                  disabled={isRunning}
                >
                  {isRunning ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                  <span>{isRunning ? 'Running...' : 'Run'}</span>
                </button>
              </div>
            </header>

            <div className="detail-workspace">
              <div className="detail-code">
                <PythonCodeViewer
                  code={workingCode}
                  filename={selectedProgram.filename}
                  editable
                  onChangeCode={setWorkingCode}
                />
              </div>

              <section className="detail-console">
                <div className="console-bar">
                  <span className="console-title">
                    <Terminal size={13} />
                    <span>Output</span>
                    {statusText && <span className="status-note">• {statusText}</span>}
                  </span>
                  <div className="console-bar-actions">
                    {awaitingPrompt !== null && (
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={handleCancelStdin}
                      >
                        Stop
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        setLogs([]);
                        setAwaitingPrompt(null);
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div
                  className="console-body mono"
                  onClick={() => terminalInputRef.current?.focus()}
                >
                  {logs.map((line, i) => (
                    <div key={i} className={`term-line term-${line.type}`}>
                      {line.text}
                    </div>
                  ))}
                  {awaitingPrompt !== null && (
                    <form className="term-input-row" onSubmit={handleSubmitStdin}>
                      <span className="term-prompt-text">{awaitingPrompt}</span>
                      <input
                        ref={terminalInputRef}
                        type="text"
                        className="term-input mono"
                        value={stdinValue}
                        onChange={(e) => setStdinValue(e.target.value)}
                        placeholder="Type input and press Enter..."
                        autoFocus
                      />
                    </form>
                  )}
                  <div ref={consoleEndRef} />
                </div>
              </section>
            </div>
          </>
        ) : (
          <div className="detail-empty">Select a Python program from the left.</div>
        )}
      </main>

      {showAddModal && (
        <AddProgramModal
          onClose={() => setShowAddModal(false)}
          onAdd={(prog) => {
            setCustomPrograms((prev) => [prog, ...prev]);
            setSelectedId(prog.id);
          }}
        />
      )}
    </div>
  );
}

export default App;
