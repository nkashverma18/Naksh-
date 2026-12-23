import type { JobUi } from './useJob';

export function JobStatus({ ui, doneText }: { ui: JobUi; doneText: string }) {
  if (ui.state === 'idle') return null;
  if (ui.state === 'sending') return <p className="status status-wait" role="status">Sending to the bot…</p>;
  if (ui.state === 'waiting') return <p className="status status-wait" role="status">Waiting for the bot to confirm…</p>;
  if (ui.state === 'failed') return <p className="status status-fail" role="alert">{ui.message}</p>;
  const url = typeof ui.result.messageUrl === 'string' ? ui.result.messageUrl : null;
  return (
    <p className="status status-ok" role="status">
      {doneText} {url && /^https:\/\/(discord\.com|ptb\.discord\.com|canary\.discord\.com)\//.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer">Open message</a> : null}
    </p>
  );
}
