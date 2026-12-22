// Texto con formato mínimo: **negrita**, *cursiva*, `código`, listas y párrafos.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export const inline = (t) => esc(t)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');

const ITEM = /^\s*(?:[-*•]|(\d{1,2})[.)])\s+/;
/** Párrafos, títulos y listas (también pegadas a la frase que las presenta). El texto se escapa siempre. */
export function md(text) {
  return String(text || '').trim().split(/\n{2,}/).map((block) => {
    const parts = [];
    for (const line of block.split('\n')) {
      const m = line.match(ITEM); const h = !m && line.match(/^#{1,4}\s+(.*)$/);
      const tag = m ? (m[1] ? 'ol' : 'ul') : h ? 'h' : 'p'; const last = parts[parts.length - 1];
      const t = inline(m ? line.slice(m[0].length) : h ? h[1] : line);
      if (last?.tag === tag && tag !== 'h') last.lines.push(t); else parts.push({ tag, start: Number(m?.[1]) || 1, lines: [t] });
    }
    return parts.map(({ tag, start, lines }) => (tag === 'p' ? `<p>${lines.join('<br>')}</p>` : tag === 'h' ? `<p><strong>${lines[0]}</strong></p>` : `<${tag}${tag === 'ol' && start > 1 ? ` start="${start}"` : ''}>${lines.map((l) => `<li>${l}</li>`).join('')}</${tag}>`)).join('');
  }).join('');
}
