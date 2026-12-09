import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Edit3, Eye } from 'lucide-react';

interface PythonCodeViewerProps {
  code: string;
  filename: string;
  editable?: boolean;
  onChangeCode?: (next: string) => void;
}

const KEYWORDS = new Set([
  'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
  'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
  'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal',
  'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
]);

const BUILTINS = new Set([
  'print', 'input', 'len', 'range', 'int', 'str', 'float', 'bool', 'list',
  'dict', 'set', 'tuple', 'enumerate', 'zip', 'map', 'filter', 'sorted',
  'reversed', 'sum', 'min', 'max', 'abs', 'round', 'any', 'all', 'open',
  'isinstance', 'type', 'super', 'Exception', 'ValueError', 'TypeError',
]);

type TokenType = 'comment' | 'string' | 'keyword' | 'builtin' | 'number' | 'decorator' | 'plain';

function tokenizeLine(line: string): Array<{ text: string; type: TokenType }> {
  const tokens: Array<{ text: string; type: TokenType }> = [];
  let i = 0;

  while (i < line.length) {
    // Comment
    if (line[i] === '#') {
      tokens.push({ text: line.slice(i), type: 'comment' });
      break;
    }

    // Decorator
    if (line[i] === '@' && (i === 0 || /\s/.test(line[i - 1]))) {
      const m = line.slice(i).match(/^@[a-zA-Z_][a-zA-Z0-9_.]*/);
      if (m) {
        tokens.push({ text: m[0], type: 'decorator' });
        i += m[0].length;
        continue;
      }
    }

    // String literal (single, double, or f/r/b prefix)
    if (
      line[i] === '"' ||
      line[i] === "'" ||
      (/[frbFRB]/.test(line[i]) && (line[i + 1] === '"' || line[i + 1] === "'"))
    ) {
      let start = i;
      if (/[frbFRB]/.test(line[i])) i++;
      const quote = line[i];
      const triple = line.slice(i, i + 3) === quote.repeat(3);
      i += triple ? 3 : 1;
      while (i < line.length) {
        if (line[i] === '\\') {
          i += 2;
          continue;
        }
        if (triple) {
          if (line.slice(i, i + 3) === quote.repeat(3)) {
            i += 3;
            break;
          }
        } else if (line[i] === quote) {
          i += 1;
          break;
        }
        i++;
      }
      tokens.push({ text: line.slice(start, i), type: 'string' });
      continue;
    }

    // Number
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      const m = line.slice(i).match(/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)/);
      if (m) {
        tokens.push({ text: m[0], type: 'number' });
        i += m[0].length;
        continue;
      }
    }

    // Identifier / Keyword / Builtin
    if (/[a-zA-Z_]/.test(line[i])) {
      const m = line.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      if (m) {
        const word = m[0];
        let type: TokenType = 'plain';
        if (KEYWORDS.has(word)) type = 'keyword';
        else if (BUILTINS.has(word)) type = 'builtin';
        tokens.push({ text: word, type });
        i += word.length;
        continue;
      }
    }

    // Plain character run
    let end = i + 1;
    while (
      end < line.length &&
      line[end] !== '#' &&
      line[end] !== '"' &&
      line[end] !== "'" &&
      line[end] !== '@' &&
      !/[a-zA-Z0-9_]/.test(line[end])
    ) {
      end++;
    }
    tokens.push({ text: line.slice(i, end), type: 'plain' });
    i = end;
  }

  return tokens;
}

export const PythonCodeViewer: React.FC<PythonCodeViewerProps> = ({
  code,
  filename,
  editable = false,
  onChangeCode,
}) => {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    setIsEditing(false);
  }, [filename]);

  const lines = useMemo(() => code.split('\n'), [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframe contexts
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="code-viewer">
      <div className="code-viewer-toolbar">
        <div className="code-viewer-meta">
          <span className="mono">{filename}</span>
          <span className="dot">•</span>
          <span>{lines.length} lines</span>
        </div>
        <div className="code-viewer-actions">
          {editable && onChangeCode && (
            <button
              type="button"
              className={`btn-ghost btn-sm ${isEditing ? 'active' : ''}`}
              onClick={() => setIsEditing((v) => !v)}
              title={isEditing ? 'Switch to highlighted view' : 'Edit code to test changes'}
            >
              {isEditing ? <Eye size={14} /> : <Edit3 size={14} />}
              <span>{isEditing ? 'View' : 'Edit'}</span>
            </button>
          )}
          <button type="button" className="btn-ghost btn-sm" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={handleDownload}>
            <Download size={14} />
            <span>Download .py</span>
          </button>
        </div>
      </div>

      {isEditing && onChangeCode ? (
        <textarea
          className="code-editor-textarea mono"
          value={code}
          onChange={(e) => onChangeCode(e.target.value)}
          spellCheck={false}
        />
      ) : (
        <div className="code-scroll">
          <table className="code-table mono">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx}>
                  <td className="line-num">{idx + 1}</td>
                  <td className="line-code">
                    {line.length === 0 ? (
                      '\u00A0'
                    ) : (
                      tokenizeLine(line).map((tok, tIdx) => (
                        <span key={tIdx} className={`tok-${tok.type}`}>
                          {tok.text}
                        </span>
                      ))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
