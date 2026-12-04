/**
 * Bộ quét XML tối giản cho các file 3MF/BambuStudio (well-formed XML).
 * - Không mở rộng entity tuỳ biến, bỏ qua DOCTYPE (tránh tấn công entity expansion).
 * - Chỉ giải mã 5 entity chuẩn và tham chiếu ký tự số.
 */

export type XmlAttrs = Record<string, string>;

export interface XmlHandlers {
  open?: (name: string, attrs: XmlAttrs, selfClosing: boolean) => void;
  close?: (name: string) => void;
  text?: (text: string) => void;
}

export class XmlParseError extends Error {}

const ATTR_RE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function decodeEntities(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_m, ent: string) => {
    switch (ent) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        const code = ent.startsWith('#x') ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
      }
    }
  });
}

export function encodeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function parseAttrs(source: string): XmlAttrs {
  const attrs: XmlAttrs = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(source)) !== null) {
    attrs[m[1]] = decodeEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

export function scanXml(xml: string, handlers: XmlHandlers): void {
  const len = xml.length;
  let i = 0;
  const stack: string[] = [];
  while (i < len) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      if (handlers.text && i < len) handlers.text(decodeEntities(xml.slice(i)));
      break;
    }
    if (lt > i && handlers.text) handlers.text(decodeEntities(xml.slice(i, lt)));
    const next = xml.charCodeAt(lt + 1);
    if (next === 63 /* ? */) {
      const end = xml.indexOf('?>', lt + 2);
      if (end < 0) throw new XmlParseError('Processing instruction không đóng');
      i = end + 2;
      continue;
    }
    if (next === 33 /* ! */) {
      if (xml.startsWith('<!--', lt)) {
        const end = xml.indexOf('-->', lt + 4);
        if (end < 0) throw new XmlParseError('Comment không đóng');
        i = end + 3;
        continue;
      }
      if (xml.startsWith('<![CDATA[', lt)) {
        const end = xml.indexOf(']]>', lt + 9);
        if (end < 0) throw new XmlParseError('CDATA không đóng');
        if (handlers.text) handlers.text(xml.slice(lt + 9, end));
        i = end + 3;
        continue;
      }
      // DOCTYPE / khai báo khác: bỏ qua, không mở rộng entity
      const end = xml.indexOf('>', lt + 2);
      if (end < 0) throw new XmlParseError('Khai báo không đóng');
      i = end + 1;
      continue;
    }
    const gt = xml.indexOf('>', lt + 1);
    if (gt < 0) throw new XmlParseError('Thẻ không đóng');
    if (next === 47 /* / */) {
      const name = xml.slice(lt + 2, gt).trim();
      const top = stack.pop();
      if (top !== name) throw new XmlParseError(`Thẻ đóng </${name}> không khớp <${top ?? ''}>`);
      handlers.close?.(name);
      i = gt + 1;
      continue;
    }
    let body = xml.slice(lt + 1, gt);
    const selfClosing = body.endsWith('/');
    if (selfClosing) body = body.slice(0, -1);
    const sp = body.search(/[\s]/);
    const name = sp < 0 ? body : body.slice(0, sp);
    if (!name) throw new XmlParseError('Tên thẻ rỗng');
    const attrs = sp < 0 ? {} : parseAttrs(body.slice(sp));
    handlers.open?.(name, attrs, selfClosing);
    if (selfClosing) handlers.close?.(name);
    else stack.push(name);
    i = gt + 1;
  }
  if (stack.length > 0) throw new XmlParseError(`Thẻ <${stack[stack.length - 1]}> không được đóng`);
}

/** Cây XML nhỏ cho các file cấu hình (không dùng cho mesh lớn). */
export interface XmlNode {
  name: string;
  attrs: XmlAttrs;
  children: XmlNode[];
  text: string;
}

export function parseXmlTree(xml: string): XmlNode {
  const root: XmlNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [root];
  scanXml(xml, {
    open(name, attrs) {
      const node: XmlNode = { name, attrs, children: [], text: '' };
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    },
    close() {
      stack.pop();
    },
    text(t) {
      stack[stack.length - 1].text += t;
    },
  });
  return root;
}

export function childElements(node: XmlNode, name: string): XmlNode[] {
  return node.children.filter((c) => c.name === name);
}

/** Lấy các cặp <metadata key=".." value=".."/> trực tiếp dưới node. */
export function metadataMap(node: XmlNode): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of node.children) {
    if (c.name === 'metadata' && c.attrs.key !== undefined) out[c.attrs.key] = c.attrs.value ?? '';
  }
  return out;
}
