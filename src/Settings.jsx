import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Pencil, Plug2, Plus, X } from 'lucide-react';
import { providerCatalog } from './provider-catalog.mjs';
import { ModelPicker } from './ModelPicker.jsx';
import './ChatSettings.css';

const tokens = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 });

function hostOf(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.host : '';
  } catch {
    return '';
  }
}

function makeForm(provider) {
  return {
    name: provider?.name ?? '',
    baseUrl: provider?.baseUrl ?? '',
    apiKey: '',
    clearKey: false,
    model: provider?.model ?? '',
    temperature: provider?.temperature ?? '',
    maxTokens: provider?.maxTokens ?? '',
  };
}

function ProviderForm({ provider, preset, busy, save, api }) {
  const [form, setForm] = useState(() => makeForm(provider ?? preset));
  const [error, setError] = useState('');
  const change = ({ target }) => {
    setError('');
    setForm((previous) => ({
      ...previous,
      [target.name]: target.type === 'checkbox' ? target.checked : target.value,
      ...(target.name === 'baseUrl' && { clearKey: false }),
    }));
  };
  const host = hostOf(form.baseUrl);
  const changedHost = Boolean(provider?.hasKey && host && host !== hostOf(provider.baseUrl));
  const savedCredentials = provider?.hasKey && form.baseUrl.trim() === provider.baseUrl &&
    !form.apiKey.trim() && !form.clearKey;
  async function submit(event) {
    event.preventDefault();
    const optional = (key) => form[key] === '' ? null : Number(form[key]);
    const reply = await save({
      ...form, id: provider?.id ?? null, temperature: optional('temperature'), maxTokens: optional('maxTokens'),
    });
    if (!reply.ok) setError(reply.error);
  }
  return (
    <form onSubmit={submit} className="provider-form">
      <label>Connection name
        <input name="name" autoComplete="off" required maxLength={100} value={form.name} onChange={change} />
      </label>
      <label>HTTPS Base URL
        <input name="baseUrl" type="url" autoComplete="off" required maxLength={2048}
          placeholder="https://provider.example/v1" value={form.baseUrl} onChange={change} />
      </label>
      {host && <p className="form-note"><b>Receives your key and messages</b> <span className="copyable">{host}</span></p>}
      {changedHost && <p className="form-note">Changing the host removes the saved key. Enter a key for the new host.</p>}
      <label>API key
        <input name="apiKey" type="password" autoComplete="new-password" maxLength={4096}
          disabled={form.clearKey} required={!provider} value={form.apiKey} onChange={change}
          placeholder={provider?.hasKey && !changedHost ? '•••••••• (saved)' : 'Enter API key'} />
      </label>
      {provider?.hasKey === 1 && !changedHost && (
        <label className="check-label">
          <input type="checkbox" name="clearKey" checked={form.clearKey} disabled={Boolean(form.apiKey)} onChange={change} />
          Remove saved key
        </label>
      )}
      <ModelPicker label="Default model ID" value={form.model} onChange={(model) => {
        setError('');
        setForm((previous) => ({ ...previous, model }));
      }} required={false} disabled={busy} providerId={savedCredentials ? provider.id : null} api={api} />
      {!savedCredentials && <p className="form-note">Enter a model ID or save the connection to browse its catalog.</p>}
      <div className="number-fields">
        <label>Temperature
          <input type="number" min="0" max="2" step="any" name="temperature" placeholder="API default"
            value={form.temperature} onChange={change} />
        </label>
        <label>Max output tokens
          <input type="number" min="1" max="2147483647" name="maxTokens" placeholder="API default"
            value={form.maxTokens} onChange={change} />
        </label>
      </div>
      <div className="settings-actions">
        <button type="submit" className="primary" disabled={busy}><Check />Save connection</button>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </form>
  );
}

