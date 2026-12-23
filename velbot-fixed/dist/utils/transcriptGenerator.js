function escapeHtml(text) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
function formatMessageContent(raw) {
    if (!raw)
        return '';
    let escaped = escapeHtml(raw);
    // Code blocks
    escaped = escaped.replace(/```([\s\S]*?)```/g, '<pre class="code-block">$1</pre>');
    // Inline code
    escaped = escaped.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    // Bold
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Italic
    escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    // Links
    escaped = escaped.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
    // Newlines
    escaped = escaped.replace(/\n/g, '<br>');
    return escaped;
}
export async function fetchAllChannelMessages(channel, limit = 1000) {
    const collected = [];
    let lastId;
    while (collected.length < limit) {
        const batch = await channel.messages.fetch({ limit: 100, before: lastId }).catch(() => null);
        if (!batch || batch.size === 0)
            break;
        collected.push(...batch.values());
        lastId = batch.last()?.id;
        if (batch.size < 100)
            break;
    }
    return collected.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
}
export function generateDiscordHtmlTranscript(channel, ticket, messages) {
    const guildName = escapeHtml(channel.guild.name);
    const channelName = escapeHtml(channel.name);
    const generatedAt = new Date().toISOString();
    const messageMap = new Map();
    for (const m of messages)
        messageMap.set(m.id, m);
    const renderedMessages = messages
        .map((msg) => {
        const author = msg.author;
        const displayName = escapeHtml(msg.member?.displayName || author.globalName || author.username);
        const username = escapeHtml(author.username);
        const avatarUrl = author.displayAvatarURL({ size: 64, extension: 'png' });
        const timestamp = new Date(msg.createdTimestamp).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
        const editedTag = msg.editedTimestamp ? '<span class="edited">(edited)</span>' : '';
        const botBadge = author.bot ? '<span class="bot-badge">BOT</span>' : '';
        let replyHtml = '';
        if (msg.reference?.messageId) {
            const ref = messageMap.get(msg.reference.messageId);
            const refAuthor = ref ? escapeHtml(ref.member?.displayName || ref.author.username) : 'Unknown User';
            const refPreview = ref ? escapeHtml((ref.content || '[Attachment/Embed]').slice(0, 90)) : 'Original message unavailable';
            replyHtml = `<div class="reply-ref"><span class="reply-author">@${refAuthor}</span> <span class="reply-text">${refPreview}</span></div>`;
        }
        const contentHtml = msg.content ? `<div class="msg-content">${formatMessageContent(msg.content)} ${editedTag}</div>` : (editedTag ? `<div class="msg-content">${editedTag}</div>` : '');
        const attachmentsHtml = msg.attachments.size > 0
            ? `<div class="attachments">${[...msg.attachments.values()].map((att) => {
                const isImg = (att.contentType && att.contentType.startsWith('image/')) || /\.(png|jpe?g|gif|webp)$/i.test(att.name || '');
                if (isImg) {
                    return `<div class="attachment-img"><a href="${escapeHtml(att.url)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(att.url)}" alt="${escapeHtml(att.name || 'image')}" loading="lazy"></a></div>`;
                }
                return `<div class="attachment-file"><a href="${escapeHtml(att.url)}" target="_blank" rel="noopener noreferrer">📎 ${escapeHtml(att.name || 'attachment')} (${Math.round(att.size / 1024)} KB)</a></div>`;
            }).join('')}</div>`
            : '';
        const embedsHtml = msg.embeds.length > 0
            ? `<div class="embeds">${msg.embeds.map((emb) => {
                const colorHex = emb.color ? `#${emb.color.toString(16).padStart(6, '0')}` : '#00f0ff';
                const title = emb.title ? `<div class="embed-title">${escapeHtml(emb.title)}</div>` : '';
                const desc = emb.description ? `<div class="embed-desc">${formatMessageContent(emb.description)}</div>` : '';
                const fields = emb.fields?.length
                    ? `<div class="embed-fields">${emb.fields.map((f) => `<div class="embed-field"><div class="embed-field-name">${escapeHtml(f.name)}</div><div class="embed-field-val">${formatMessageContent(f.value)}</div></div>`).join('')}</div>`
                    : '';
                const img = emb.image?.url ? `<img class="embed-img" src="${escapeHtml(emb.image.url)}" alt="Embed image">` : '';
                return `<div class="embed" style="border-left-color: ${colorHex};">${title}${desc}${fields}${img}</div>`;
            }).join('')}</div>`
            : '';
        return `
        <div class="message">
          <img class="avatar" src="${escapeHtml(avatarUrl)}" alt="${displayName}">
          <div class="msg-body">
            ${replyHtml}
            <div class="msg-header">
              <span class="display-name">${displayName}</span>
              ${botBadge}
              <span class="username">@${username}</span>
              <span class="timestamp">${escapeHtml(timestamp)}</span>
            </div>
            ${contentHtml}
            ${attachmentsHtml}
            ${embedsHtml}
          </div>
        </div>
      `;
    })
        .join('\n');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Veltrix Transcript — #${channelName}</title>
  <style>
    :root {
      --bg-primary: #313338;
      --bg-secondary: #2b2d31;
      --bg-header: #1e1f22;
      --text-normal: #dbdee1;
      --text-muted: #949ba4;
      --accent: #00f0ff;
      --link: #00a8fc;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg-primary);
      color: var(--text-normal);
      font-family: 'gg sans', 'Noto Sans', 'Helvetica Neue', Helvetica, Arial, sans-serif;
      font-size: 15px;
      line-height: 1.45;
    }
    .header {
      background: var(--bg-header);
      border-bottom: 2px solid var(--accent);
      padding: 18px 24px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header h1 { font-size: 18px; color: #fff; }
    .header .meta { font-size: 13px; color: var(--text-muted); }
    .badge {
      display: inline-block;
      background: rgba(0, 240, 255, 0.12);
      color: var(--accent);
      border: 1px solid rgba(0, 240, 255, 0.35);
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
    }
    .chat-container {
      max-width: 1000px;
      margin: 0 auto;
      padding: 16px 12px 48px;
    }
    .message {
      display: flex;
      gap: 14px;
      padding: 8px 12px;
      border-radius: 6px;
    }
    .message:hover { background: rgba(255, 255, 255, 0.03); }
    .avatar {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      flex-shrink: 0;
      object-fit: cover;
      margin-top: 2px;
    }
    .msg-body { flex: 1; min-width: 0; }
    .msg-header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; margin-bottom: 2px; }
    .display-name { font-weight: 600; color: #fff; }
    .username { font-size: 12px; color: var(--text-muted); }
    .timestamp { font-size: 12px; color: var(--text-muted); }
    .bot-badge {
      background: #5865f2;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 3px;
    }
    .msg-content { word-wrap: break-word; }
    .edited { font-size: 11px; color: var(--text-muted); margin-left: 4px; }
    .reply-ref {
      font-size: 12px;
      color: var(--text-muted);
      border-left: 2px solid #4e5058;
      padding-left: 8px;
      margin-bottom: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .reply-author { color: #fff; font-weight: 500; }
    .inline-code { background: #1e1f22; padding: 2px 5px; border-radius: 3px; font-family: monospace; font-size: 13px; }
    .code-block { background: #1e1f22; padding: 10px; border-radius: 6px; overflow-x: auto; font-family: monospace; font-size: 13px; margin: 4px 0; }
    a { color: var(--link); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .attachments { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; }
    .attachment-img img { max-width: 100%; max-height: 360px; border-radius: 6px; }
    .attachment-file { background: var(--bg-secondary); padding: 8px 12px; border-radius: 6px; display: inline-block; }
    .embeds { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; }
    .embed {
      background: var(--bg-secondary);
      border-left: 4px solid var(--accent);
      border-radius: 4px;
      padding: 10px 14px;
      max-width: 520px;
    }
    .embed-title { font-weight: 700; color: #fff; margin-bottom: 4px; }
    .embed-desc { font-size: 14px; }
    .embed-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-top: 8px; }
    .embed-field-name { font-size: 12px; font-weight: 700; color: #fff; }
    .embed-field-val { font-size: 13px; }
    .embed-img { max-width: 100%; border-radius: 4px; margin-top: 8px; }
    @media (max-width: 600px) {
      .header { padding: 14px 16px; }
      .avatar { width: 32px; height: 32px; }
      .message { gap: 10px; padding: 6px 8px; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>#${channelName} — ${guildName}</h1>
      <div class="meta">Ticket #${ticket.id} • Owner ID: ${escapeHtml(ticket.ownerId)} • Messages: ${messages.length}</div>
    </div>
    <div>
      <span class="badge">VELTRIX TRANSCRIPT</span>
      <div class="meta" style="margin-top:4px;">Generated: ${escapeHtml(generatedAt)}</div>
    </div>
  </div>
  <div class="chat-container">
    ${renderedMessages || '<p style="color: var(--text-muted); padding: 20px;">No messages recorded in this ticket.</p>'}
  </div>
</body>
</html>`;
}
//# sourceMappingURL=transcriptGenerator.js.map