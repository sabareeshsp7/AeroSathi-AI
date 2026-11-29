import { useEffect, useState, type FormEvent } from 'react';

export function ReviewerAccess() {
  const [signedIn, setSignedIn] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    void fetch('/api/reviewer', { signal: abort.signal })
      .then(async (result) => {
        if (result.ok) {
          const status = (await result.json()) as { authenticated?: boolean };
          setSignedIn(status.authenticated === true);
        }
      })
      .catch(() => undefined);
    return () => abort.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const result = await fetch('/api/reviewer', { method: 'POST', body: signedIn ? '' : code });
      if (!result.ok) throw new Error('reviewer_access_failed');
      setSignedIn(!signedIn);
      setCode('');
      setMessage(signedIn ? 'Signed out.' : 'Access enabled for one hour. Retry your request.');
    } catch {
      setMessage('Access could not be updated. Check the reviewer code and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>Reviewer access</h2>
      <p>Use the reviewer code to enable Azure OpenAI, route lookup, and satellite data.</p>
      <form className="row" onSubmit={submit}>
        {!signedIn && (
          <label className="household-field">
            Reviewer code
            <input
              type="password"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={256}
              required
            />
          </label>
        )}
        <button className="button" disabled={busy} type="submit">
          {signedIn ? 'Sign out' : 'Enable reviewer access'}
        </button>
      </form>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
