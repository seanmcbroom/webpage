/*
 * Markdown formatting for a plain <textarea>, as pure functions so they can be tested.
 * Each takes the current text and selection and describes one replacement.
 */

export interface TextSelection {
  value: string;
  start: number;
  end: number;
}

export interface TextEdit {
  /** Range of the current text to replace */
  start: number;
  end: number;
  text: string;
  /** Selection afterwards, as positions in the new text */
  selectionStart: number;
  selectionEnd: number;
}

/**
 * Wrap the selection in markers (`**bold**`), or unwrap it if it's already wrapped.
 * With nothing selected, inserts a placeholder and selects it so typing replaces it.
 */
export function wrap(
  sel: TextSelection,
  before: string,
  after = before,
  placeholder = "text"
): TextEdit {
  let { start, end } = sel;
  const { value } = sel;

  // "**word **" isn't bold: keep spaces picked up by a double-click outside the markers
  while (start < end && /\s/.test(value[start])) start++;
  while (end > start && /\s/.test(value[end - 1])) end--;

  const selected = value.slice(start, end);

  if (
    selected &&
    value.slice(start - before.length, start) === before &&
    value.slice(end, end + after.length) === after
  ) {
    return {
      start: start - before.length,
      end: end + after.length,
      text: selected,
      selectionStart: start - before.length,
      selectionEnd: end - before.length
    };
  }

  const inner = selected || placeholder;

  return {
    start,
    end,
    text: before + inner + after,
    selectionStart: start + before.length,
    selectionEnd: start + before.length + inner.length
  };
}

/**
 * Add a prefix to every line the selection touches (`> ` for quotes, `- ` for lists),
 * or remove it when every line already has it. `replaces` matches competing prefixes
 * to swap out, e.g. an `### ` heading becoming `## `.
 */
export function prefixLines(
  sel: TextSelection,
  prefix: string,
  replaces?: RegExp
): TextEdit {
  const { value } = sel;
  const start = value.lastIndexOf("\n", sel.start - 1) + 1;
  // A selection ending just after a line break shouldn't pull in the next line
  const last =
    sel.end > sel.start && value[sel.end - 1] === "\n" ? sel.end - 1 : sel.end;
  const lineEnd = value.indexOf("\n", last);
  const end = lineEnd === -1 ? value.length : lineEnd;

  const lines = value.slice(start, end).split("\n");
  const remove = lines.every((line) => line.startsWith(prefix));
  const updated = lines.map((line) => {
    if (remove) return line.slice(prefix.length);
    if (line.startsWith(prefix)) return line;

    return prefix + (replaces ? line.replace(replaces, "") : line);
  });
  const text = updated.join("\n");

  if (sel.start === sel.end) {
    // Keep the cursor on the same character of the (first) line
    const cursor = Math.max(
      start,
      sel.start + updated[0].length - lines[0].length
    );

    return { start, end, text, selectionStart: cursor, selectionEnd: cursor };
  }

  return {
    start,
    end,
    text,
    selectionStart: start,
    selectionEnd: start + text.length
  };
}

/** `[text](url)`: selects the URL to type over, or the text when a URL was selected */
export function link(sel: TextSelection): TextEdit {
  const selected = sel.value.slice(sel.start, sel.end).trim();

  if (/^https?:\/\/\S+$/.test(selected)) {
    const text = `[link text](${selected})`;

    return {
      start: sel.start,
      end: sel.end,
      text,
      selectionStart: sel.start + 1,
      selectionEnd: sel.start + 1 + "link text".length
    };
  }

  const label = selected || "link text";
  const text = `[${label}](https://)`;
  const urlStart = sel.start + label.length + 3;

  return {
    start: sel.start,
    end: sel.end,
    text,
    selectionStart: urlStart,
    selectionEnd: urlStart + "https://".length
  };
}

/**
 * Insert a block (e.g. an image) as its own paragraph: a lone image becomes a figure
 * with a caption, but only when blank lines separate it from the surrounding text.
 * The cursor ends up on a fresh paragraph after it.
 */
export function insertBlock(sel: TextSelection, block: string): TextEdit {
  const before = sel.value.slice(0, sel.start);
  const after = sel.value.slice(sel.end);

  const lead =
    before === "" || before.endsWith("\n\n")
      ? ""
      : before.endsWith("\n")
        ? "\n"
        : "\n\n";
  const trail = after.startsWith("\n\n")
    ? ""
    : after.startsWith("\n")
      ? "\n"
      : "\n\n";
  const text = lead + block + trail;
  // After the blank line that follows the block (part of `trail` or already in `after`)
  const cursor = sel.start + lead.length + block.length + 2;

  return {
    start: sel.start,
    end: sel.end,
    text,
    selectionStart: cursor,
    selectionEnd: cursor
  };
}
