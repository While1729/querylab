import { useEffect, useMemo, useRef } from 'react';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { SQLite, sql } from '@codemirror/lang-sql';
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches } from '@codemirror/search';
import { Compartment, EditorState, Prec, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  placeholder,
  rectangularSelection,
} from '@codemirror/view';
import type { DecorationSet } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import type { SchemaSnapshot } from '../lib/types';

interface SqlEditorProps {
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
  schema: SchemaSnapshot;
  errorLine: number | null;
}

const setErrorLineEffect = StateEffect.define<number | null>();

const errorLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setErrorLineEffect)) {
        if (effect.value === null) return Decoration.none;
        const totalLines = transaction.state.doc.lines;
        const lineNumber = Math.max(1, Math.min(totalLines, effect.value));
        const line = transaction.state.doc.line(lineNumber);
        return Decoration.set([Decoration.line({ class: 'cm-errorLine' }).range(line.from)]);
      }
    }
    return decorations.map(transaction.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

const editorHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword], color: '#8fe9c3', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#ffd08a' },
  { tag: [t.number, t.bool, t.null], color: '#8db9ff' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#607f72', fontStyle: 'italic' },
  { tag: [t.typeName, t.className], color: '#d8b4fe' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#f5b49f' },
  { tag: [t.propertyName, t.variableName, t.definition(t.variableName)], color: '#e7f2ec' },
  { tag: [t.operator, t.punctuation], color: '#9db5aa' },
]);

const editorTheme = EditorView.theme(
  {
    '&': {
      color: '#e7f2ec',
      backgroundColor: 'transparent',
      fontSize: '13.5px',
    },
    '.cm-content': {
      caretColor: '#a4e8ca',
      padding: '14px 0 16px',
    },
    '.cm-scroller': {
      fontFamily: 'var(--ql-font-mono)',
      lineHeight: '1.68',
    },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      border: 'none',
      color: '#4f6d60',
      paddingLeft: '6px',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 12px 0 8px',
      minWidth: '36px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.035)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'transparent',
      color: '#a4e8ca',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#a4e8ca',
      borderLeftWidth: '2px',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(111, 204, 166, 0.22)',
      },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(164, 232, 202, 0.16)',
      outline: '1px solid rgba(164, 232, 202, 0.35)',
    },
    '.cm-placeholder': {
      color: '#5c796c',
      fontStyle: 'normal',
    },
    '.cm-tooltip': {
      backgroundColor: '#11251f',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      borderRadius: '10px',
      color: '#e7f2ec',
      overflow: 'hidden',
      boxShadow: '0 18px 44px -14px rgba(0, 0, 0, 0.6)',
    },
    '.cm-tooltip-autocomplete > ul': {
      fontFamily: 'var(--ql-font-mono)',
      fontSize: '12px',
      maxHeight: '190px',
    },
    '.cm-tooltip-autocomplete > ul > li': {
      padding: '4px 10px',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#1d6048',
      color: '#ffffff',
    },
  },
  { dark: true },
);

function buildSchemaMap(schema: SchemaSnapshot): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const table of schema.tables) {
    map[table.name] = table.columns.map((column) => column.name);
  }
  return map;
}

/**
 * CodeMirror 6 SQL editor:
 * - SQLite dialect highlighting + schema-aware autocomplete
 * - Mod-Enter (Ctrl/Cmd + Enter) runs the script
 * - Inline red highlight on the failing line after an error
 */
export function SqlEditor({ value, onChange, onRun, schema, errorLine }: SqlEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageCompartmentRef = useRef(new Compartment());

  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const valueRef = useRef(value);
  onChangeRef.current = onChange;
  onRunRef.current = onRun;
  valueRef.current = value;

  const schemaMap = useMemo(() => buildSchemaMap(schema), [schema]);
  const schemaMapRef = useRef(schemaMap);
  schemaMapRef.current = schemaMap;

  // Mount CodeMirror once; callbacks and external values are synced through refs/effects.
  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return undefined;

    const language = sql({
      dialect: SQLite,
      schema: schemaMapRef.current,
      upperCaseKeywords: true,
    });

    const state = EditorState.create({
      doc: valueRef.current,
      extensions: [
        lineNumbers(),
        EditorView.lineWrapping,
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion({ activateOnTyping: true }),
        rectangularSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        errorLineField,
        Prec.highest(
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                onRunRef.current();
                return true;
              },
            },
          ]),
        ),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        languageCompartmentRef.current.of(language),
        syntaxHighlighting(editorHighlight),
        editorTheme,
        placeholder('SELECT * FROM orders LIMIT 10;   —   press Ctrl/⌘ + Enter to run'),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // External value changes (preset click, history load, editor clear).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
  }, [value]);

  // Refresh schema-aware autocomplete whenever tables/columns change.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: languageCompartmentRef.current.reconfigure(
        sql({ dialect: SQLite, schema: schemaMap, upperCaseKeywords: true }),
      ),
    });
  }, [schemaMap]);

  // Highlight (and scroll to) the failing line.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const effects = [setErrorLineEffect.of(errorLine)];
    if (errorLine !== null) {
      const lineNumber = Math.max(1, Math.min(view.state.doc.lines, errorLine));
      const line = view.state.doc.line(lineNumber);
      effects.push(EditorView.scrollIntoView(line.from, { y: 'center' }) as typeof effects[number]);
    }
    view.dispatch({ effects });
  }, [errorLine]);

  return <div ref={containerRef} className="sql-editor" data-testid="sql-editor" />;
}