/**
 * browserSandbox.js — Isolated client-side execution sandboxes for JavaScript and SQL.
 *
 * Security model:
 * - JavaScript runs inside a throwaway `<iframe sandbox="allow-scripts">` (opaque null
 *   origin, no access to parent DOM, localStorage, cookies, or JWT tokens) with a hard
 *   execution timeout that destroys the iframe on infinite loops.
 * - SQL runs inside an ephemeral in-memory SQLite WebAssembly (`sql.js`) database that
 *   is created fresh from the challenge's seed schema and closed immediately after use.
 */
import initSqlJs from "sql.js";
import sqlWasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";

const JS_TIMEOUT_MS = 3000;
const MAX_SQL_ROWS = 500;

let sqlModulePromise = null;

async function getSqlModule() {
  if (!sqlModulePromise) {
    sqlModulePromise = initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
  }
  return sqlModulePromise;
}

function parseStdinArgs(stdinText) {
  const trimmed = (stdinText || "").trim();
  if (!trimmed) return [];
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    // Allow optional "name = value" format like "nums = [2,7,11,15]"
    const eqIdx = line.indexOf("=");
    const rawVal = eqIdx > 0 && /^[a-zA-Z_]\w*\s*=/.test(line)
      ? line.slice(eqIdx + 1).trim()
      : line;
    try {
      return JSON.parse(rawVal);
    } catch {
      return rawVal;
    }
  });
}

