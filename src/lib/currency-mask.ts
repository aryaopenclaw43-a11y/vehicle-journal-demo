const AMOUNT = /[−-]?\$\s?\d[\d,]*(?:\.\d+)?/g;
const NAME = "journal-currency";

/** Paint over currency without changing the text React needs to hydrate. */
export function maskCurrency(doc: Document): (() => void) | null {
  const browser = doc.defaultView as (Window & typeof globalThis) | null;
  if (!browser?.CSS?.highlights || !browser.Highlight || !browser.CSS.supports(`selector(::highlight(${NAME}))`)) return null;

  const highlights = new browser.Highlight();
  const byNode = new Map<Node, Range[]>();
  const process = (node: Node) => {
    for (const range of byNode.get(node) ?? []) highlights.delete(range);
    byNode.delete(node);
    const parent = node.parentElement;
    if (!node.isConnected || !parent || /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT|TEMPLATE)$/.test(parent.tagName)) return;
    const ranges = Array.from((node.nodeValue ?? "").matchAll(AMOUNT), (match) => {
      const range = doc.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      highlights.add(range);
      return range;
    });
    if (ranges.length) byNode.set(node, ranges);
  };
  const sweep = (root: Node) => {
    if (root.nodeType === 3) return process(root);
    const walker = doc.createTreeWalker(root, 4);
    for (let next = walker.nextNode(); next; next = walker.nextNode()) process(next);
  };

  const observer = new browser.MutationObserver((records) => {
    for (const mutation of records) {
      if (mutation.type === "characterData") process(mutation.target);
      else for (const node of mutation.addedNodes) sweep(node);
    }
    for (const node of byNode.keys()) if (!node.isConnected) process(node);
  });
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
  sweep(doc.body);
  browser.CSS.highlights.set(NAME, highlights);
  return () => {
    observer.disconnect();
    browser.CSS.highlights.delete(NAME);
  };
}
