import { describe, expect, it } from "vitest";

import type { TextEdit, TextSelection } from "./text-editing";
import { insertBlock, link, prefixLines, wrap } from "./text-editing";

/**
 * Write tests with the selection marked inline: "[" and "]" around selected text, or a
 * lone "|" for the cursor.
 */
function parse(marked: string): TextSelection {
  const cursor = marked.indexOf("|");

  if (cursor !== -1) {
    return { value: marked.replace("|", ""), start: cursor, end: cursor };
  }

  const start = marked.indexOf("[");
  const end = marked.indexOf("]") - 1;

  return {
    value: marked.replace("[", "").replace("]", ""),
    start,
    end
  };
}

/** Apply an edit and mark the resulting selection the same way */
function result(sel: TextSelection, edit: TextEdit): string {
  const value =
    sel.value.slice(0, edit.start) + edit.text + sel.value.slice(edit.end);

  if (edit.selectionStart === edit.selectionEnd) {
    return (
      value.slice(0, edit.selectionStart) +
      "|" +
      value.slice(edit.selectionStart)
    );
  }

  return (
    value.slice(0, edit.selectionStart) +
    "[" +
    value.slice(edit.selectionStart, edit.selectionEnd) +
    "]" +
    value.slice(edit.selectionEnd)
  );
}

const run = (marked: string, edit: (sel: TextSelection) => TextEdit) => {
  const sel = parse(marked);

  return result(sel, edit(sel));
};

describe("wrap", () => {
  const bold = (sel: TextSelection) => wrap(sel, "**");

  it("wraps the selection and keeps it selected", () => {
    expect(run("say [hello] there", bold)).toBe("say **[hello]** there");
  });

  it("inserts a selected placeholder when nothing is selected", () => {
    expect(run("say |", bold)).toBe("say **[text]**");
  });

  it("leaves surrounding spaces outside the markers", () => {
    expect(run("say[ hello ]there", bold)).toBe("say **[hello]** there");
  });

  it("unwraps text that's already wrapped", () => {
    expect(run("say **[hello]** there", bold)).toBe("say [hello] there");
  });

  it("supports different opening and closing markers", () => {
    expect(run("[x]", (sel) => wrap(sel, "<kbd>", "</kbd>"))).toBe(
      "<kbd>[x]</kbd>"
    );
  });
});

describe("prefixLines", () => {
  const quote = (sel: TextSelection) => prefixLines(sel, "> ");
  const h2 = (sel: TextSelection) => prefixLines(sel, "## ", /^#{1,6} /);

  it("prefixes the line the cursor is on, keeping the cursor in place", () => {
    expect(run("one\ntw|o\nthree", quote)).toBe("one\n> tw|o\nthree");
  });

  it("prefixes every selected line", () => {
    expect(run("o[ne\ntw]o\nthree", quote)).toBe("[> one\n> two]\nthree");
  });

  it("doesn't pull in the next line when the selection ends at a line break", () => {
    expect(run("[one\n]two", quote)).toBe("[> one]\ntwo");
  });

  it("removes the prefix when every line has it", () => {
    expect(run("[> one\n> two]", quote)).toBe("[one\ntwo]");
    expect(run("> tw|o", quote)).toBe("tw|o");
  });

  it("switches heading levels instead of stacking them", () => {
    expect(run("### Ti|tle", h2)).toBe("## Ti|tle");
    expect(run("## Ti|tle", h2)).toBe("Ti|tle");
  });
});

describe("link", () => {
  it("uses the selection as the text and selects the URL to type", () => {
    expect(run("see [the docs] now", link)).toBe(
      "see [the docs]([https://]) now"
    );
  });

  it("uses a selected URL as the target and selects the text to type", () => {
    expect(run("[https://example.com]", link)).toBe(
      "[[link text]](https://example.com)"
    );
  });
});

describe("insertBlock", () => {
  const image = (sel: TextSelection) => insertBlock(sel, "![a](/a.png)");

  it("puts the block in its own paragraph mid-text", () => {
    expect(run("before|after", image)).toBe("before\n\n![a](/a.png)\n\n|after");
  });

  it("doesn't add extra blank lines where they already exist", () => {
    expect(run("before\n\n|\n\nafter", image)).toBe(
      "before\n\n![a](/a.png)\n\n|after"
    );
    expect(run("before\n|", image)).toBe("before\n\n![a](/a.png)\n\n|");
  });

  it("starts an empty document without leading blank lines", () => {
    expect(run("|", image)).toBe("![a](/a.png)\n\n|");
  });
});