function formatValue(val) {
  if (val === undefined) return "undefined";
  if (typeof val === "string") return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }
  if (typeof a === "object" && typeof b === "object") {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

/**
 * Runs candidate JavaScript inside an isolated opaque-origin sandboxed iframe.
 */
export function runJavaScriptInSandbox({
  code,
  stdin = "",
  mode = "run",
  challenge = null,
}) {
  if (!code || !code.trim()) {
    return Promise.resolve({
      status: "validation_error",
      language: "javascript",
      stdout: "",
      stderr: "Editor is empty. Write your JavaScript code before running.",
      exit_code: 1,
      execution_time_ms: 0,
      sandbox_configured: true,
      test_results: [],
    });
  }

  return new Promise((resolve) => {
    const runId = `ms_run_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const startedAt = performance.now();
    const fnName = challenge?.function_name || "";
    const testCases = mode === "test" ? (challenge?.test_cases || []) : [];
    const runArgs = mode === "run" ? parseStdinArgs(stdin) : [];

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.display = "none";

    let settled = false;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const finish = (result) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ...result,
        language: "javascript",
        execution_time_ms: Math.max(1, Math.round(performance.now() - startedAt)),
        sandbox_configured: true,
      });
    };

    const timer = setTimeout(() => {
      finish({
        status: "timeout",
        stdout: "",
        stderr: `Execution timed out after ${JS_TIMEOUT_MS}ms (possible infinite loop).`,
        exit_code: 1,
        message: "Time limit exceeded in browser sandbox.",
        test_results: [],
      });
    }, JS_TIMEOUT_MS);

    const onMessage = (event) => {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || data.runId !== runId) return;
      finish(data.payload);
    };

    window.addEventListener("message", onMessage);

    const serializedConfig = JSON.stringify({
      runId,
      code,
      mode,
      fnName,
      runArgs,
      testCases,
    }).replace(/<\/script>/gi, "<\\/script>");

    iframe.srcdoc = `<!doctype html>
<html>
<head><meta charset="utf-8"></head>
<body>
<script>
(function() {
  const cfg = ${serializedConfig};
  const logs = [];
  const errs = [];
  const fmt = (v) => {
    if (typeof v === "string") return v;
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  };

  // Shadow network primitives inside sandbox
  try {
    window.fetch = function() { throw new Error("Network access is disabled inside the coding sandbox."); };
    window.XMLHttpRequest = function() { throw new Error("Network access is disabled inside the coding sandbox."); };
  } catch (_) {}

  console.log = (...args) => logs.push(args.map(fmt).join(" "));
  console.info = (...args) => logs.push(args.map(fmt).join(" "));
  console.warn = (...args) => logs.push("[warn] " + args.map(fmt).join(" "));
  console.error = (...args) => errs.push(args.map(fmt).join(" "));

  const reply = (payload) => {
    parent.postMessage({ runId: cfg.runId, payload }, "*");
  };

  try {
    const wrapped = new Function(
      cfg.code +
      (cfg.fnName
        ? "\\nreturn typeof " + cfg.fnName + " === 'function' ? " + cfg.fnName + " : null;"
        : "\\nreturn null;")
    );
    const targetFn = wrapped();

    if (cfg.mode === "test") {
      if (!cfg.fnName || typeof targetFn !== "function") {
        reply({
          status: "runtime_error",
          stdout: logs.join("\\n"),
          stderr: "Expected function '" + (cfg.fnName || "solution") + "' was not found. Keep the starter function signature.",
          exit_code: 1,
          test_results: [],
        });
        return;
      }

      const results = cfg.testCases.map((tc) => {
        try {
          const clonedArgs = JSON.parse(JSON.stringify(tc.args));
          const actual = targetFn.apply(null, clonedArgs);
          return {
            id: tc.id,
            label: tc.label,
            input_display: tc.input_display,
            expected_display: tc.expected_display,
            expected_raw: tc.expected_output,
            actual_raw: actual,
            actual_display: fmt(actual),
            error: null,
            is_sample: !!tc.is_sample,
          };
        } catch (err) {
          return {
            id: tc.id,
            label: tc.label,
            input_display: tc.input_display,
            expected_display: tc.expected_display,
            expected_raw: tc.expected_output,
            actual_raw: null,
            actual_display: "",
            error: err && err.message ? err.message : String(err),
            is_sample: !!tc.is_sample,
          };
        }
      });

      reply({
        status: "evaluated_raw",
        stdout: logs.join("\\n"),
        stderr: errs.join("\\n"),
        exit_code: 0,
        raw_results: results,
      });
      return;
    }

    // "run" mode
    if (typeof targetFn === "function" && cfg.runArgs.length > 0) {
      const cloned = JSON.parse(JSON.stringify(cfg.runArgs));
      const out = targetFn.apply(null, cloned);
      logs.push("Return Value: " + fmt(out));
    }

    reply({
      status: errs.length ? "runtime_error" : "completed",
      stdout:
        logs.length || errs.length
          ? logs.join("\\n")
          : "(Executed with no console output. Add console.log(...) or provide arguments in Custom Input.)",
      stderr: errs.join("\\n"),
      exit_code: errs.length ? 1 : 0,
      test_results: [],
    });
  } catch (err) {
    reply({
      status: "runtime_error",
      stdout: logs.join("\\n"),
      stderr: (err && err.stack) ? err.message : String(err),
      exit_code: 1,
      test_results: [],
    });
  }
})();
</script>
</body>
</html>`;

    document.body.appendChild(iframe);
  }).then((res) => {
    if (res.status !== "evaluated_raw") return res;
    const testResults = (res.raw_results || []).map((item) => {
      const passed = !item.error && deepEqual(item.actual_raw, item.expected_raw);
      return {
        id: item.id,
        label: item.label,
        passed,
        input_display: item.input_display,
        expected_display: item.expected_display,
        actual_display: item.error ? "" : item.actual_display,
        error: item.error,
        is_sample: item.is_sample,
      };
    });
    return {
      status: testResults.length && testResults.every((t) => t.passed) ? "accepted" : "wrong_answer",
      language: "javascript",
      stdout: res.stdout,
      stderr: res.stderr,
      exit_code: 0,
      execution_time_ms: res.execution_time_ms,
      sandbox_configured: true,
      test_results: testResults,
    };
  });
}

function normalizeSqlValue(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Math.round(v * 1e6) / 1e6;
  return v;
}

function formatSqlRowsPreview(columns, rows) {
  if (!columns.length) return "(Query executed with 0 columns returned)";
  const header = columns.join(" | ");
  const body = rows.slice(0, 15).map((r) => r.map((c) => (c === null ? "NULL" : String(c))).join(" | "));
  return [header, "-".repeat(Math.min(header.length, 60)), ...body].join("\n");
}

function compareSqlResultSets(actualCols, actualRows, expectedCols, expectedRows, orderMatters) {
  const normActualCols = actualCols.map((c) => String(c).toLowerCase());
  const normExpectedCols = expectedCols.map((c) => String(c).toLowerCase());
  if (normActualCols.length !== normExpectedCols.length) return false;
  if (!normActualCols.every((c, idx) => c === normExpectedCols[idx])) return false;

  const normRows = (rows) =>
    rows.map((r) => r.map(normalizeSqlValue));

  const aRows = normRows(actualRows);
  const eRows = normRows(expectedRows);
  if (aRows.length !== eRows.length) return false;

  if (orderMatters) {
    return aRows.every((row, i) => deepEqual(row, eRows[i]));
  }

  const sortKey = (row) => JSON.stringify(row);
  const aSorted = [...aRows].sort((x, y) => sortKey(x).localeCompare(sortKey(y)));
  const eSorted = [...eRows].sort((x, y) => sortKey(x).localeCompare(sortKey(y)));
  return deepEqual(aSorted, eSorted);
}

function executeOnFreshSqlite(SQL, setupSql, querySql) {
  const db = new SQL.Database();
  try {
    if (setupSql && setupSql.trim()) {
      db.run(setupSql);
    }
    const execResults = db.exec(querySql);
    if (!execResults || execResults.length === 0) {
      return { columns: [], rows: [] };
    }
    const last = execResults[execResults.length - 1];
    return {
      columns: last.columns || [],
      rows: (last.values || []).slice(0, MAX_SQL_ROWS),
    };
  } finally {
    db.close();
  }
}

/**
 * Runs candidate SQL against an ephemeral in-memory SQLite WASM database.
 */
export async function runSqlInSandbox({
  code,
  customSetupSql = "",
  mode = "run",
  challenge = null,
}) {
  const startedAt = performance.now();
  if (!code || !code.trim()) {
    return {
      status: "runtime_error",
      language: "sql",
      stdout: "",
      stderr: "Please enter an SQL query before running.",
      exit_code: 1,
      execution_time_ms: 0,
      sandbox_configured: true,
      sql_result: null,
      test_results: [],
    };
  }

  try {
    const SQL = await getSqlModule();

    if (mode === "test" && challenge?.sql_test_cases?.length) {
      let firstResult = null;
      const testResults = challenge.sql_test_cases.map((tc, idx) => {
        const setup = tc.setup_sql || challenge.sql_setup || "";
        try {
          const res = executeOnFreshSqlite(SQL, setup, code);
          if (idx === 0) firstResult = res;
          const passed = compareSqlResultSets(
            res.columns,
            res.rows,
            tc.expected_columns || [],
            tc.expected_rows || [],
            Boolean(tc.order_matters)
          );
          return {
            id: tc.id,
            label: tc.label,
            passed,
            input_display: tc.label,
            expected_display: formatSqlRowsPreview(tc.expected_columns || [], tc.expected_rows || []),
            actual_display: formatSqlRowsPreview(res.columns, res.rows),
            actual_table: res,
            error: null,
            is_sample: Boolean(tc.is_sample),
          };
        } catch (err) {
          return {
            id: tc.id,
            label: tc.label,
            passed: false,
            input_display: tc.label,
            expected_display: formatSqlRowsPreview(tc.expected_columns || [], tc.expected_rows || []),
            actual_display: "",
            error: err?.message || String(err),
            is_sample: Boolean(tc.is_sample),
          };
        }
      });

      const elapsed = Math.max(1, Math.round(performance.now() - startedAt));
      const allPassed = testResults.every((t) => t.passed);
      const firstErr = testResults.find((t) => t.error)?.error || "";
      return {
        status: firstErr ? "runtime_error" : allPassed ? "accepted" : "wrong_answer",
        language: "sql",
        stdout: firstResult ? `${firstResult.rows.length} row(s) returned` : "",
        stderr: firstErr,
        exit_code: firstErr ? 1 : 0,
        execution_time_ms: elapsed,
        sandbox_configured: true,
        sql_result: firstResult,
        test_results: testResults,
      };
    }

    const setup = (customSetupSql && customSetupSql.trim())
      ? customSetupSql
      : (challenge?.sql_setup || "");
    const res = executeOnFreshSqlite(SQL, setup, code);
    const elapsed = Math.max(1, Math.round(performance.now() - startedAt));
    return {
      status: "completed",
      language: "sql",
      stdout: `${res.rows.length} row(s) returned`,
      stderr: "",
      exit_code: 0,
      execution_time_ms: elapsed,
      sandbox_configured: true,
      sql_result: res,
      test_results: [],
    };
  } catch (err) {
    return {
      status: "runtime_error",
      language: "sql",
      stdout: "",
      stderr: err?.message || String(err),
      exit_code: 1,
      execution_time_ms: Math.max(1, Math.round(performance.now() - startedAt)),
      sandbox_configured: true,
      sql_result: null,
      test_results: [],
    };
  }
}

export { formatValue };
