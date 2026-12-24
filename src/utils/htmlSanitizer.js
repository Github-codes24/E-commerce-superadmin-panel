import DOMPurify from 'dompurify'

const PRODUCT_ALLOWED_TAGS = [
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'hr',
  'a',
]

const EDITOR_ALLOWED_TAGS = [
  ...PRODUCT_ALLOWED_TAGS,
  'pre',
  'code',
  'span',
  'figure',
  'figcaption',
  'img',
]

const FORBIDDEN_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'option',
  'meta',
  'link',
  'title',
  'base',
  'svg',
  'math',
]

const BASE_FORBIDDEN_ATTRS = [
  'id',
  'dir',
  'class',
  'data-path-to-node',
  'data-index-in-node',
  'contenteditable',
  'tabindex',
  'role',
]

const HTML_TAG_REGEX = /<\/?[a-z][\s\S]*?>/i
const ESCAPED_HTML_TAG_REGEX = /&lt;(?:\/?(?:p|br|b|strong|i|em|ul|ol|li|h[1-6]|div|span|blockquote|a))\b[^&]*&gt;/i

const escapeHtmlText = (text) =>
  String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const decodeEscapedHtmlIfNeeded = (raw) => {
  if (!raw || HTML_TAG_REGEX.test(raw) || !ESCAPED_HTML_TAG_REGEX.test(raw)) {
    return raw
  }
  const textarea = typeof document !== 'undefined' ? document.createElement('textarea') : null
  if (!textarea) {
    return raw
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
  }
  textarea.innerHTML = raw
  return textarea.value
}

const normalizeStructuralDom = (html) => {
  if (!html || typeof document === 'undefined') return html

  const container = document.createElement('div')
  container.innerHTML = html

  // Strip any remaining data-* or aria-* attributes defensively
  container.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase()
      if (name.startsWith('data-') || name.startsWith('aria-') || name.startsWith('on')) {
        el.removeAttribute(attr.name)
      }
    })
    if (el.nodeName === 'A') {
      const href = el.getAttribute('href') || ''
      if (/^\s*javascript:/i.test(href)) {
        el.setAttribute('href', '#')
      } else if (href) {
        el.setAttribute('target', '_blank')
        el.setAttribute('rel', 'noopener noreferrer')
      }
    }
  })

  // Unwrap single <p> inside <li> (common in AI/Google Docs pastes like <li><p><b>Fabric:</b>...</p></li>)
  container.querySelectorAll('li').forEach((li) => {
    const nonEmptyChildren = Array.from(li.childNodes).filter(
      (node) => !(node.nodeType === 3 && !String(node.textContent || '').trim())
    )
    if (nonEmptyChildren.length === 1 && nonEmptyChildren[0].nodeName === 'P') {
      const p = nonEmptyChildren[0]
      while (p.firstChild) {
        li.insertBefore(p.firstChild, p)
      }
      p.remove()
    }
  })

  // Wrap consecutive orphan top-level <li> nodes inside a <ul>
  const topNodes = Array.from(container.childNodes)
  let currentUl = null
  topNodes.forEach((node) => {
    if (node.nodeName === 'LI') {
      if (!currentUl) {
        currentUl = document.createElement('ul')
        container.insertBefore(currentUl, node)
      }
      currentUl.appendChild(node)
    } else if (node.nodeType !== 3 || String(node.textContent || '').trim() !== '') {
      currentUl = null
    }
  })

  return container.innerHTML.trim()
}

/**
 * Sanitize HTML using DOMPurify with strict allowlists and structural normalization.
 */
