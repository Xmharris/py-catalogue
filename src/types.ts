export type Category =
  | 'Algorithms'
  | 'Data Structures'
  | 'Games'
  | 'File Utilities'
  | 'CLI & Mini-Apps';

export const CATEGORIES: Category[] = [
  'Algorithms',
  'Data Structures',
  'Games',
  'File Utilities',
  'CLI & Mini-Apps',
];

export interface PyProgram {
  id: string;
  name: string;
  filename: string;
  repo: string;
  relativePath: string;
  category: Category;
  description: string;
  code: string;
  lines: number;
  imports: string[];
  functions: string[];
  classes: string[];
  hasInput: boolean;
  runnableInBrowser: boolean;
  tags: string[];
  featured?: boolean;
  isCustom?: boolean;
}
