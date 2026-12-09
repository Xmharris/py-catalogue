import type { Category, PyProgram } from '../types';

const BROWSER_BLOCKED_IMPORTS = new Set([
  'requests',
  'bs4',
  'selenium',
  'playwright',
  'httpx',
  'aiohttp',
  'flask',
  'fastapi',
  'django',
  'tkinter',
  'pygame',
  'subprocess',
]);

export function titleCaseFromFilename(filename: string): string {
  return filename
    .replace(/\.py$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function parsePythonMetadata(code: string) {
  const normalized = code.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n').length;

  const docMatch = normalized.match(/^\s*(?:"""([\s\S]*?)"""|'''([\s\S]*?)''')/);
  const docstring = docMatch
    ? (docMatch[1] || docMatch[2] || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .join(' ')
    : '';

  const imports = new Set<string>();
  const functions: string[] = [];
  const classes: string[] = [];

  for (const line of normalized.split('\n')) {
    const imp1 = line.match(/^\s*import\s+([a-zA-Z0-9_]+)/);
    if (imp1) imports.add(imp1[1]);
    const imp2 = line.match(/^\s*from\s+([a-zA-Z0-9_]+)\s+import/);
    if (imp2) imports.add(imp2[1]);
    const fnMatch = line.match(/^def\s+([a-zA-Z0-9_]+)\s*\(/);
    if (fnMatch) functions.push(fnMatch[1]);
    const clsMatch = line.match(/^class\s+([a-zA-Z0-9_]+)/);
    if (clsMatch) classes.push(clsMatch[1]);
  }

  const importList = [...imports];
  const hasInput = /\binput\s*\(/.test(normalized);
  const runnableInBrowser =
    !importList.some((imp) => BROWSER_BLOCKED_IMPORTS.has(imp)) &&
    !/\bopen\s*\(/.test(normalized);

  return {
    code: normalized,
    lines,
    docstring,
    imports: importList,
    functions,
    classes,
    hasInput,
    runnableInBrowser,
  };
}

export function createCustomProgram(params: {
  name: string;
  filename: string;
  category: Category;
  description: string;
  code: string;
}): PyProgram {
  const meta = parsePythonMetadata(params.code);
  const cleanFilename = params.filename.endsWith('.py')
    ? params.filename
    : `${params.filename}.py`;

  const tags = [params.category.toLowerCase().replace(/\s+&\s+/g, '-').replace(/\s+/g, '-')];
  if (meta.hasInput) tags.push('interactive');
  if (meta.classes.length > 0) tags.push('oop');
  tags.push('custom');

  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: params.name.trim() || titleCaseFromFilename(cleanFilename),
    filename: cleanFilename,
    repo: 'Custom',
    relativePath: `custom/${cleanFilename}`,
    category: params.category,
    description:
      params.description.trim() ||
      meta.docstring ||
      `Custom Python script (${meta.lines} lines).`,
    code: meta.code,
    lines: meta.lines,
    imports: meta.imports,
    functions: meta.functions,
    classes: meta.classes,
    hasInput: meta.hasInput,
    runnableInBrowser: meta.runnableInBrowser,
    tags,
    isCustom: true,
  };
}
