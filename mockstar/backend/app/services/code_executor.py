"""
Secure Remote Code Execution Proxy.

SECURITY INVARIANT:
This module NEVER executes, compiles, or evaluates arbitrary user code on the
main FastAPI backend process (no exec, eval, compile, subprocess, or main-DB SQL).
Server-side execution requests are forwarded exclusively via HTTP to a separate,
isolated external sandbox container configured via CODE_SANDBOX_URL (e.g. Piston).
"""
import json
import time
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import httpx

from app.config import settings
from app.services.coding_bank import SUPPORTED_LANGUAGES, get_challenge_by_id

MAX_CODE_CHARS = 65_536
MAX_STDIN_CHARS = 16_384
MAX_OUTPUT_CHARS = 16_384

ALLOWED_LANGUAGE_IDS = {lang["id"] for lang in SUPPORTED_LANGUAGES}

_PISTON_RUNTIME_MAP: Dict[str, Dict[str, str]] = {
    "python": {"language": "python", "version": "3.10.0", "filename": "solution.py"},
    "javascript": {"language": "javascript", "version": "18.15.0", "filename": "solution.js"},
    "cpp": {"language": "c++", "version": "10.2.0", "filename": "solution.cpp"},
    "java": {"language": "java", "version": "15.0.2", "filename": "Solution.java"},
    "sql": {"language": "sqlite3", "version": "3.36.0", "filename": "query.sql"},
}


def _truncate(text: Optional[str], limit: int = MAX_OUTPUT_CHARS) -> str:
    if not text:
        return ""
    if len(text) <= limit:
        return text
    return f"{text[:limit]}\n... [output truncated to {limit} chars]"


def _validate_sandbox_url(url: str) -> str:
    cleaned = (url or "").strip().rstrip("/")
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("CODE_SANDBOX_URL must be a valid http(s) URL.")
    return cleaned


def _build_python_test_harness(code: str, function_name: str, test_cases: List[Dict[str, Any]]) -> str:
    serialized = json.dumps(
        [{"id": tc["id"], "args": tc["args"], "expected": tc["expected_output"]} for tc in test_cases]
    )
    return (
        f"{code}\n\n"
        "import json as _ms_json\n"
        f"_ms_cases = _ms_json.loads({serialized!r})\n"
        "_ms_results = []\n"
        "for _ms_tc in _ms_cases:\n"
        "    try:\n"
        f"        _ms_actual = {function_name}(*_ms_tc['args'])\n"
        "        _ms_passed = _ms_actual == _ms_tc['expected']\n"
        "        _ms_results.append({'id': _ms_tc['id'], 'passed': _ms_passed, 'actual': _ms_actual, 'error': None})\n"
        "    except Exception as _ms_err:\n"
        "        _ms_results.append({'id': _ms_tc['id'], 'passed': False, 'actual': None, 'error': str(_ms_err)})\n"
        "print('__MOCKSTAR_RESULTS__:' + _ms_json.dumps(_ms_results))\n"
    )


def _build_js_test_harness(code: str, function_name: str, test_cases: List[Dict[str, Any]]) -> str:
    serialized = json.dumps(
        [{"id": tc["id"], "args": tc["args"], "expected": tc["expected_output"]} for tc in test_cases]
    )
    return (
        f"{code}\n\n"
        f"const _msCases = {serialized};\n"
        "const _msResults = _msCases.map((tc) => {\n"
        "  try {\n"
        f"    const actual = {function_name}(...tc.args);\n"
        "    const passed = JSON.stringify(actual) === JSON.stringify(tc.expected);\n"
        "    return { id: tc.id, passed, actual, error: null };\n"
        "  } catch (err) {\n"
        "    return { id: tc.id, passed: false, actual: null, error: String(err && err.message ? err.message : err) };\n"
        "  }\n"
        "});\n"
        "console.log('__MOCKSTAR_RESULTS__:' + JSON.stringify(_msResults));\n"
    )


