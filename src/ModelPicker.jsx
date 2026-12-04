import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, RefreshCw } from 'lucide-react';
import './ModelPicker.css';

function ModelCatalog({ id, providerId, api, value, disabled, choose }) {
  const [catalog, setCatalog] = useState(null);
  const [phase, setPhase] = useState('reading');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const reply = await api.readModels(providerId);
        if (!active) return;
        if (reply.ok) setCatalog(reply.catalog);
        else setError(reply.error);
      } catch {
        if (active) setError('Could not read the saved model catalog.');
      } finally {
        if (active) setPhase('idle');
      }
    }
    void read();
    return () => { active = false; };
  }, [api, providerId]);

  async function refresh() {
    setPhase('refreshing');
    setError('');
    try {
      const reply = await api.refreshModels(providerId);
      if (reply.ok) setCatalog(reply.catalog);
      else setError(reply.error);
    } catch {
      setError('Could not refresh the model catalog.');
    } finally {
      setPhase('idle');
    }
  }

  const searchTerm = search.trim().toLowerCase();
  const models = catalog?.models ?? [];
  const choices = models.filter(({ id, name }) =>
    id.toLowerCase().includes(searchTerm) || name.toLowerCase().includes(searchTerm));

  return (
    <div className="model-picker-catalog" id={id}>
      <div className="model-picker-controls">
        <input type="search" aria-label="Search models" placeholder="Search models" autoComplete="off"
          value={search} disabled={disabled} onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} />
        <button type="button" className="model-picker-refresh" title="Refresh models" aria-label="Refresh models"
          disabled={disabled || phase !== 'idle'} onClick={refresh}><RefreshCw /></button>
      </div>
      {phase !== 'idle' && <p className="form-note" role="status">
        {phase === 'reading' ? 'Reading saved models…' : 'Refreshing models…'}
      </p>}
      {error && <p className="error" role="alert">{error}</p>}
      {phase === 'idle' && !choices.length && !error && <p className="form-note" role="status">
        {models.length ? 'No matching models.' : catalog ? 'No models found. Enter a model ID manually.' :
          'No saved catalog. Refresh models or enter an ID manually.'}
      </p>}
      {choices.length > 0 && (
        <ul className="model-picker-options" aria-label="Available models">
          {choices.map(({ id, name }) => (
            <li key={id}>
              <button type="button" disabled={disabled} aria-pressed={id === value} onClick={() => choose(id)}>
                <span><strong>{name}</strong>{id !== name && <small>{id}</small>}</span>
                {id === value && <Check aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ModelPicker({ value, onChange, disabled = false, providerId, api, label = 'Model ID', required = true }) {
  const id = useId();
  const input = useRef(null);
  const [expandedFor, setExpandedFor] = useState(null);
  const expanded = providerId != null && expandedFor === providerId;

  const collapse = () => {
    setExpandedFor(null);
    input.current?.focus();
  };

  return (
    <div className="model-picker" onKeyDown={(event) => {
      if (expanded && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        collapse();
      }
    }}>
      <label htmlFor={id}>{label}</label>
      <div className="model-picker-field">
        <input id={id} ref={input} name="model" maxLength={256} autoComplete="off" required={required}
          value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
        {providerId != null && (
          <button type="button" className="model-picker-toggle" aria-expanded={expanded}
            aria-controls={expanded ? `${id}-catalog` : undefined} disabled={disabled}
            onClick={() => expanded ? collapse() : setExpandedFor(providerId)}>
            Browse models <ChevronDown aria-hidden="true" />
          </button>
        )}
      </div>
      {expanded && <ModelCatalog key={providerId} id={`${id}-catalog`} providerId={providerId} api={api} value={value}
        disabled={disabled} choose={(model) => { onChange(model); collapse(); }} />}
    </div>
  );
}
