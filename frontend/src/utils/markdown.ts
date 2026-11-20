import MarkdownIt from "markdown-it";
import type { Token } from "markdown-it";

/**
 * Markdown renderer shared by the blog post page and the editor preview, so a post
 * looks the same in both.
 *
 * - An image alone in its paragraph becomes a <figure>; its title becomes the caption:
 *     ![Alt text](/uploads/x.webp "Caption shown under the image")
 * - Images load lazily.
 * - Links to other sites open in a new tab.
 * - Raw HTML is allowed: only the site owner writes posts.
 */
const md = new MarkdownIt({ html: true });

/** Attribute value as a string ("" when absent) */
const attr = (token: Token, name: string) => String(token.attrGet(name) ?? "");

const isBlank = (t: Token) =>
  t.type === "softbreak" || (t.type === "text" && t.content.trim() === "");

// Drop the <p> around a lone image and flag the image to render as a figure
md.core.ruler.after("inline", "figures", (state) => {
  const tokens = state.tokens;

  for (let i = 0; i + 2 < tokens.length; i++) {
    const [open, inline, close] = [tokens[i], tokens[i + 1], tokens[i + 2]];

    if (
      open.type !== "paragraph_open" ||
      inline.type !== "inline" ||
      close.type !== "paragraph_close"
    ) {
      continue;
    }

    const content = (inline.children ?? []).filter((t) => !isBlank(t));

    if (content.length === 1 && content[0].type === "image") {
      open.hidden = true;
      close.hidden = true;
      content[0].meta = { ...content[0].meta, figure: true };
    }
  }
});

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const caption = attr(token, "title");

  // markdown-it stores the alt text as child tokens (what the default rule does)
  token.attrSet(
    "alt",
    self.renderInlineAsText(token.children ?? [], options, env)
  );
  token.attrSet("loading", "lazy");

  if (!token.meta?.figure) return self.renderToken(tokens, idx, options);

  // The caption already describes the image; don't also show it as a tooltip
  token.attrs = (token.attrs ?? []).filter(([name]) => name !== "title");

  const img = self.renderToken(tokens, idx, options);
  const figcaption = caption
    ? `<figcaption>${md.utils.escapeHtml(caption)}</figcaption>`
    : "";

  return `<figure>${img}${figcaption}</figure>\n`;
};

const renderLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) =>
    self.renderToken(tokens, idx, options));

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];

  if (/^https?:\/\//i.test(attr(token, "href"))) {
    token.attrSet("target", "_blank");
    token.attrSet("rel", "noopener noreferrer");
  }

  return renderLinkOpen(tokens, idx, options, env, self);
};

export function renderMarkdown(source: string): string {
  return md.render(source);
}

/** URLs of the images in a post, in order, without duplicates */
export function imageUrls(source: string): string[] {
  const urls = new Set<string>();
  const collect = (tokens: Token[]) => {
    for (const t of tokens) {
      if (t.type === "image" && attr(t, "src")) urls.add(attr(t, "src"));
      if (t.children) collect(t.children);
    }
  };

  collect(md.parse(source, {}));

  return [...urls];
}

/** URL of the first image in a post, e.g. for a cover fallback */
export function firstImage(source: string): string | undefined {
  return imageUrls(source)[0];
}
