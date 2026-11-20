import { describe, expect, it } from "vitest";

import { firstImage, imageUrls, renderMarkdown } from "./markdown";

describe("renderMarkdown", () => {
  it("turns a lone image with a title into a captioned figure", () => {
    expect(
      renderMarkdown('![A site](/uploads/a.webp "An example <site>")')
    ).toBe(
      '<figure><img src="/uploads/a.webp" alt="A site" loading="lazy"><figcaption>An example &lt;site&gt;</figcaption></figure>\n'
    );
  });

  it("makes a figure without caption when there is no title", () => {
    expect(renderMarkdown("![Alt](/x.png)")).toBe(
      '<figure><img src="/x.png" alt="Alt" loading="lazy"></figure>\n'
    );
  });

  it("keeps inline images inline", () => {
    expect(renderMarkdown('Text ![icon](/i.png "tip") more')).toBe(
      '<p>Text <img src="/i.png" alt="icon" title="tip" loading="lazy"> more</p>\n'
    );
  });

  it("opens external links in a new tab, internal ones in place", () => {
    const html = renderMarkdown("[ext](https://example.com) [int](/blog)");

    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">ext</a>'
    );
    expect(html).toContain('<a href="/blog">int</a>');
  });

  it("passes raw HTML through (posts are written by the site owner)", () => {
    expect(renderMarkdown("<figure>x</figure>")).toBe("<figure>x</figure>");
  });
});

describe("imageUrls", () => {
  it("lists every image once, in order", () => {
    expect(
      imageUrls(
        "![a](/one.png)\n\nText ![b](/two.png)\n\n> ![c](/one.png)\n\n- ![d](/three.png)"
      )
    ).toEqual(["/one.png", "/two.png", "/three.png"]);
  });

  it("ignores images in code", () => {
    expect(imageUrls("`![a](/one.png)`\n\n    ![b](/two.png)")).toEqual([]);
  });
});

describe("firstImage", () => {
  it("finds the first image anywhere in the post", () => {
    expect(
      firstImage("# Title\n\nSome *text* ![a](/one.png) and ![b](/two.png)")
    ).toBe("/one.png");
    expect(firstImage("No images")).toBeUndefined();
  });
});
