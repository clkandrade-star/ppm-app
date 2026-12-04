'use client';
export default function Error({ reset }) {
  return (
    <div className="alert alert-err" role="alert">
      <h1>Something went wrong</h1>
      <p>The application could not load data from the database. Check the connection and try again.</p>
      <button onClick={() => reset()}>Try again</button>
    </div>
  );
}
