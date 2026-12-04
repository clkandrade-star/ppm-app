'use client';
import { useEffect, useRef } from 'react';

// Confirmation and error messages passed back from server actions via the URL.
// Focus moves to the message so keyboard and screen-reader users hear the result
// (WCAG 2.4.3 Focus Order, 4.1.3 Status Messages).
export default function Messages({ ok, error }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.focus(); }, [ok, error]);
  if (!ok && !error) return null;
  return error ? (
    <div ref={ref} tabIndex={-1} className="alert alert-err" role="alert"><strong>Not saved. </strong>{error}</div>
  ) : (
    <div ref={ref} tabIndex={-1} className="alert alert-ok" role="status"><strong>Saved. </strong>{ok}</div>
  );
}

export function StatusBadge({ label }) {
  const cls = label.startsWith('Complete') ? 'b-ok' : label.startsWith('On hold') ? 'b-err'
    : label === 'In progress' || label === 'In Progress' ? 'b-warn' : 'b-neutral';
  return <span className={`badge ${cls}`}>{label}</span>;
}