def _prepare_source_for_sandbox(
    language: str,
    code: str,
    mode: str,
    challenge: Optional[Dict[str, Any]],
    include_hidden: bool = False,
) -> str:
    if mode != "test" or not challenge or challenge.get("problem_type") != "programming":
        return code
    fn_name = challenge.get("function_name")
    all_cases = challenge.get("test_cases") or []
    test_cases = all_cases if include_hidden else [tc for tc in all_cases if tc.get("is_sample")]
    if not fn_name or not test_cases:
        return code
    if language == "python":
        return _build_python_test_harness(code, fn_name, test_cases)
    if language == "javascript":
        return _build_js_test_harness(code, fn_name, test_cases)
    return code


def _extract_test_results(
    stdout: str,
    stderr: str,
    challenge: Optional[Dict[str, Any]],
    include_hidden: bool = False,
) -> tuple[str, List[Dict[str, Any]], int, int]:
    marker = "__MOCKSTAR_RESULTS__:"
    if not challenge or marker not in stdout:
        return stdout, [], 0, 0

    clean_lines: List[str] = []
    parsed_items: List[Dict[str, Any]] = []
    for line in stdout.splitlines():
        if line.startswith(marker):
            raw_json = line[len(marker):].strip()
            try:
                parsed_items = json.loads(raw_json)
            except json.JSONDecodeError:
                parsed_items = []
        else:
            clean_lines.append(line)

    by_id = {tc["id"]: tc for tc in (challenge.get("test_cases") or [])}
    sample_results: List[Dict[str, Any]] = []
    hidden_passed = 0
    hidden_total = 0

    for item in parsed_items:
        tc = by_id.get(item.get("id"))
        if not tc:
            continue
        is_sample = bool(tc.get("is_sample", False))
        passed = bool(item.get("passed"))
        if not is_sample:
            if include_hidden:
                hidden_total += 1
                if passed:
                    hidden_passed += 1
            continue
        actual = item.get("actual")
        actual_display = "null" if actual is None and not item.get("error") else json.dumps(actual)
        sample_results.append(
            {
                "id": tc["id"],
                "label": tc["label"],
                "passed": passed,
                "input_display": tc["input_display"],
                "expected_display": tc["expected_display"],
                "actual_display": "" if item.get("error") else actual_display,
                "error": item.get("error") or (stderr if not passed and stderr else None),
                "is_sample": True,
            }
        )
    return "\n".join(clean_lines).strip(), sample_results, hidden_passed, hidden_total