const runDomPurify = (rawHtml, { allowRichStyles = false } = {}) => {
  if (!rawHtml) return ''
  const str = decodeEscapedHtmlIfNeeded(String(rawHtml)).trim()
  if (!str) return ''

  const allowedTags = allowRichStyles ? EDITOR_ALLOWED_TAGS : PRODUCT_ALLOWED_TAGS
  const allowedAttrs = allowRichStyles
    ? ['href', 'target', 'rel', 'src', 'alt', 'style']
    : ['href', 'target', 'rel']
  const forbidAttrs = allowRichStyles
    ? BASE_FORBIDDEN_ATTRS
    : [...BASE_FORBIDDEN_ATTRS, 'style']

  // Convert bare <div> blocks to <p> before DOMPurify strips <div> so line breaks are preserved
  let prepared = str
  if (typeof document !== 'undefined' && /<div\b/i.test(prepared)) {
    const divWrap = document.createElement('div')
    divWrap.innerHTML = prepared
    divWrap.querySelectorAll('div').forEach((div) => {
      const hasBlockChild = Boolean(div.querySelector('p, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, pre, div'))
      if (!hasBlockChild) {
        const p = document.createElement('p')
        while (div.firstChild) p.appendChild(div.firstChild)
        div.replaceWith(p)
      }
    })
    prepared = divWrap.innerHTML
  }

  const purified = DOMPurify.sanitize(prepared, {
    ALLOWED_TAGS: allowedTags,
    ALLOWED_ATTR: allowedAttrs,
    FORBID_TAGS: FORBIDDEN_TAGS,
    FORBID_ATTR: forbidAttrs,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    KEEP_CONTENT: true,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))/i,
  })

  return normalizeStructuralDom(purified)
}

/**
 * Strip HTML tags to plain text for length validation and word/character counts.
 */
export const stripHtmlToText = (html) => {
  if (!html) return ''
  const clean = runDomPurify(html, { allowRichStyles: true })
  if (typeof document !== 'undefined') {
    const tmp = document.createElement('div')
    tmp.innerHTML = clean
    return (tmp.textContent || tmp.innerText || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
  }
  return clean
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Sanitize external HTML/text pasted into the Rich Text Editor.
 * Strips id, dir, class, inline styles, data-path-to-node, data-index-in-node, and all data-* attributes
 * while preserving clean semantic formatting tags.
 */
export const sanitizePastedHtml = (rawContent) => {
  if (!rawContent) return ''
  const str = decodeEscapedHtmlIfNeeded(String(rawContent)).trim()
  if (!str) return ''

  if (!HTML_TAG_REGEX.test(str)) {
    return str
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `<p>${escapeHtmlText(line.trim())}</p>` : '<p><br></p>'))
      .join('')
  }

  return runDomPurify(str, { allowRichStyles: false })
}

/**
 * Sanitize product descriptions for saving, editing prefill, and viewing.
 * Preserves valid semantic formatting (p, br, b, strong, i, em, ul, ol, li, h1-h4, blockquote, hr, a)
 * and removes unsafe tags and unwanted attributes (id, dir, data-*).
 */
export const sanitizeProductDescriptionHtml = (rawContent) => {
  if (!rawContent) return ''
  const str = decodeEscapedHtmlIfNeeded(String(rawContent)).trim()
  if (!str) return ''

  if (!HTML_TAG_REGEX.test(str)) {
    return str
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `<p>${escapeHtmlText(line.trim())}</p>` : ''))
      .filter(Boolean)
      .join('')
  }

  const sanitized = runDomPurify(str, { allowRichStyles: false })
  return stripHtmlToText(sanitized) ? sanitized : ''
}

/**
 * Sanitize HTML inside RichTextEditor (hydrating value props, editor changes, and preview).
 */
export const sanitizeEditorHtml = (rawContent, { preserveRichStyles = true } = {}) => {
  if (!rawContent) return ''
  const str = decodeEscapedHtmlIfNeeded(String(rawContent)).trim()
  if (!str) return ''

  if (!HTML_TAG_REGEX.test(str)) {
    return str
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `<p>${escapeHtmlText(line.trim())}</p>` : '<p><br></p>'))
      .join('')
  }

  return runDomPurify(str, { allowRichStyles: preserveRichStyles })
}
