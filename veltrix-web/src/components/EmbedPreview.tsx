export interface EmbedState {
  title: string; description: string; color: string; authorName: string; authorIcon: string; footerText: string; footerIcon: string;
  thumbnail: string; image: string; timestamp: boolean; fields: Array<{ name: string; value: string; inline: boolean }>;
}
export interface ItemState { label: string; emoji: string; url: string; responseTitle: string; responseDescription: string }

const safeUrl = (u: string) => (/^https?:\/\/\S+$/i.test(u) ? u : '');

/** Discord-style embed preview. Text is rendered as plain text (never HTML). */
export function EmbedPreview({ embed, mode, items }: { embed: EmbedState; mode: 'dropdown' | 'buttons'; items: ItemState[] }) {
  const empty = !embed.title && !embed.description && !embed.image && !embed.thumbnail && embed.fields.length === 0 && !embed.authorName;
  return (
    <div className="dc-message">
      <div className="dc-embed" style={{ borderLeftColor: /^#[0-9a-fA-F]{6}$/.test(embed.color) ? embed.color : '#8b5cf6' }}>
        {empty ? <p className="muted">Your embed is empty. Fill in the form to see it here.</p> : (
          <>
            {embed.authorName && (
              <div className="dc-author">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {safeUrl(embed.authorIcon) && <img src={safeUrl(embed.authorIcon)} alt="" width={22} height={22} />}{embed.authorName}
              </div>
            )}
            <div className="dc-body">
              <div>
                {embed.title && <div className="dc-title">{embed.title}</div>}
                {embed.description && <div className="dc-desc">{embed.description}</div>}
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {safeUrl(embed.thumbnail) && <img className="dc-thumb" src={safeUrl(embed.thumbnail)} alt="" />}
            </div>
            {embed.fields.length > 0 && (
              <div className="dc-fields">
                {embed.fields.map((f, i) => (
                  <div key={i} className={f.inline ? 'dc-field inline' : 'dc-field'}><strong>{f.name}</strong><span>{f.value}</span></div>
                ))}
              </div>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {safeUrl(embed.image) && <img className="dc-image" src={safeUrl(embed.image)} alt="" />}
            {(embed.footerText || embed.timestamp) && (
              <div className="dc-footer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {safeUrl(embed.footerIcon) && <img src={safeUrl(embed.footerIcon)} alt="" width={18} height={18} />}
                {embed.footerText}{embed.footerText && embed.timestamp ? ' • ' : ''}{embed.timestamp ? 'Today at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
              </div>
            )}
          </>
        )}
      </div>
      {items.length > 0 && (
        mode === 'dropdown'
          ? <div className="dc-select">Select an option… <span>▾</span></div>
          : <div className="dc-buttons">{items.map((it, i) => <span key={i} className={it.url ? 'dc-btn link' : 'dc-btn'}>{it.emoji} {it.label}{it.url ? ' ↗' : ''}</span>)}</div>
      )}
    </div>
  );
}