async def execute_code_in_sandbox(
    *,
    language: str,
    code: str,
    stdin: str = "",
    mode: str = "run",
    challenge_id: Optional[str] = None,
    include_hidden: bool = False,
) -> Dict[str, Any]:
    """
    Forwards code execution to an external isolated sandbox service.
    Never executes arbitrary user code inside the FastAPI backend process.
    """
    lang = (language or "").strip().lower()
    if lang not in ALLOWED_LANGUAGE_IDS:
        raise ValueError(f"Unsupported language: {language}")
    if len(code) > MAX_CODE_CHARS:
        raise ValueError(f"Code exceeds maximum allowed length of {MAX_CODE_CHARS} characters.")
    if len(stdin) > MAX_STDIN_CHARS:
        raise ValueError(f"Standard input exceeds maximum allowed length of {MAX_STDIN_CHARS} characters.")

    sandbox_url = _validate_sandbox_url(settings.CODE_SANDBOX_URL)
    if not sandbox_url:
        return {
            "status": "sandbox_unconfigured",
            "language": lang,
            "stdout": "",
            "stderr": "",
            "exit_code": None,
            "execution_time_ms": 0,
            "sandbox_configured": False,
            "message": (
                "Remote execution sandbox (CODE_SANDBOX_URL) is not configured on the backend. "
                "JavaScript and SQL run directly in your browser's isolated sandbox; "
                "for Python, C++, or Java, configure an external Piston/container sandbox or submit directly for AI evaluation."
            ),
            "test_results": [],
        }

    challenge = get_challenge_by_id(challenge_id) if challenge_id else None
    source_to_run = _prepare_source_for_sandbox(lang, code, mode, challenge, include_hidden=include_hidden)
    runtime = _PISTON_RUNTIME_MAP[lang]
    provider = (settings.CODE_SANDBOX_PROVIDER or "piston").strip().lower()

    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=settings.CODE_SANDBOX_TIMEOUT_SECONDS) as client:
            if provider == "piston":
                endpoint = sandbox_url if sandbox_url.endswith("/execute") else f"{sandbox_url}/api/v2/execute"
                payload = {
                    "language": runtime["language"],
                    "version": runtime["version"],
                    "files": [{"name": runtime["filename"], "content": source_to_run}],
                    "stdin": stdin or "",
                    "compile_timeout": 8000,
                    "run_timeout": 4000,
                }
            else:
                endpoint = sandbox_url if sandbox_url.endswith("/execute") else f"{sandbox_url}/execute"
                payload = {
                    "language": lang,
                    "code": source_to_run,
                    "stdin": stdin or "",
                }

            resp = await client.post(endpoint, json=payload)
            elapsed_ms = int((time.perf_counter() - started) * 1000)

            if resp.status_code >= 400:
                return {
                    "status": "sandbox_error",
                    "language": lang,
                    "stdout": "",
                    "stderr": f"Sandbox service returned HTTP {resp.status_code}.",
                    "exit_code": None,
                    "execution_time_ms": elapsed_ms,
                    "sandbox_configured": True,
                    "message": "The isolated execution sandbox rejected the request.",
                    "test_results": [],
                }

            data = resp.json()
    except httpx.TimeoutException:
        return {
            "status": "timeout",
            "language": lang,
            "stdout": "",
            "stderr": "Execution timed out in the isolated sandbox.",
            "exit_code": None,
            "execution_time_ms": int((time.perf_counter() - started) * 1000),
            "sandbox_configured": True,
            "message": "Time limit exceeded while waiting for isolated sandbox execution.",
            "test_results": [],
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "status": "sandbox_unreachable",
            "language": lang,
            "stdout": "",
            "stderr": str(exc),
            "exit_code": None,
            "execution_time_ms": int((time.perf_counter() - started) * 1000),
            "sandbox_configured": True,
            "message": "Could not reach the configured remote execution sandbox.",
            "test_results": [],
        }

    # Normalize Piston v2 vs custom sandbox payloads
    if "run" in data or "compile" in data:
        compile_res = data.get("compile") or {}
        run_res = data.get("run") or {}
        compile_err = _truncate(compile_res.get("stderr") or compile_res.get("output"))
        if compile_res.get("code") not in (None, 0):
            return {
                "status": "compile_error",
                "language": lang,
                "stdout": _truncate(compile_res.get("stdout")),
                "stderr": compile_err or "Compilation failed.",
                "exit_code": compile_res.get("code"),
                "execution_time_ms": elapsed_ms,
                "sandbox_configured": True,
                "message": "Compilation error.",
                "test_results": [],
            }
        raw_stdout = run_res.get("stdout") or ""
        raw_stderr = run_res.get("stderr") or ""
        exit_code = run_res.get("code", 0)
    else:
        raw_stdout = data.get("stdout") or ""
        raw_stderr = data.get("stderr") or ""
        exit_code = data.get("exit_code", 0)

    stdout_clean, test_results, hidden_passed, hidden_total = _extract_test_results(
        raw_stdout, raw_stderr, challenge, include_hidden=include_hidden
    )
    stdout_clean = _truncate(stdout_clean)
    stderr_clean = _truncate(raw_stderr)

    all_passed = (
        (not test_results or all(t["passed"] for t in test_results))
        and (not include_hidden or hidden_passed == hidden_total)
        and (bool(test_results) or hidden_total > 0)
    )

    if exit_code not in (None, 0):
        status_label = "runtime_error"
    elif all_passed:
        status_label = "accepted"
    elif test_results or hidden_total > 0:
        status_label = "wrong_answer"
    else:
        status_label = "completed"

    return {
        "status": status_label,
        "language": lang,
        "stdout": stdout_clean,
        "stderr": stderr_clean,
        "exit_code": exit_code,
        "execution_time_ms": elapsed_ms,
        "sandbox_configured": True,
        "message": None,
        "test_results": test_results,
        "hidden_passed": hidden_passed if include_hidden else None,
        "hidden_total": hidden_total if include_hidden else 0,
    }
