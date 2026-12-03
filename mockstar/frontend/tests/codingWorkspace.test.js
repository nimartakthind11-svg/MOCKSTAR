import { test, describe } from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatSessionSummary, buildFullReport } from "../src/utils/reportExport.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe("Integrated Code & SQL Editor Frontend Verification", () => {
  test("SQLite WASM sandbox executes queries against isolated in-memory tables", async () => {
    const wasmPath = path.resolve(__dirname, "../node_modules/sql.js/dist/sql-wasm.wasm");
    const wasmBinary = readFileSync(wasmPath);
    const SQL = await initSqlJs({ wasmBinary });

    const db = new SQL.Database();
    try {
      db.run(`
        CREATE TABLE Department (id INTEGER PRIMARY KEY, name TEXT);
        CREATE TABLE Employee (id INTEGER PRIMARY KEY, name TEXT, salary INTEGER, departmentId INTEGER);
        INSERT INTO Department VALUES (1, 'IT'), (2, 'Sales');
        INSERT INTO Employee VALUES
          (1, 'Joe', 70000, 1),
          (2, 'Jim', 90000, 1),
          (3, 'Henry', 80000, 2),
          (4, 'Sam', 60000, 2),
          (5, 'Max', 90000, 1);
      `);

      const results = db.exec(`
        WITH RankedSalaries AS (
          SELECT
            d.name AS Department,
            e.name AS Employee,
            e.salary AS Salary,
            DENSE_RANK() OVER (PARTITION BY e.departmentId ORDER BY e.salary DESC) AS rnk
          FROM Employee e
          JOIN Department d ON e.departmentId = d.id
        )
        SELECT Department, Employee, Salary
        FROM RankedSalaries
        WHERE rnk = 1
        ORDER BY Department ASC, Employee ASC;
      `);

      assert.equal(results.length, 1);
      assert.deepEqual(results[0].columns, ["Department", "Employee", "Salary"]);
      assert.deepEqual(results[0].values, [
        ["IT", "Jim", 90000],
        ["IT", "Max", 90000],
        ["Sales", "Henry", 80000],
      ]);
    } finally {
      db.close();
    }
  });

  test("reportExport helpers normalize coding sessions cleanly", () => {
    const summary = formatSessionSummary({
      id: "sess-1",
      interview_type: "coding",
      custom_role: null,
      difficulty: "medium",
      question_count: 3,
      focus_areas: ["SQL & Databases", "Arrays & Hashing"],
      status: "completed",
      score: 92,
      created_at: "2026-12-02T10:00:00Z",
    });

    assert.equal(summary.interviewType, "coding");
    assert.equal(summary.score, 92);
    assert.equal(summary.hasScore, true);

    const full = buildFullReport(
      {
        id: "sess-1",
        interview_type: "coding",
        difficulty: "medium",
        question_count: 3,
        focus_areas: ["SQL & Databases"],
        status: "completed",
        transcript: [
          { role: "interviewer", text: "Problem 1: High-Earning Employees", time: "10:00" },
          { role: "candidate", text: "```sql\nSELECT name FROM employees;\n```", time: "10:04" },
        ],
        created_at: "2026-12-02T10:00:00Z",
      },
      {
        score: 92,
        feedback: "Clean SQL query.",
        strengths: ["Accurate CTE"],
        weaknesses: [],
        coding_summary: [
          {
            challenge_id: "high-earning-employees",
            title: "High-Earning Employees",
            problem_type: "sql",
            difficulty: "easy",
            language: "sql",
            status: "submitted",
            sample_passed: 1,
            sample_total: 1,
            hidden_passed: null,
            hidden_total: 1,
            hidden_evaluation_mode: "ai_and_reference_review",
          },
        ],
      }
    );

    assert.equal(full.type, "coding");
    assert.equal(full.score, 92);
    assert.equal(full.transcript.length, 2);
    assert.equal(full.codingSummary.length, 1);
    assert.equal(full.codingSummary[0].challenge_id, "high-earning-employees");
  });
});
