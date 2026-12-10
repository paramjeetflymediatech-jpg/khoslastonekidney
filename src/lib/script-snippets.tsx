import React from "react";

type AttrValue = string | boolean;
type AttrMap = Record<string, AttrValue>;

type SnippetNode =
  | { kind: "script"; attrs: AttrMap; content: string }
  | { kind: "style"; attrs: AttrMap; content: string }
  | { kind: "meta"; attrs: AttrMap }
  | { kind: "link"; attrs: AttrMap }
  | { kind: "noscript"; attrs: AttrMap; content: string }
  | { kind: "html"; html: string };

const BOOLEAN_ATTRS = new Set([
  "async",
  "defer",
  "nomodule",
  "disabled",
  "hidden",
  "itemscope",
]);

const REACT_ATTR_MAP: Record<string, string> = {
  class: "className",
  crossorigin: "crossOrigin",
  referrerpolicy: "referrerPolicy",
  fetchpriority: "fetchPriority",
  nomodule: "noModule",
  charset: "charSet",
  "http-equiv": "httpEquiv",
  itemprop: "itemProp",
  itemscope: "itemScope",
  itemtype: "itemType",
  tabindex: "tabIndex",
  nonce: "nonce",
  integrity: "integrity",
  src: "src",
  href: "href",
  rel: "rel",
  as: "as",
  type: "type",
  id: "id",
  name: "name",
  content: "content",
  property: "property",
  media: "media",
  sizes: "sizes",
  async: "async",
  defer: "defer",
};

function parseAttributes(rawAttrs: string): AttrMap {
  const attrs: AttrMap = {};
  const attrRe =
    /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(rawAttrs)) !== null) {
    const rawName = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4];
    const reactKey = rawName.startsWith("data-") || rawName.startsWith("aria-")
      ? rawName
      : REACT_ATTR_MAP[rawName] || rawName;

    if (val === undefined) {
      attrs[reactKey] = BOOLEAN_ATTRS.has(rawName) ? true : "";
    } else if (BOOLEAN_ATTRS.has(rawName)) {
      attrs[reactKey] = val !== "false" && val !== "0";
    } else {
      attrs[reactKey] = val;
    }
  }
  return attrs;
}

/**
 * Parses pasted header/footer HTML/JS snippets into structured nodes so they
 * can be rendered cleanly inside <head> or before </body> without invalid
 * wrapper tags or double-nested <script> elements.
 */
export function parseScriptSnippets(raw: string): SnippetNode[] {
  const cleaned = raw.replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!cleaned) return [];

  const nodes: SnippetNode[] = [];
  const tagRe =
    /<(script|style|noscript)\b([^>]*)>([\s\S]*?)<\/\1>|<(meta|link)\b([^>]*?)\/?>/gi;

  let lastIdx = 0;
  let match: RegExpExecArray | null;

  const pushTextFallback = (segment: string) => {
    const trimmed = segment.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("<")) {
      nodes.push({ kind: "html", html: trimmed });
    } else {
      nodes.push({ kind: "script", attrs: {}, content: trimmed });
    }
  };

  while ((match = tagRe.exec(cleaned)) !== null) {
    if (match.index > lastIdx) {
      pushTextFallback(cleaned.slice(lastIdx, match.index));
    }

    if (match[1]) {
      const tag = match[1].toLowerCase();
      const attrs = parseAttributes(match[2] || "");
      const content = match[3] || "";
      if (tag === "script") {
        nodes.push({ kind: "script", attrs, content });
      } else if (tag === "style") {
        nodes.push({ kind: "style", attrs, content });
      } else if (tag === "noscript") {
        nodes.push({ kind: "noscript", attrs, content });
      }
    } else if (match[4]) {
      const tag = match[4].toLowerCase();
      const attrs = parseAttributes(match[5] || "");
      if (tag === "meta") {
        nodes.push({ kind: "meta", attrs });
      } else if (tag === "link") {
        nodes.push({ kind: "link", attrs });
      }
    }

    lastIdx = tagRe.lastIndex;
  }

  if (lastIdx < cleaned.length) {
    pushTextFallback(cleaned.slice(lastIdx));
  }

  return nodes;
}

export function renderSnippetNodes(
  raw: string | null | undefined,
  placement: "head" | "footer",
  keyPrefix: string,
  extraDataAttr?: Record<string, string>
): React.ReactNode {
  if (!raw || !raw.trim()) return null;
  const nodes = parseScriptSnippets(raw);
  if (nodes.length === 0) return null;

  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-${idx}`;
    const mergedExtra = extraDataAttr || {};

    if (node.kind === "script") {
      const hasSrc = typeof node.attrs.src === "string" && node.attrs.src.length > 0;
      const props = { ...node.attrs, ...mergedExtra } as React.ScriptHTMLAttributes<HTMLScriptElement>;
      if (hasSrc && !node.content.trim()) {
        return <script key={key} {...props} />;
      }
      return (
        <script
          key={key}
          {...props}
          dangerouslySetInnerHTML={{ __html: node.content }}
        />
      );
    }

    if (node.kind === "style") {
      const props = { ...node.attrs, ...mergedExtra } as React.StyleHTMLAttributes<HTMLStyleElement>;
      return (
        <style
          key={key}
          {...props}
          dangerouslySetInnerHTML={{ __html: node.content }}
        />
      );
    }

    if (node.kind === "meta" && placement === "head") {
      const props = { ...node.attrs, ...mergedExtra } as React.MetaHTMLAttributes<HTMLMetaElement>;
      return <meta key={key} {...props} />;
    }

    if (node.kind === "link") {
      const props = { ...node.attrs, ...mergedExtra } as React.LinkHTMLAttributes<HTMLLinkElement>;
      return <link key={key} {...props} />;
    }

    if (node.kind === "noscript" && placement === "footer") {
      const props = { ...node.attrs } as React.HTMLAttributes<HTMLElement>;
      return (
        <noscript
          key={key}
          {...props}
          dangerouslySetInnerHTML={{ __html: node.content }}
        />
      );
    }

    if (node.kind === "html" && placement === "footer") {
      return (
        <div
          key={key}
          dangerouslySetInnerHTML={{ __html: node.html }}
        />
      );
    }

    return null;
  });
}
