const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const escapeHtml = esc;

/** Turns plain text (with blank-line paragraphs) into safe HTML. */
export const textToHtml = (text) =>
  String(text || '')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

/** Fill {{name}}-style placeholders. Unknown placeholders are removed. */
export const fillPlaceholders = (text, vars = {}) =>
  String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? '').toString());

/**
 * Branded, mobile-friendly email shell.
 * products: [{ name, price, image, url }]
 */
export const emailLayout = ({ brand = 'Ink Dapper', heading, bodyHtml, cta, products = [], footerNote = '', unsubscribeUrl = '' }) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
        <tr><td style="background:#0a0f1a;padding:18px 24px;color:#ffffff;font-size:20px;font-weight:bold;letter-spacing:.5px">
          ${esc(brand)}<span style="color:#f97316">.</span>
        </td></tr>
        <tr><td style="padding:28px 24px 8px">
          ${heading ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${esc(heading)}</h1>` : ''}
          <div style="font-size:15px;line-height:1.6;color:#3f3f46">${bodyHtml || ''}</div>
        </td></tr>
        ${
          products.length
            ? `<tr><td style="padding:4px 24px 8px">${products
                .slice(0, 4)
                .map(
                  (p) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e4e4e7;border-radius:10px;margin:0 0 10px">
                <tr>
                  ${p.image ? `<td width="84" style="padding:10px"><img src="${esc(p.image)}" width="72" height="72" alt="" style="display:block;border-radius:8px;object-fit:cover"></td>` : ''}
                  <td style="padding:10px;font-size:14px"><a href="${esc(p.url)}" style="color:#18181b;font-weight:bold;text-decoration:none">${esc(p.name)}</a>
                  ${p.price ? `<div style="color:#f97316;font-weight:bold;margin-top:4px">₹${esc(p.price)}</div>` : ''}</td>
                </tr></table>`
                )
                .join('')}</td></tr>`
            : ''
        }
        ${
          cta?.url
            ? `<tr><td align="center" style="padding:12px 24px 28px">
            <a href="${esc(cta.url)}" style="display:inline-block;background:#f97316;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 28px;border-radius:10px;font-size:15px">${esc(cta.label || 'Shop now')}</a>
          </td></tr>`
            : ''
        }
        <tr><td style="padding:16px 24px 22px;border-top:1px solid #f4f4f5;font-size:12px;color:#a1a1aa;line-height:1.5">
          ${footerNote ? `${esc(footerNote)}<br>` : ''}
          ${unsubscribeUrl ? `Don't want these emails? <a href="${esc(unsubscribeUrl)}" style="color:#a1a1aa">Unsubscribe</a>` : ''}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

export const htmlToText = (html) =>
  String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h\d|tr|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
