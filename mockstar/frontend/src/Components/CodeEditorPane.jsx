import React, { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorState, Compartment } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { oneDark } from "@codemirror/theme-one-dark";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { sql, SQLite } from "@codemirror/lang-sql";

function getLanguageExtension(languageId) {
  switch ((languageId || "").toLowerCase()) {
    case "python":
      return python();
    case "javascript":
      return javascript();
    case "cpp":
      return cpp();
    case "java":
      return java();
    case "sql":
      return sql({ dialect: SQLite });
    default:
      return python();
  }
}

function buildMockstarTheme(isDark, fontSize) {
  const base = EditorView.theme(
    {
      "&": {
        height: "100%",
        fontSize: `${fontSize}px`,
        fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
        backgroundColor: isDark ? "#131416" : "#FFFFFF",
        color: isDark ? "#F5F2EE" : "#1C1B1A",
      },
      ".cm-scroller": {
        overflow: "auto",
        fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
        lineHeight: "1.6",
      },
      ".cm-content": {
        padding: "14px 0",
        caretColor: isDark ? "#D98A68" : "#c45337",
      },
      ".cm-gutters": {
        backgroundColor: isDark ? "#18191C" : "#FAF7F2",
        color: isDark ? "#6E655E" : "#857770",
        borderRight: `1px solid ${isDark ? "#2E2B28" : "#EADCD0"}`,
        minWidth: "44px",
      },
      ".cm-activeLineGutter": {
        backgroundColor: isDark ? "rgba(217, 138, 104, 0.12)" : "rgba(196, 83, 55, 0.08)",
        color: isDark ? "#D98A68" : "#c45337",
        fontWeight: "600",
      },
      ".cm-activeLine": {
        backgroundColor: isDark ? "rgba(217, 138, 104, 0.06)" : "rgba(196, 83, 55, 0.04)",
      },
      ".cm-selectionBackground, ::selection": {
        backgroundColor: isDark ? "rgba(217, 138, 104, 0.25) !important" : "rgba(196, 83, 55, 0.16) !important",
      },
      ".cm-cursor": {
        borderLeftColor: isDark ? "#D98A68" : "#c45337",
        borderLeftWidth: "2px",
      },
      "&.cm-focused": {
        outline: "none",
      },
    },
    { dark: isDark }
  );

  return isDark ? [oneDark, base] : base;
}

/**
 * CodeEditorPane — Reusable CodeMirror 6 editor synchronized with MOCKSTAR's
 * language selection, font size, and light/dark theme tokens.
 */
const CodeEditorPane = ({
  value,
  onChange,
  language = "python",
  isDark = false,
  fontSize = 14,
  readOnly = false,
  onRunShortcut,
  ariaLabel = "Code editor",
}) => {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);

  const langCompartment = useRef(new Compartment());
  const themeCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onRunRef.current = onRunShortcut;
  }, [onRunShortcut]);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    const runBinding = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          if (onRunRef.current) {
            onRunRef.current();
            return true;
          }
          return false;
        },
      },
      indentWithTab,
    ]);

    const state = EditorState.create({
      doc: value || "",
      extensions: [
        basicSetup,
        runBinding,
        EditorView.lineWrapping,
        langCompartment.current.of(getLanguageExtension(language)),
        themeCompartment.current.of(buildMockstarTheme(isDark, fontSize)),
        readOnlyCompartment.current.of(EditorState.readOnly.of(readOnly)),
        EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && onChangeRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Only create EditorView once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfigure language without destroying editor state
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartment.current.reconfigure(getLanguageExtension(language)),
    });
  }, [language]);

  // Reconfigure theme or font size dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure(buildMockstarTheme(isDark, fontSize)),
    });
  }, [isDark, fontSize]);

  // Reconfigure readOnly state
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartment.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  // Sync external value updates (e.g., switching challenges, switching languages, reset)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    const nextDoc = value ?? "";
    if (currentDoc !== nextDoc) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: nextDoc },
      });
    }
  }, [value]);

  return (
    <div
      ref={containerRef}
      data-testid="mockstar-code-editor"
      style={{
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
    />
  );
};

export default CodeEditorPane;
