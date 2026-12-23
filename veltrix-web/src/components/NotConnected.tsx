import { Icon } from './Icon';

/** Honest placeholder for dashboard areas whose backend is not connected yet. */
export function NotConnected({ title, blurb, needs }: { title: string; blurb: string; needs: string }) {
  return (
    <div className="card notice">
      <Icon name="lock" size={22} />
      <div>
        <h2>{title}</h2>
        <p>{blurb}</p>
        <p className="muted"><strong>Not available yet.</strong> This module needs {needs}. No settings are shown here until they can really be saved and applied by the bot.</p>
      </div>
    </div>
  );
}
