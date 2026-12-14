import React, { useEffect, useState } from 'react';
import { apiRequest, API_BASE_URL } from '../services/apiClient';
import './live.css';

export const api = (path, options) => apiRequest('/api' + path, options);
export const money = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
export const day = (value) => (value ? new Date(value).toLocaleDateString('en-IN') : '—');
export const media = (path) =>
  path?.startsWith('/uploads/public/')
    ? API_BASE_URL + path
    : /^https?:\/\//.test(path)
      ? path
      : null;

export function useResource(path) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({});
  const reload = () => setRevision((n) => n + 1);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const signal = controller.signal;
    api(path, { signal })
      .then((data) => {
        if (!signal.aborted) setState({ path, data });
      })
      .catch((error) => {
        if (!signal.aborted) setState({ path, error: error.message });
      });
    return () => controller.abort();
  }, [path, revision]);
  const { data, error } = state.path === path ? state : {};
  const pending = error ? (
    <p role="alert">
      {error} <button onClick={reload}>Retry</button>
    </p>
  ) : data === undefined ? (
    <p role="status">Loading…</p>
  ) : null;
  return { data, pending, reload };
}

export function Records({
  path,
  children,
  select = (data) => data,
  header,
  empty = 'No records yet.',
}) {
  const { data, pending, reload } = useResource(path);
  if (pending) return pending;
  const rows = select(data);
  return (
    <>
      {header?.(data, reload)}
      <div className="live-list">
        {rows.length ? (
          rows.map((row, i) => (
            <article key={row.id ?? row.match_id ?? row.userId ?? i}>
              {children(row, reload)}
            </article>
          ))
        ) : (
          <p>{empty}</p>
        )}
      </div>
    </>
  );
}

export function Action({
  path,
  method = 'POST',
  body,
  done,
  label,
  children,
  confirm,
  run,
  multipart,
  reset = false,
}) {
  const [result, setResult] = useState({});
  async function submit(event) {
    event.preventDefault();
    if (result.busy || (confirm && !window.confirm(confirm))) return;
    const form = event.currentTarget;
    setResult({ busy: true });
    try {
      const fields = new FormData(form);
      for (const [key, value] of [...fields]) {
        if (value instanceof File && !value.name) fields.delete(key);
      }
      const values = Object.fromEntries(fields);
      for (const input of form.elements) {
        if (input.type === 'number' && input.value !== '') values[input.name] = input.valueAsNumber;
        if (input.type === 'checkbox') values[input.name] = input.checked;
      }
      const payload = multipart
        ? fields
        : typeof body === 'function'
          ? body(values)
          : { ...values, ...body };
      const data = run
        ? await run(payload)
        : await api(path, { method, body: method === 'DELETE' ? null : payload });
      if (reset) form.reset();
      setResult({ success: true });
      done?.(data);
    } catch (err) {
      setResult({ error: err.message });
    }
  }
  return (
    <form className="live-action" onSubmit={submit}>
      {children}
      <button disabled={result.busy}>{result.busy ? 'Working…' : label}</button>
      {result.error && <span role="alert">{result.error}</span>}
      {result.success && <small role="status">Done</small>}
    </form>
  );
}

export function Field({ name, label, options, value, type = 'text', required = true, ...props }) {
  const attrs = { name, required, defaultValue: value ?? '', ...props };
  return (
    <label>
      {label || name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
      {options ? (
        <select {...attrs}>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      ) : (
        <input type={type} {...attrs} />
      )}
    </label>
  );
}

export function Decision({ path, choices, done, field = 'decision', extra }) {
  return (
    <div className="live-actions">
      {choices.map((choice) => (
        <Action
          key={choice}
          path={path}
          method="PATCH"
          label={choice}
          done={done}
          body={{ [field]: choice, ...extra }}
          confirm={'Set status to ' + choice + '?'}
        />
      ))}
    </div>
  );
}
