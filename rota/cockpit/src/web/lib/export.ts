/**
 * Neutralizes spreadsheet formula injection (CSV cells starting with =, +, -, @, tab, CR)
 * and exports a UTF-8 BOM CSV file that opens cleanly in Microsoft Excel.
 */
function safeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function exportToExcelCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(safeCsvCell).join(';'),
    ...rows.map((row) => row.map(safeCsvCell).join(';')),
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
