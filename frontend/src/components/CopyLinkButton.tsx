import React, { useEffect, useState } from 'react';

export default function CopyLinkButton({ shareToken }: { shareToken: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    if (status === 'idle') return;

    const timer = window.setTimeout(() => setStatus('idle'), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyLink() {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard is not available');
      }
      await navigator.clipboard.writeText(`${window.location.origin}/exam/${shareToken}`);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }

  return (
    <>
      <button type="button" className="btn-ghost" onClick={copyLink}>Copy exam link</button>
      {status === 'copied' && <span role="status">Copied</span>}
      {status === 'error' && <span className="error" role="alert">Failed to copy link</span>}
    </>
  );
}
