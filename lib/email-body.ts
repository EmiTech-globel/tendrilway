// Turns the plain text an admin types into email HTML and plain text. Pure and safe by construction: everything is escaped,
// only https links are made clickable, and the only extra syntax is a button line:   [button: Open My library | https://example.com/library]
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const buttonRe = /^\[button:\s*(.{1,60}?)\s*\|\s*(https:\/\/\S+)\s*\]$/i
const urlRe = /(https:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g

function safeUrl(u: string): string | null {
  try { const x = new URL(u); return x.protocol === 'https:' ? x.toString() : null } catch { return null }
}

export function renderBody(body: string, accent = '#6B63C9', ink = '#0E1726'): {html: string; text: string} {
  const blocks = body.replace(/\r\n/g, '\n').trim().split(/\n{2,}/).map((b) => b.trim()).filter(Boolean)
  const html: string[] = [], text: string[] = []
  for (const b of blocks) {
    const m = b.match(buttonRe)
    const href = m ? safeUrl(m[2]) : null
    if (m && href) {
      html.push(`<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:10px">${esc(m[1])}</a></p>`)
      text.push(`${m[1]}: ${href}`)
      continue
    }
    const linked = esc(b).replace(urlRe, (u) => {
      const raw = u.replace(/&amp;/g, '&')
      const safe = safeUrl(raw)
      return safe ? `<a href="${esc(safe)}" style="color:${accent}">${u}</a>` : u
    }).replace(/\n/g, '<br>')
    html.push(`<p style="margin:0 0 16px;color:${ink}">${linked}</p>`)
    text.push(b)
  }
  return {html: html.join('\n'), text: text.join('\n\n')}
}
