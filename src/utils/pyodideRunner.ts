export interface RunResult {
  status: 'completed' | 'need_input' | 'error';
  durationMs: number;
  promptText?: string;
  error?: string;
}

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (opts: { batched: (text: string) => void }) => void;
  setStderr: (opts: { batched: (text: string) => void }) => void;
  globals: {
    set: (key: string, value: unknown) => void;
  };
}

declare global {
  interface Window {
    loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideInstance>;
  }
}

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
let pyodidePromise: Promise<PyodideInstance> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (window.loadPyodide) {
        resolve();
      } else {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Failed to load Pyodide')));
      }
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Pyodide from CDN'));
    document.head.appendChild(script);
  });
}

export async function getPyodide(onStatus?: (msg: string) => void): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      onStatus?.('Loading Python WebAssembly runtime (Pyodide)...');
      await loadScript(`${PYODIDE_CDN}pyodide.js`);
      if (!window.loadPyodide) {
        throw new Error('Pyodide loader not available on window.');
      }
      const py = await window.loadPyodide({ indexURL: PYODIDE_CDN });
      onStatus?.('Python 3.12 runtime ready.');
      return py;
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

export async function runPythonInBrowser(
  code: string,
  inputs: string[],
  seed: number,
  callbacks: {
    onStdout: (line: string) => void;
    onStderr: (line: string) => void;
    onStatus?: (msg: string) => void;
  }
): Promise<RunResult> {
  const start = performance.now();
  let inputIdx = 0;
  let pendingPrompt: string | null = null;
  let cleanExit = false;
  let suppressOutput = inputs.length > 0;

  try {
    const py = await getPyodide(callbacks.onStatus);

    py.setStdout({
      batched: (text: string) => {
        if (!suppressOutput) callbacks.onStdout(text);
      },
    });
    py.setStderr({
      batched: (text: string) => {
        if (!suppressOutput) callbacks.onStderr(text);
      },
    });

    py.globals.set('__pyvault_user_code__', code);
    py.globals.set('__pyvault_next_input__', (promptText: string) => {
      if (inputIdx < inputs.length) {
        const val = inputs[inputIdx];
        inputIdx++;
        if (inputIdx === inputs.length) {
          suppressOutput = false;
        }
        return val;
      }
      pendingPrompt = promptText;
      throw new Error('__PYVAULT_NEED_INPUT__');
    });
    py.globals.set('__pyvault_mark_clean_exit__', () => {
      cleanExit = true;
    });

    await py.runPythonAsync(`
import ast, builtins, random

random.seed(${seed})

class _PyVaultNeedInput(BaseException):
    pass

def _pyvault_input(prompt=""):
    try:
        return __pyvault_next_input__(str(prompt))
    except Exception as e:
        if "__PYVAULT_NEED_INPUT__" in str(e):
            raise _PyVaultNeedInput(str(prompt))
        raise

builtins.input = _pyvault_input

class _PyVaultExceptRewriter(ast.NodeTransformer):
    """Rewrite bare 'except:' to 'except Exception:' so _PyVaultNeedInput is never swallowed."""
    def visit_ExceptHandler(self, node):
        self.generic_visit(node)
        if node.type is None:
            node.type = ast.Name(id="Exception", ctx=ast.Load())
        return node

_tree = ast.parse(__pyvault_user_code__, filename="<program>", mode="exec")
_tree = ast.fix_missing_locations(_PyVaultExceptRewriter().visit(_tree))
_compiled = compile(_tree, "<program>", "exec")
_ns = {"__name__": "__main__"}
try:
    exec(_compiled, _ns)
except SystemExit as _e:
    if _e.code in (None, 0):
        __pyvault_mark_clean_exit__()
    else:
        raise
`);

    return {
      status: 'completed',
      durationMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    if (cleanExit) {
      return {
        status: 'completed',
        durationMs: Math.round(performance.now() - start),
      };
    }
    if (pendingPrompt !== null) {
      return {
        status: 'need_input',
        durationMs: Math.round(performance.now() - start),
        promptText: pendingPrompt,
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    callbacks.onStderr(message);
    return {
      status: 'error',
      durationMs: Math.round(performance.now() - start),
      error: message,
    };
  }
}
