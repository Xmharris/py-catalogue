import React, { useState } from 'react';
import { Upload, X, FileCode2 } from 'lucide-react';
import { CATEGORIES, type Category, type PyProgram } from '../types';
import { createCustomProgram, titleCaseFromFilename } from '../utils/pythonParser';

interface AddProgramModalProps {
  onClose: () => void;
  onAdd: (program: PyProgram) => void;
}

export const AddProgramModal: React.FC<AddProgramModalProps> = ({ onClose, onAdd }) => {
  const [name, setName] = useState('');
  const [filename, setFilename] = useState('');
  const [category, setCategory] = useState<Category>('CLI & Mini-Apps');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const handleFile = async (file: File) => {
    const text = await file.text();
    setFilename(file.name);
    if (!name) setName(titleCaseFromFilename(file.name));
    setCode(text);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    const prog = createCustomProgram({
      name: name || titleCaseFromFilename(filename || 'untitled.py'),
      filename: filename || 'untitled.py',
      category,
      description,
      code,
    });
    onAdd(prog);
    onClose();
  };

  return (
    <div className="workbench-backdrop" onClick={onClose}>
      <div className="add-modal" onClick={(e) => e.stopPropagation()}>
        <header className="add-modal-header">
          <div className="add-modal-title">
            <FileCode2 size={18} />
            <h3>Add .py Program to Catalogue</h3>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="add-modal-form">
          <div
            className={`dropzone ${dragActive ? 'active' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
          >
            <Upload size={20} />
            <span>Drop a `.py` file here or</span>
            <label className="upload-link">
              browse
              <input
                type="file"
                accept=".py,text/x-python"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }}
              />
            </label>
          </div>

          <div className="form-row">
            <label>
              Program Title
              <input
                type="text"
                placeholder="e.g. Prime Sieve Visualizer"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label>
              Filename
              <input
                type="text"
                placeholder="e.g. prime_sieve.py"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                required
              />
            </label>
          </div>

          <div className="form-row">
            <label>
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Short Description (optional — auto-reads docstring)
              <input
                type="text"
                placeholder="What does this script do?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>

          <label>
            Python Source Code
            <textarea
              className="mono"
              rows={9}
              placeholder={'"""My Python script"""\nprint("Hello from PyVault!")'}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </label>

          <div className="add-modal-footer">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save to Catalogue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
