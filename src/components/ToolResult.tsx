import { useState, type ReactNode } from 'react';
import { Alert, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useApp, type TabId } from '../AppContext';
import { rowsToCsv, shareCsv, sharePdf, toHtml } from '../services/export';
import type { ResultTable, Row } from '../services/storage';
import { Button, Card, DataTable, ErrorText, H2, Muted, ResultRow } from './ui';

/**
 * Result card shared by every tool: rows of figures, an optional chart, and actions
 * to save, copy, or export as CSV / PDF.
 */
export function ToolResult({
  screen,
  tool,
  title,
  inputs,
  rows,
  error,
  note,
  children,
  tones,
  table,
}: {
  screen: TabId;
  tool: string;
  title: string;
  inputs: Record<string, string>;
  rows: Row[] | null;
  error?: string | null;
  note?: string;
  children?: ReactNode;
  tones?: Record<string, 'up' | 'down' | undefined>;
  /** Optional multi-column table, shown under the rows and included in Save, CSV and PDF. */
  table?: ResultTable;
}) {
  const { save } = useApp();
  const [savedFlag, setSavedFlag] = useState(false);
  const [copied, setCopied] = useState(false);
  if (error) {
    return (
      <Card>
        <ErrorText>{error}</ErrorText>
      </Card>
    );
  }
  if (!rows) return null;

  const text = `${title}\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}`;
  const run = (f: () => Promise<void>) => f().catch((e: unknown) => Alert.alert('Export failed', e instanceof Error ? e.message : String(e)));

  return (
    <Card>
      <H2>{title}</H2>
      {rows.map(([k, v]) => (
        <ResultRow key={k} label={k} value={v} tone={tones?.[k]} />
      ))}
      {children ? <View style={{ marginTop: 12 }}>{children}</View> : null}
      {table ? (
        <View style={{ marginTop: 12 }}>
          <DataTable headers={table.headers} rows={table.rows} />
        </View>
      ) : null}
      {note ? (
        <View style={{ marginTop: 8 }}>
          <Muted>{note}</Muted>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, marginTop: 6 }}>
        <Button
          small
          title={savedFlag ? 'Saved ✓' : 'Save'}
          onPress={() => {
            save({ screen, tool, title, inputs, rows, table }).then(() => {
              setSavedFlag(true);
              setTimeout(() => setSavedFlag(false), 1500);
            });
          }}
        />
        <Button
          small
          variant="secondary"
          title={copied ? 'Copied ✓' : 'Copy'}
          onPress={() => {
            Clipboard.setStringAsync(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        />
        <Button small variant="secondary" title="CSV" onPress={() => run(() => shareCsv(title, rowsToCsv(title, inputs, rows, table)))} />
        <Button small variant="secondary" title="PDF" onPress={() => run(() => sharePdf(toHtml([{ title, inputs, rows, table }])))} />
      </View>
    </Card>
  );
}
