// Confirmation and error messages passed back from server actions via the URL.
export default function Messages({ ok, error }) {
  return (
    <>
      {ok && <div className="alert alert-ok" role="status"><strong>Saved. </strong>{ok}</div>}
      {error && <div className="alert alert-err" role="alert"><strong>Not saved. </strong>{error}</div>}
    </>
  );
}

export function StatusBadge({ label }) {
  const cls = label.startsWith('Complete') ? 'b-ok' : label.startsWith('On hold') ? 'b-err'
    : label === 'In progress' || label === 'In Progress' ? 'b-warn' : 'b-neutral';
  return <span className={`badge ${cls}`}>{label}</span>;
}