function SettingsHeading({ title, busy, close, back, headingRef }) {
  return (
    <div className="dialog-heading settings-heading">
      <div className="settings-title">
        {back && (
          <button type="button" className="icon-button settings-back" aria-label="Back" title="Back"
            disabled={busy} onClick={back}><ArrowLeft /></button>
        )}
        <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h2>
      </div>
      <button type="button" className="icon-button" aria-label="Close settings" title="Close settings"
        disabled={busy} onClick={close}><X /></button>
    </div>
  );
}

function Connections({ providers, defaultId, busy, add, edit, setDefault }) {
  const keyed = providers.filter((provider) => provider.hasKey).length;
  return (
    <section className="settings-section">
      <div className="section-heading">
        <h3>Connections</h3>
        <button type="button" className="primary" onClick={add} disabled={busy}><Plus />Add connection</button>
      </div>
      {providers.length === 0 ? <p className="form-note">No connections yet.</p> : (
        <ul className="connection-list">
          {providers.map((provider) => (
            <li className="connection-row" key={provider.id} data-connection-id={provider.id}>
              <button type="button" className="connection-edit" onClick={() => edit(provider.id)}
                aria-label={`Edit connection: ${provider.name}`} disabled={busy}>
                <span className="provider-symbol" aria-hidden="true"><Plug2 /></span>
                <span className="connection-details">
                  <strong className="connection-name" title={provider.name}>{provider.name}</strong>
                  <span className="connection-model" title={provider.model}>
                    {provider.model || 'No model selected'}
                  </span>
                  {!provider.hasKey && <span className="connection-warning">No API key</span>}
                </span>
                <Pencil className="connection-pencil" aria-hidden="true" />
              </button>
              {provider.hasKey === 1 && provider.id === defaultId && <span className="connection-default">Default</span>}
              {keyed > 1 && provider.hasKey && provider.id !== defaultId && (
                <button type="button" className="connection-default text-button" onClick={() => setDefault(provider.id)}
                  aria-label={`Set ${provider.name} as default`} disabled={busy}>Set as default</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Settings({ state, busy, command, close, Modal, api, startAdding = false, onFirstConnection }) {
  const { providers, selected } = state;
  const [view, setView] = useState(() => ({ page: startAdding ? 'catalog' : 'list' }));
  const [notice, setNotice] = useState(null);
  const body = useRef(null);
  const heading = useRef(null);
  const provider = providers.find(({ id }) => id === view.providerId);
  const titles = { list: 'Settings', catalog: 'Provider catalog', create: 'New connection', edit: 'Edit connection' };
  const title = titles[view.page];

  useLayoutEffect(() => {
    body.current.scrollTop = 0;
    heading.current.focus({ preventScroll: true });
  }, [view]);

  function show(next) {
    setNotice(null);
    setView(next);
  }

  async function saveProvider(form) {
    const reply = await command(() => api.saveProvider(form), false);
    if (reply.ok) {
      setView({ page: 'list' });
      setNotice({ text: 'Connection saved.' });
      if (form.id === null && providers.length === 0) await onFirstConnection?.();
    }
    return reply;
  }

  async function setDefault(providerId) {
    const reply = await command(() => api.setDefaultProvider(providerId), false);
    setNotice(reply.ok ? { text: 'Default connection updated.' } : { error: true, text: reply.error });
  }

  return (
    <Modal label="Settings" close={() => { if (!busy) close(); }} wide>
      <SettingsHeading title={title} busy={busy} close={close} headingRef={heading}
        back={view.page === 'list' ? null : () => show({ page: view.page === 'create' ? 'catalog' : 'list' })} />
      <div className="settings-body" ref={body}>
        {view.page === 'list' && (
          <Connections providers={providers} defaultId={selected.providerId} busy={busy}
            add={() => show({ page: 'catalog' })} edit={(providerId) => show({ page: 'edit', providerId })} setDefault={setDefault} />
        )}
        {view.page === 'catalog' && (
          <div className="settings-section">
            <div className="provider-catalog">
              {providerCatalog.map((preset) => (
                <button type="button" className="provider-card" key={preset.name} data-provider={preset.name}
                  aria-label={preset.name} disabled={busy} onClick={() => show({ page: 'create', preset })}>
                  <span className="provider-symbol" aria-hidden="true"><Plug2 /></span>
                  <span className="provider-card-label">
                    <strong>{preset.name}</strong><small>{hostOf(preset.baseUrl)}</small>
                  </span>
                </button>
              ))}
              <button type="button" className="provider-card" data-provider="custom" disabled={busy}
                onClick={() => show({ page: 'create' })}>
                <span className="provider-symbol" aria-hidden="true"><Plus /></span><strong>Custom provider</strong>
              </button>
            </div>
          </div>
        )}
        {(view.page === 'create' || view.page === 'edit') && (
          <div className="settings-section">
            <ProviderForm key={view.page} provider={provider} preset={view.preset} busy={busy} save={saveProvider} api={api} />
          </div>
        )}
        {notice && (
          <div className="settings-section">
            <p className={notice.error ? 'error' : 'form-note'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

function usageValue(value, known, count, format) {
  if (!known) return null;
  return format(value) + (known < count ? ' (partial)' : '');
}

function ChatUsage({ usage }) {
  const items = [
    ['Input tokens', usageValue(usage.inputTokens, usage.inputKnown, usage.requests, tokens.format)],
    ['Output tokens', usageValue(usage.outputTokens, usage.outputKnown, usage.requests, tokens.format)],
    ['Total tokens', usageValue(usage.totalTokens, usage.totalKnown, usage.requests, tokens.format)],
    ['Total cost', usageValue(usage.costs, usage.costKnown, usage.requests, (costs) => costs.map((cost) =>
      money.format(cost.amount) + ' ' + (cost.currency ?? `(currency not specified, ${cost.host})`)).join(' + '))],
  ];
  return (
    <section className="settings-section">
      <h3>Usage</h3>
      <dl className="chat-usage"
        title="Usage across all requests in this chat, including regenerations. Partial totals include only reported data.">
        {items.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="chat-usage-value">{value ?? 'Not available'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PresetFields({ presets, busy, choose, save, rename, remove }) {
  const [selectedId, setSelectedId] = useState(null);
  const [operation, setOperation] = useState(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState(null);
  const selected = presets.find((preset) => preset.id === selectedId);

  function start(action) {
    setOperation(action);
    setName(action === 'rename' ? selected.name : '');
    setNotice(null);
  }

  async function submit() {
    if (busy || !operation || (operation !== 'create' && !selected) || (naming && !name.trim())) return;
    let reply;
    let message;
    if (operation === 'create') {
      reply = await save(null, name.trim());
      message = 'Preset saved.';
      if (reply.ok && reply.savedPresetId != null) setSelectedId(reply.savedPresetId);
    } else if (operation === 'rename') {
      reply = await rename(selected.id, name.trim());
      message = 'Preset renamed.';
    } else if (operation === 'update') {
      reply = await save(selected.id, selected.name);
      message = 'Preset updated.';
    } else {
      reply = await remove(selected.id);
      message = 'Preset deleted.';
      if (reply.ok) setSelectedId(null);
    }
    if (reply.ok) setOperation(null);
    setNotice(reply.ok ? { text: message } : { error: true, text: reply.error });
  }

  const naming = operation === 'create' || operation === 'rename';
  return (
    <section className="chat-presets" aria-label="Presets">
      {presets.length > 0 && (
        <label>Preset
          <select name="presetId" value={selected?.id ?? ''} disabled={busy}
            onChange={(event) => {
              const next = presets.find(({ id }) => id === Number(event.target.value));
              setSelectedId(next?.id ?? null);
              setNotice(null);
              setOperation(null);
              if (next) choose(next);
            }}>
            <option value="">Choose a preset</option>
            {presets.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
      {!operation ? (
        <div className="preset-actions">
          <button type="button" className="text-button" disabled={busy} onClick={() => start('create')}>
            <Plus />Save as preset
          </button>
          {selected && (
            <>
              <button type="button" className="text-button" disabled={busy} onClick={() => start('rename')}>Rename preset</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => start('update')}>Update preset</button>
              <button type="button" className="text-button preset-delete" disabled={busy} onClick={() => start('delete')}>Delete preset</button>
            </>
          )}
        </div>
      ) : (
        <div className="preset-operation">
          {naming && (
            <label>Preset name
              <input name="presetName" maxLength={120} autoComplete="off" disabled={busy}
                value={name} onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void submit();
                  }
                }} />
            </label>
          )}
          {operation === 'update' && <p className="form-note">Replace the settings in <b>{selected?.name}</b> with the values in this form?</p>}
          {operation === 'delete' && <p className="form-note">Delete <b>{selected?.name}</b>? Your chats will keep their settings.</p>}
          <div className="preset-actions">
            <button type="button" className={operation === 'delete' ? 'danger' : 'primary'}
              disabled={busy || (naming && !name.trim())} onClick={submit}>
              {{ create: 'Save preset', rename: 'Save name', update: 'Replace preset', delete: 'Delete preset' }[operation]}
            </button>
            <button type="button" className="text-button" disabled={busy} onClick={() => { setOperation(null); setNotice(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {notice && <p className={notice.error ? 'error' : 'form-note'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    </section>
  );
}

export function ChatSettings({
  chat, providers, presets = [], busy, command, mutatePreset, close, Modal, api, openConnections,
}) {
  const [draft, setDraft] = useState(() => ({
    providerId: chat.providerId,
    model: chat.model ?? '',
    temperature: chat.temperatureOverride ?? '',
    maxTokens: chat.maxTokensOverride ?? '',
    systemInstructions: chat.systemInstructions ?? '',
    assistantName: chat.assistantName ?? '',
  }));
  const [confirmedDestination, setConfirmedDestination] = useState(null);
  const [notice, setNotice] = useState(null);
  const formId = useId();
  const form = useRef(null);
  const target = providers.find(({ id }) => id === draft.providerId);
  const targetHost = hostOf(target?.baseUrl);
  const hostChanged = Boolean(targetHost && targetHost !== hostOf(chat.baseUrl));
  const hostConfirmed = hostChanged && confirmedDestination === target.baseUrl;

  function update(patch) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setNotice(null);
  }

  function setConnection(provider) {
    if (!provider || provider.id === draft.providerId) return;
    setConfirmedDestination(null);
    update({ providerId: provider.id, model: provider.model ?? '' });
  }

  function choosePreset(preset) {
    const { providerId, model, temperature, maxTokens, systemInstructions, assistantName } = preset;
    setConfirmedDestination(null);
    update({
      providerId, model, temperature: temperature ?? '', maxTokens: maxTokens ?? '', systemInstructions, assistantName,
    });
  }

  function parameters() {
    return {
      temperature: draft.temperature === '' ? null : Number(draft.temperature),
      maxTokens: draft.maxTokens === '' ? null : Number(draft.maxTokens),
      systemInstructions: draft.systemInstructions,
      assistantName: draft.assistantName,
    };
  }

  function savePreset(id, name) {
    if (!draft.model.trim()) return { ok: false, error: 'Enter a model ID to save this preset.' };
    if (!['temperature', 'maxTokens'].every((field) => form.current.elements.namedItem(field).reportValidity())) {
      return { ok: false, error: 'Check the generation settings before saving this preset.' };
    }
    return mutatePreset(() => api.savePreset({
      id, name, providerId: target?.id ?? null, model: draft.model, ...parameters(),
    }), false);
  }

  async function apply(event) {
    event.preventDefault();
    if (busy || !target?.hasKey || !draft.model.trim() || (hostChanged && !hostConfirmed)) return;
    const reply = await command(() => api.applyModel(chat.id, target.id, draft.model, {
      ...parameters(), hostConfirmed,
    }), false);
    setNotice(reply.ok ? { text: 'Chat settings saved.' } : { error: true, text: reply.error });
  }

  return (
    <Modal label="Chat settings" close={() => { if (!busy) close(); }} wide>
      <SettingsHeading title="Chat settings" busy={busy} close={close} />
      <div className="settings-body">
        <form id={formId} ref={form} className="settings-section chat-settings-form" onSubmit={apply}>
          <h3 className="chat-settings-name" title={chat.name}>{chat.name}</h3>
          <PresetFields presets={presets} busy={busy} choose={choosePreset} save={savePreset}
            rename={(id, name) => mutatePreset(() => api.renamePreset(id, name), false)}
            remove={(id) => mutatePreset(() => api.deletePreset(id), false)} />
          <div className="chat-connection-config">
            <div className="section-heading">
              {providers.length > 1 ? <label htmlFor="chat-provider">API connection</label> : <span>API connection</span>}
              <button className="text-button" type="button" onClick={openConnections} disabled={busy}>Manage connections</button>
            </div>
            {providers.length > 1 ? (
              <select id="chat-provider" name="providerId" value={target?.id ?? ''} disabled={busy}
                onChange={(event) => setConnection(providers.find(({ id }) => id === Number(event.target.value)))}>
                {!target && <option value="" disabled>Select a connection</option>}
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>{provider.name}{provider.hasKey ? '' : ' (no API key)'}</option>
                ))}
              </select>
            ) : (
              <p className="chat-connection">{target?.name ?? 'No connection selected.'}</p>
            )}
            {target && <p className="form-note copyable">{targetHost}{!target.hasKey ? ' · No API key' : ''}</p>}
            {!target && providers.length === 1 && (
              <button className="text-button use-sole-connection" type="button" disabled={busy}
                onClick={() => setConnection(providers[0])}>Use {providers[0].name}</button>
            )}
          </div>
          {hostChanged && (
            <div className="chat-host-warning">
              <p className="form-note" id="chat-host-warning">Future requests may send this chat’s history to <b>{targetHost}</b>.</p>
              <label className="check-label">
                <input type="checkbox" name="hostConfirmed" checked={hostConfirmed} disabled={busy}
                  aria-describedby="chat-host-warning" onChange={(event) =>
                    setConfirmedDestination(event.target.checked ? target.baseUrl : null)} />
                Allow this chat to use the new host
              </label>
            </div>
          )}
          <ModelPicker label="Chat model ID" value={draft.model} onChange={(model) => update({ model })}
            disabled={busy} providerId={target?.hasKey ? target.id : null} api={api} />
          <label>Assistant display name
            <input name="assistantName" maxLength={100} autoComplete="off" placeholder="Assistant"
              value={draft.assistantName} disabled={busy} onChange={(event) => update({ assistantName: event.target.value })} />
          </label>
          <label>System instructions
            <textarea name="systemInstructions" rows={3} maxLength={16000}
              placeholder="Optional instructions for the model" value={draft.systemInstructions}
              disabled={busy} onChange={(event) => update({ systemInstructions: event.target.value })} />
          </label>
          <div className="number-fields">
            <label>Temperature
              <input name="temperature" type="number" min="0" max="2" step="any"
                aria-describedby="chat-parameter-help"
                placeholder={target?.temperature == null ? 'API default' : String(target.temperature)}
                value={draft.temperature} disabled={busy} onChange={(event) => update({ temperature: event.target.value })} />
            </label>
            <label>Max output tokens
              <input name="maxTokens" type="number" min="1" max="2147483647"
                aria-describedby="chat-parameter-help"
                placeholder={target?.maxTokens == null ? 'API default' : String(target.maxTokens)}
                value={draft.maxTokens} disabled={busy} onChange={(event) => update({ maxTokens: event.target.value })} />
            </label>
          </div>
          <p className="form-note" id="chat-parameter-help">
            Leave blank to use the connection value. If that is also unset, the API default applies.
          </p>
        </form>
        <ChatUsage usage={chat.usage} />
      </div>
      <div className="settings-actions chat-settings-footer">
        <button type="submit" form={formId} className="primary"
          disabled={busy || !target?.hasKey || !draft.model.trim() || (hostChanged && !hostConfirmed)}>
          <Check />Apply to chat
        </button>
        {notice && <p className={notice.error ? 'error' : 'form-note'} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      </div>
    </Modal>
  );
}
