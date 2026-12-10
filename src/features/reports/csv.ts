export type CsvCellValue = string | number | boolean | null | undefined;

/**
 * Neutralizes text cells starting with `=`, `+`, `-`, or `@` to prevent
 * CSV formula injection, and quotes cells as needed per RFC 4180.
 */
export function formatCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  let text = String(value);
  const neutralized = /^[=+\-@]/.test(text);
  if (neutralized) {
    text = `'${text}`;
  }

  if (
    neutralized ||
    text.includes(",") ||
    text.includes('"') ||
    text.includes("\n") ||
    text.includes("\r")
  ) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Generates a UTF-8 BOM-prefixed CSV string so Arabic text opens cleanly in Excel.
 */
export function buildCsvWithBom(
  headers: string[],
  rows: CsvCellValue[][]
): string {
  const headerLine = headers.map((h) => formatCsvCell(h)).join(",");
  const dataLines = rows.map((row) =>
    row.map((cell) => formatCsvCell(cell)).join(",")
  );
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
}
