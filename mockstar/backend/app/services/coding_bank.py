"""
Structured Coding & SQL Interview Challenge Bank.

Provides curated programming and SQL challenges across Easy, Medium, and Hard
difficulties with:
- Minimal candidate starter templates (`starter_code`)
- Backend-only `reference_solutions` (never serialized to clients)
- Sample test cases (client-visible) and hidden grading test cases (backend-only)
- Randomized, difficulty-aware selection that avoids recently attempted problems
"""
import copy
import random
from typing import Any, Dict, List, Optional, Sequence

SUPPORTED_LANGUAGES: List[Dict[str, Any]] = [
    {
        "id": "python",
        "name": "Python",
        "version": "3.11",
        "extension": ".py",
        "category": "programming",
        "execution_mode": "remote_sandbox",
    },
    {
        "id": "javascript",
        "name": "JavaScript",
        "version": "ES2023",
        "extension": ".js",
        "category": "programming",
        "execution_mode": "browser_sandbox",
    },
    {
        "id": "cpp",
        "name": "C++",
        "version": "C++17",
        "extension": ".cpp",
        "category": "programming",
        "execution_mode": "remote_sandbox",
    },
    {
        "id": "java",
        "name": "Java",
        "version": "OpenJDK 17",
        "extension": ".java",
        "category": "programming",
        "execution_mode": "remote_sandbox",
    },
    {
        "id": "sql",
        "name": "SQL",
        "version": "SQLite / PostgreSQL",
        "extension": ".sql",
        "category": "sql",
        "execution_mode": "browser_sandbox",
    },
]

CODING_CHALLENGES: List[Dict[str, Any]] = [
    # ------------------------------------------------------------------ EASY (Programming)
    {
        "id": "two-sum",
        "title": "Two Sum",
        "problem_type": "programming",
        "difficulty": "easy",
        "category": "Arrays & Hashing",
        "time_complexity": "O(n)",
        "space_complexity": "O(n)",
        "function_name": "twoSum",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "Given an array of integers `nums` and an integer `target`, return indices of the two numbers "
            "such that they add up to `target`.\n\n"
            "You may assume that each input would have **exactly one solution**, and you may not use the "
            "same element twice. Return the pair of indices in ascending order `[i, j]`."
        ),
        "examples": [
            {
                "input": "nums = [2, 7, 11, 15], target = 9",
                "output": "[0, 1]",
                "explanation": "nums[0] + nums[1] == 2 + 7 == 9, so we return [0, 1].",
            },
            {
                "input": "nums = [3, 2, 4], target = 6",
                "output": "[1, 2]",
                "explanation": "nums[1] + nums[2] == 2 + 4 == 6.",
            },
        ],
        "constraints": [
            "2 <= nums.length <= 10^4",
            "-10^9 <= nums[i] <= 10^9",
            "-10^9 <= target <= 10^9",
            "Only one valid answer exists.",
        ],
        "hints": [
            "A brute-force nested loop checks all pairs in O(n^2). Can you store previously visited values in a hash map?",
            "For each index i, look up whether (target - nums[i]) already exists in your map.",
        ],
        "default_stdin": "[2, 7, 11, 15]\n9",
        "starter_code": {
            "python": (
                "def twoSum(nums, target):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {number[]} nums\n"
                " * @param {number} target\n"
                " * @return {number[]}\n"
                " */\n"
                "function twoSum(nums, target) {\n"
                "  // Write your solution here\n"
                "  return [];\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <vector>\n"
                "using namespace std;\n\n"
                "vector<int> twoSum(const vector<int>& nums, int target) {\n"
                "    // Write your solution here\n"
                "    return {};\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "import java.util.*;\n\n"
                "public class Solution {\n"
                "    public static int[] twoSum(int[] nums, int target) {\n"
                "        // Write your solution here\n"
                "        return new int[0];\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def twoSum(nums, target):\n"
                "    seen = {}\n"
                "    for i, num in enumerate(nums):\n"
                "        comp = target - num\n"
                "        if comp in seen:\n"
                "            return [seen[comp], i]\n"
                "        seen[num] = i\n"
                "    return []\n"
            ),
            "javascript": (
                "function twoSum(nums, target) {\n"
                "  const seen = new Map();\n"
                "  for (let i = 0; i < nums.length; i++) {\n"
                "    const comp = target - nums[i];\n"
                "    if (seen.has(comp)) return [seen.get(comp), i];\n"
                "    seen.set(nums[i], i);\n"
                "  }\n"
                "  return [];\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Sample Case 1",
                "args": [[2, 7, 11, 15], 9],
                "input_display": "nums = [2, 7, 11, 15], target = 9",
                "expected_output": [0, 1],
                "expected_display": "[0, 1]",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "Sample Case 2",
                "args": [[3, 2, 4], 6],
                "input_display": "nums = [3, 2, 4], target = 6",
                "expected_output": [1, 2],
                "expected_display": "[1, 2]",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Duplicate Values",
                "args": [[3, 3], 6],
                "input_display": "nums = [3, 3], target = 6",
                "expected_output": [0, 1],
                "expected_display": "[0, 1]",
                "is_sample": False,
            },
            {
                "id": "tc-4",
                "label": "Negative Numbers",
                "args": [[-3, 4, 3, 90], 0],
                "input_display": "nums = [-3, 4, 3, 90], target = 0",
                "expected_output": [0, 2],
                "expected_display": "[0, 2]",
                "is_sample": False,
            },
        ],
    },
    {
        "id": "valid-parentheses",
        "title": "Valid Parentheses",
        "problem_type": "programming",
        "difficulty": "easy",
        "category": "Stacks & Strings",
        "time_complexity": "O(n)",
        "space_complexity": "O(n)",
        "function_name": "isValid",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "Given a string `s` containing just the characters `'('`, `')'`, `'{'`, `'}'`, `'['`, and `']'`, "
            "determine if the input string is valid.\n\n"
            "An input string is valid if:\n"
            "1. Open brackets must be closed by the same type of brackets.\n"
            "2. Open brackets must be closed in the correct order.\n"
            "3. Every close bracket has a corresponding open bracket of the same type."
        ),
        "examples": [
            {
                "input": 's = "()[]{}"',
                "output": "true",
                "explanation": "Every opening bracket is matched and closed in order.",
            },
            {
                "input": 's = "(]"',
                "output": "false",
                "explanation": "Round open bracket cannot be closed by a square bracket.",
            },
        ],
        "constraints": [
            "1 <= s.length <= 10^4",
            "s consists only of characters '()[]{}'.",
        ],
        "hints": [
            "Use a stack to keep track of the expected closing bracket for each opening bracket.",
            "When a closing bracket appears, pop the stack and verify it matches.",
        ],
        "default_stdin": "()[]{}",
        "starter_code": {
            "python": (
                "def isValid(s):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {string} s\n"
                " * @return {boolean}\n"
                " */\n"
                "function isValid(s) {\n"
                "  // Write your solution here\n"
                "  return false;\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <string>\n"
                "using namespace std;\n\n"
                "bool isValid(const string& s) {\n"
                "    // Write your solution here\n"
                "    return false;\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "import java.util.*;\n\n"
                "public class Solution {\n"
                "    public static boolean isValid(String s) {\n"
                "        // Write your solution here\n"
                "        return false;\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def isValid(s):\n"
                "    stack = []\n"
                "    pairs = {')': '(', '}': '{', ']': '['}\n"
                "    for ch in s:\n"
                "        if ch in pairs:\n"
                "            if not stack or stack[-1] != pairs[ch]:\n"
                "                return False\n"
                "            stack.pop()\n"
                "        else:\n"
                "            stack.append(ch)\n"
                "    return len(stack) == 0\n"
            ),
            "javascript": (
                "function isValid(s) {\n"
                "  const stack = [];\n"
                "  const pairs = { ')': '(', '}': '{', ']': '[' };\n"
                "  for (const ch of s) {\n"
                "    if (ch in pairs) {\n"
                "      if (stack.pop() !== pairs[ch]) return false;\n"
                "    } else {\n"
                "      stack.push(ch);\n"
                "    }\n"
                "  }\n"
                "  return stack.length === 0;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Balanced Mixed",
                "args": ["()[]{}"],
                "input_display": 's = "()[]{}"',
                "expected_output": True,
                "expected_display": "true",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "Mismatched Pair",
                "args": ["(]"],
                "input_display": 's = "(]"',
                "expected_output": False,
                "expected_display": "false",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Nested Brackets",
                "args": ["{[]}"],
                "input_display": 's = "{[]}"',
                "expected_output": True,
                "expected_display": "true",
                "is_sample": False,
            },
            {
                "id": "tc-4",
                "label": "Unclosed Open Bracket",
                "args": ["((("],
                "input_display": 's = "((("',
                "expected_output": False,
                "expected_display": "false",
                "is_sample": False,
            },
        ],
    },
    {
        "id": "best-time-buy-sell-stock",
        "title": "Best Time to Buy and Sell Stock",
        "problem_type": "programming",
        "difficulty": "easy",
        "category": "Arrays & Hashing",
        "time_complexity": "O(n)",
        "space_complexity": "O(1)",
        "function_name": "maxProfit",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "You are given an array `prices` where `prices[i]` is the price of a given stock on the `i`-th day.\n\n"
            "You want to maximize your profit by choosing a **single day** to buy one stock and choosing a "
            "**different day in the future** to sell that stock. Return the maximum profit you can achieve. "
            "If you cannot achieve any profit, return `0`."
        ),
        "examples": [
            {
                "input": "prices = [7, 1, 5, 3, 6, 4]",
                "output": "5",
                "explanation": "Buy on day 2 (price = 1) and sell on day 5 (price = 6), profit = 6 - 1 = 5.",
            },
            {
                "input": "prices = [7, 6, 4, 3, 1]",
                "output": "0",
                "explanation": "Prices strictly decrease, so max profit is 0.",
            },
        ],
        "constraints": [
            "1 <= prices.length <= 10^5",
            "0 <= prices[i] <= 10^4",
        ],
        "hints": [
            "Track the lowest price seen so far as you iterate from left to right.",
            "At each day, compute `price - min_price` and update the maximum profit.",
        ],
        "default_stdin": "[7, 1, 5, 3, 6, 4]",
        "starter_code": {
            "python": (
                "def maxProfit(prices):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {number[]} prices\n"
                " * @return {number}\n"
                " */\n"
                "function maxProfit(prices) {\n"
                "  // Write your solution here\n"
                "  return 0;\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <vector>\n"
                "using namespace std;\n\n"
                "int maxProfit(const vector<int>& prices) {\n"
                "    // Write your solution here\n"
                "    return 0;\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "public class Solution {\n"
                "    public static int maxProfit(int[] prices) {\n"
                "        // Write your solution here\n"
                "        return 0;\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def maxProfit(prices):\n"
                "    min_price = prices[0]\n"
                "    best = 0\n"
                "    for p in prices[1:]:\n"
                "        min_price = min(min_price, p)\n"
                "        best = max(best, p - min_price)\n"
                "    return best\n"
            ),
            "javascript": (
                "function maxProfit(prices) {\n"
                "  let minPrice = prices[0];\n"
                "  let best = 0;\n"
                "  for (let i = 1; i < prices.length; i++) {\n"
                "    if (prices[i] < minPrice) minPrice = prices[i];\n"
                "    else if (prices[i] - minPrice > best) best = prices[i] - minPrice;\n"
                "  }\n"
                "  return best;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Standard Gain",
                "args": [[7, 1, 5, 3, 6, 4]],
                "input_display": "prices = [7, 1, 5, 3, 6, 4]",
                "expected_output": 5,
                "expected_display": "5",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "No Profit Possible",
                "args": [[7, 6, 4, 3, 1]],
                "input_display": "prices = [7, 6, 4, 3, 1]",
                "expected_output": 0,
                "expected_display": "0",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Single Day",
                "args": [[5]],
                "input_display": "prices = [5]",
                "expected_output": 0,
                "expected_display": "0",
                "is_sample": False,
            },
        ],
    },

    # ------------------------------------------------------------------ EASY (SQL)
    {
        "id": "high-earning-employees",
        "title": "High-Earning Employees",
        "problem_type": "sql",
        "difficulty": "easy",
        "category": "SQL & Databases",
        "time_complexity": "O(n log n)",
        "space_complexity": "O(n)",
        "supported_languages": ["sql"],
        "description": (
            "Write an SQL query to retrieve the `name`, `department`, and `salary` of all employees "
            "who earn **at least 80,000**, ordered by `salary` descending (and `name` ascending to break ties)."
        ),
        "examples": [
            {
                "input": "employees table (5 rows, salaries 62000–115000)",
                "output": "Rows where salary >= 80000 sorted by salary DESC, name ASC",
                "explanation": "Filter with WHERE salary >= 80000 and sort the result set.",
            }
        ],
        "constraints": [
            "Return exact columns: name, department, salary",
            "Order results by salary DESC, then name ASC",
        ],
        "hints": [
            "Use a WHERE clause to filter salary >= 80000.",
            "Remember to specify both ORDER BY salary DESC, name ASC.",
        ],
        "sql_schema": [
            {
                "table_name": "employees",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "name", "type": "TEXT"},
                    {"name": "department", "type": "TEXT"},
                    {"name": "salary", "type": "INTEGER"},
                ],
                "sample_rows": [
                    [1, "Aarav Mehta", "Engineering", 115000],
                    [2, "Priya Nair", "Product", 88000],
                    [3, "Liam Chen", "Design", 74000],
                    [4, "Sofia Rossi", "Engineering", 88000],
                    [5, "Noah Patel", "Marketing", 62000],
                ],
            }
        ],
        "sql_setup": (
            "CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, department TEXT, salary INTEGER);\n"
            "INSERT INTO employees VALUES\n"
            "  (1, 'Aarav Mehta', 'Engineering', 115000),\n"
            "  (2, 'Priya Nair', 'Product', 88000),\n"
            "  (3, 'Liam Chen', 'Design', 74000),\n"
            "  (4, 'Sofia Rossi', 'Engineering', 88000),\n"
            "  (5, 'Noah Patel', 'Marketing', 62000);"
        ),
        "starter_code": {
            "sql": (
                "-- Table: employees(id, name, department, salary)\n"
                "-- Write your SQL query below\n\n"
                "SELECT\n"
                "    \n"
                "FROM employees;\n"
            )
        },
        "reference_solutions": {
            "sql": (
                "SELECT name, department, salary\n"
                "FROM employees\n"
                "WHERE salary >= 80000\n"
                "ORDER BY salary DESC, name ASC;"
            )
        },
        "sql_test_cases": [
            {
                "id": "sql-tc-1",
                "label": "Default Dataset",
                "setup_sql": None,
                "expected_columns": ["name", "department", "salary"],
                "expected_rows": [
                    ["Aarav Mehta", "Engineering", 115000],
                    ["Priya Nair", "Product", 88000],
                    ["Sofia Rossi", "Engineering", 88000],
                ],
                "order_matters": True,
                "is_sample": True,
            },
            {
                "id": "sql-tc-2",
                "label": "Boundary Salary (Exactly 80000)",
                "setup_sql": (
                    "CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT, department TEXT, salary INTEGER);\n"
                    "INSERT INTO employees VALUES\n"
                    "  (1, 'Maya', 'Data', 80000),\n"
                    "  (2, 'Zane', 'Data', 79999),\n"
                    "  (3, 'Elena', 'Infra', 95000);"
                ),
                "expected_columns": ["name", "department", "salary"],
                "expected_rows": [
                    ["Elena", "Infra", 95000],
                    ["Maya", "Data", 80000],
                ],
                "order_matters": True,
                "is_sample": False,
            },
        ],
    },
    {
        "id": "customers-without-orders",
        "title": "Customers Who Never Ordered",
        "problem_type": "sql",
        "difficulty": "easy",
        "category": "SQL & Databases",
        "time_complexity": "O(n)",
        "space_complexity": "O(n)",
        "supported_languages": ["sql"],
        "description": (
            "Given tables `Customers(id, name)` and `Orders(id, customerId)`, write an SQL query to find all "
            "customers who have **never placed an order**.\n\n"
            "Return a single column named `Customers`, ordered alphabetically (`Customers ASC`)."
        ),
        "examples": [
            {
                "input": "Customers: Joe, Henry, Sam, Max; Orders for Joe and Sam",
                "output": "Henry, Max",
                "explanation": "Henry and Max have no matching rows in Orders.",
            }
        ],
        "constraints": [
            "Return exact column alias: Customers",
            "Order alphabetically by Customers ASC",
        ],
        "hints": [
            "Use a LEFT JOIN from Customers to Orders and filter WHERE o.id IS NULL.",
            "Alternatively, use NOT EXISTS or NOT IN (being careful with NULLs).",
        ],
        "sql_schema": [
            {
                "table_name": "Customers",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "name", "type": "TEXT"},
                ],
                "sample_rows": [[1, "Joe"], [2, "Henry"], [3, "Sam"], [4, "Max"]],
            },
            {
                "table_name": "Orders",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "customerId", "type": "INTEGER"},
                ],
                "sample_rows": [[1, 3], [2, 1]],
            },
        ],
        "sql_setup": (
            "CREATE TABLE Customers (id INTEGER PRIMARY KEY, name TEXT);\n"
            "CREATE TABLE Orders (id INTEGER PRIMARY KEY, customerId INTEGER);\n"
            "INSERT INTO Customers VALUES (1, 'Joe'), (2, 'Henry'), (3, 'Sam'), (4, 'Max');\n"
            "INSERT INTO Orders VALUES (1, 3), (2, 1);"
        ),
        "starter_code": {
            "sql": (
                "-- Tables: Customers(id, name), Orders(id, customerId)\n"
                "-- Write your SQL query below\n\n"
                "SELECT\n"
                "    \n"
                "FROM Customers;\n"
            )
        },
        "reference_solutions": {
            "sql": (
                "SELECT c.name AS Customers\n"
                "FROM Customers c\n"
                "LEFT JOIN Orders o ON c.id = o.customerId\n"
                "WHERE o.id IS NULL\n"
                "ORDER BY Customers ASC;"
            )
        },
        "sql_test_cases": [
            {
                "id": "sql-tc-1",
                "label": "Sample Tables",
                "setup_sql": None,
                "expected_columns": ["Customers"],
                "expected_rows": [["Henry"], ["Max"]],
                "order_matters": True,
                "is_sample": True,
            },
            {
                "id": "sql-tc-2",
                "label": "All Customers Ordered",
                "setup_sql": (
                    "CREATE TABLE Customers (id INTEGER PRIMARY KEY, name TEXT);\n"
                    "CREATE TABLE Orders (id INTEGER PRIMARY KEY, customerId INTEGER);\n"
                    "INSERT INTO Customers VALUES (1, 'Alice'), (2, 'Bob');\n"
                    "INSERT INTO Orders VALUES (10, 1), (11, 2);"
                ),
                "expected_columns": ["Customers"],
                "expected_rows": [],
                "order_matters": True,
                "is_sample": False,
            },
        ],
    },

    # ------------------------------------------------------------------ MEDIUM (Programming)
    {
        "id": "longest-substring",
        "title": "Longest Substring Without Repeating Characters",
        "problem_type": "programming",
        "difficulty": "medium",
        "category": "Strings & Sliding Window",
        "time_complexity": "O(n)",
        "space_complexity": "O(min(n, m))",
        "function_name": "lengthOfLongestSubstring",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "Given a string `s`, find the length of the **longest substring** without repeating characters.\n\n"
            "A substring is a contiguous sequence of characters within the string."
        ),
        "examples": [
            {
                "input": 's = "abcabcbb"',
                "output": "3",
                "explanation": 'The longest substring without duplicates is "abc", length 3.',
            },
            {
                "input": 's = "pwwkew"',
                "output": "3",
                "explanation": 'The answer is "wke" with length 3.',
            },
        ],
        "constraints": [
            "0 <= s.length <= 5 * 10^4",
            "s consists of English letters, digits, symbols, and spaces.",
        ],
        "hints": [
            "Maintain a sliding window `[left, right]` with a hash map of each character's last seen index.",
            "When a duplicate character falls inside the active window (`lastSeen >= left`), advance `left` to `lastSeen + 1`.",
        ],
        "default_stdin": "abcabcbb",
        "starter_code": {
            "python": (
                "def lengthOfLongestSubstring(s):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {string} s\n"
                " * @return {number}\n"
                " */\n"
                "function lengthOfLongestSubstring(s) {\n"
                "  // Write your solution here\n"
                "  return 0;\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <string>\n"
                "using namespace std;\n\n"
                "int lengthOfLongestSubstring(const string& s) {\n"
                "    // Write your solution here\n"
                "    return 0;\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "import java.util.*;\n\n"
                "public class Solution {\n"
                "    public static int lengthOfLongestSubstring(String s) {\n"
                "        // Write your solution here\n"
                "        return 0;\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def lengthOfLongestSubstring(s):\n"
                "    last_seen = {}\n"
                "    left = best = 0\n"
                "    for right, ch in enumerate(s):\n"
                "        if ch in last_seen and last_seen[ch] >= left:\n"
                "            left = last_seen[ch] + 1\n"
                "        last_seen[ch] = right\n"
                "        best = max(best, right - left + 1)\n"
                "    return best\n"
            ),
            "javascript": (
                "function lengthOfLongestSubstring(s) {\n"
                "  const lastSeen = new Map();\n"
                "  let left = 0, best = 0;\n"
                "  for (let right = 0; right < s.length; right++) {\n"
                "    const ch = s[right];\n"
                "    if (lastSeen.has(ch) && lastSeen.get(ch) >= left) left = lastSeen.get(ch) + 1;\n"
                "    lastSeen.set(ch, right);\n"
                "    best = Math.max(best, right - left + 1);\n"
                "  }\n"
                "  return best;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Sample Case 1",
                "args": ["abcabcbb"],
                "input_display": 's = "abcabcbb"',
                "expected_output": 3,
                "expected_display": "3",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "All Identical",
                "args": ["bbbbb"],
                "input_display": 's = "bbbbb"',
                "expected_output": 1,
                "expected_display": "1",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Middle Reset",
                "args": ["pwwkew"],
                "input_display": 's = "pwwkew"',
                "expected_output": 3,
                "expected_display": "3",
                "is_sample": False,
            },
            {
                "id": "tc-4",
                "label": "Empty String",
                "args": [""],
                "input_display": 's = ""',
                "expected_output": 0,
                "expected_display": "0",
                "is_sample": False,
            },
        ],
    },
    {
        "id": "max-subarray",
        "title": "Maximum Subarray",
        "problem_type": "programming",
        "difficulty": "medium",
        "category": "Arrays & Dynamic Programming",
        "time_complexity": "O(n)",
        "space_complexity": "O(1)",
        "function_name": "maxSubArray",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "Given an integer array `nums`, find the contiguous subarray (containing at least one number) "
            "which has the largest sum and return **its sum**."
        ),
        "examples": [
            {
                "input": "nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]",
                "output": "6",
                "explanation": "The subarray [4, -1, 2, 1] has the largest sum 6.",
            },
            {
                "input": "nums = [5, 4, -1, 7, 8]",
                "output": "23",
                "explanation": "The entire array sums to 23.",
            },
        ],
        "constraints": [
            "1 <= nums.length <= 10^5",
            "-10^4 <= nums[i] <= 10^4",
        ],
        "hints": [
            "Kadane's algorithm tracks the maximum subarray sum ending at the current index.",
            "At each number x, choose between starting fresh at x or extending the previous subarray (`cur + x`).",
        ],
        "default_stdin": "[-2, 1, -3, 4, -1, 2, 1, -5, 4]",
        "starter_code": {
            "python": (
                "def maxSubArray(nums):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {number[]} nums\n"
                " * @return {number}\n"
                " */\n"
                "function maxSubArray(nums) {\n"
                "  // Write your solution here\n"
                "  return 0;\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <vector>\n"
                "using namespace std;\n\n"
                "int maxSubArray(const vector<int>& nums) {\n"
                "    // Write your solution here\n"
                "    return 0;\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "public class Solution {\n"
                "    public static int maxSubArray(int[] nums) {\n"
                "        // Write your solution here\n"
                "        return 0;\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def maxSubArray(nums):\n"
                "    cur = best = nums[0]\n"
                "    for x in nums[1:]:\n"
                "        cur = max(x, cur + x)\n"
                "        best = max(best, cur)\n"
                "    return best\n"
            ),
            "javascript": (
                "function maxSubArray(nums) {\n"
                "  let cur = nums[0], best = nums[0];\n"
                "  for (let i = 1; i < nums.length; i++) {\n"
                "    cur = Math.max(nums[i], cur + nums[i]);\n"
                "    best = Math.max(best, cur);\n"
                "  }\n"
                "  return best;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Mixed Signs",
                "args": [[-2, 1, -3, 4, -1, 2, 1, -5, 4]],
                "input_display": "nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]",
                "expected_output": 6,
                "expected_display": "6",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "Single Element",
                "args": [[1]],
                "input_display": "nums = [1]",
                "expected_output": 1,
                "expected_display": "1",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "All Negative",
                "args": [[-5, -2, -9, -1]],
                "input_display": "nums = [-5, -2, -9, -1]",
                "expected_output": -1,
                "expected_display": "-1",
                "is_sample": False,
            },
        ],
    },
    {
        "id": "product-except-self",
        "title": "Product of Array Except Self",
        "problem_type": "programming",
        "difficulty": "medium",
        "category": "Arrays & Hashing",
        "time_complexity": "O(n)",
        "space_complexity": "O(1) extra",
        "function_name": "productExceptSelf",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "Given an integer array `nums`, return an array `answer` such that `answer[i]` is equal to the "
            "product of all the elements of `nums` except `nums[i]`.\n\n"
            "You must write an algorithm that runs in **O(n)** time and **without using the division operation**."
        ),
        "examples": [
            {
                "input": "nums = [1, 2, 3, 4]",
                "output": "[24, 12, 8, 6]",
                "explanation": "Products excluding each index are 24, 12, 8, and 6.",
            },
            {
                "input": "nums = [-1, 1, 0, -3, 3]",
                "output": "[0, 0, 9, 0, 0]",
                "explanation": "Only index 2 (where value is 0) has a non-zero product of remaining elements.",
            },
        ],
        "constraints": [
            "2 <= nums.length <= 10^5",
            "-30 <= nums[i] <= 30",
            "Do not use division.",
        ],
        "hints": [
            "Compute prefix products in a forward pass, then multiply by suffix products in a backward pass.",
        ],
        "default_stdin": "[1, 2, 3, 4]",
        "starter_code": {
            "python": (
                "def productExceptSelf(nums):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {number[]} nums\n"
                " * @return {number[]}\n"
                " */\n"
                "function productExceptSelf(nums) {\n"
                "  // Write your solution here\n"
                "  return [];\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <vector>\n"
                "using namespace std;\n\n"
                "vector<int> productExceptSelf(const vector<int>& nums) {\n"
                "    // Write your solution here\n"
                "    return {};\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "public class Solution {\n"
                "    public static int[] productExceptSelf(int[] nums) {\n"
                "        // Write your solution here\n"
                "        return new int[0];\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def productExceptSelf(nums):\n"
                "    n = len(nums)\n"
                "    out = [1] * n\n"
                "    prefix = 1\n"
                "    for i in range(n):\n"
                "        out[i] = prefix\n"
                "        prefix *= nums[i]\n"
                "    suffix = 1\n"
                "    for i in range(n - 1, -1, -1):\n"
                "        out[i] *= suffix\n"
                "        suffix *= nums[i]\n"
                "    return out\n"
            ),
            "javascript": (
                "function productExceptSelf(nums) {\n"
                "  const n = nums.length;\n"
                "  const out = new Array(n).fill(1);\n"
                "  let prefix = 1;\n"
                "  for (let i = 0; i < n; i++) { out[i] = prefix; prefix *= nums[i]; }\n"
                "  let suffix = 1;\n"
                "  for (let i = n - 1; i >= 0; i--) { out[i] *= suffix; suffix *= nums[i]; }\n"
                "  return out;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Positive Integers",
                "args": [[1, 2, 3, 4]],
                "input_display": "nums = [1, 2, 3, 4]",
                "expected_output": [24, 12, 8, 6],
                "expected_display": "[24, 12, 8, 6]",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "Contains Zero",
                "args": [[-1, 1, 0, -3, 3]],
                "input_display": "nums = [-1, 1, 0, -3, 3]",
                "expected_output": [0, 0, 9, 0, 0],
                "expected_display": "[0, 0, 9, 0, 0]",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Two Zeros",
                "args": [[0, 4, 0, 2]],
                "input_display": "nums = [0, 4, 0, 2]",
                "expected_output": [0, 0, 0, 0],
                "expected_display": "[0, 0, 0, 0]",
                "is_sample": False,
            },
        ],
    },

    # ------------------------------------------------------------------ MEDIUM (SQL)
    {
        "id": "department-highest-salary",
        "title": "Department Highest Salary",
        "problem_type": "sql",
        "difficulty": "medium",
        "category": "SQL & Databases",
        "time_complexity": "O(n log n)",
        "space_complexity": "O(n)",
        "supported_languages": ["sql"],
        "description": (
            "Write an SQL query to find employees who earn the **highest salary** in each department.\n\n"
            "If multiple employees tie for the top salary in a department, include all of them. "
            "Return columns `Department`, `Employee`, and `Salary`, ordered by `Department` ASC, `Employee` ASC."
        ),
        "examples": [
            {
                "input": "Employee(id, name, salary, departmentId) joined with Department(id, name)",
                "output": "IT | Jim | 90000, IT | Max | 90000, Sales | Henry | 80000",
                "explanation": "Both Jim and Max tie for highest salary (90000) in IT; Henry leads Sales (80000).",
            }
        ],
        "constraints": [
            "Return exact column aliases: Department, Employee, Salary",
            "Include ties for maximum salary per department",
            "Order by Department ASC, Employee ASC",
        ],
        "hints": [
            "Use a CTE with DENSE_RANK() OVER (PARTITION BY e.departmentId ORDER BY e.salary DESC).",
            "Alternatively, join against a grouped subquery computing MAX(salary) per departmentId.",
        ],
        "sql_schema": [
            {
                "table_name": "Employee",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "name", "type": "TEXT"},
                    {"name": "salary", "type": "INTEGER"},
                    {"name": "departmentId", "type": "INTEGER"},
                ],
                "sample_rows": [
                    [1, "Joe", 70000, 1],
                    [2, "Jim", 90000, 1],
                    [3, "Henry", 80000, 2],
                    [4, "Sam", 60000, 2],
                    [5, "Max", 90000, 1],
                ],
            },
            {
                "table_name": "Department",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "name", "type": "TEXT"},
                ],
                "sample_rows": [
                    [1, "IT"],
                    [2, "Sales"],
                ],
            },
        ],
        "sql_setup": (
            "CREATE TABLE Department (id INTEGER PRIMARY KEY, name TEXT);\n"
            "CREATE TABLE Employee (id INTEGER PRIMARY KEY, name TEXT, salary INTEGER, departmentId INTEGER);\n"
            "INSERT INTO Department VALUES (1, 'IT'), (2, 'Sales');\n"
            "INSERT INTO Employee VALUES\n"
            "  (1, 'Joe', 70000, 1),\n"
            "  (2, 'Jim', 90000, 1),\n"
            "  (3, 'Henry', 80000, 2),\n"
            "  (4, 'Sam', 60000, 2),\n"
            "  (5, 'Max', 90000, 1);"
        ),
        "starter_code": {
            "sql": (
                "-- Tables: Employee(id, name, salary, departmentId), Department(id, name)\n"
                "-- Write your SQL query below\n\n"
                "SELECT\n"
                "    \n"
                "FROM Employee e;\n"
            )
        },
        "reference_solutions": {
            "sql": (
                "WITH RankedSalaries AS (\n"
                "    SELECT d.name AS Department, e.name AS Employee, e.salary AS Salary,\n"
                "           DENSE_RANK() OVER (PARTITION BY e.departmentId ORDER BY e.salary DESC) AS rnk\n"
                "    FROM Employee e JOIN Department d ON e.departmentId = d.id\n"
                ")\n"
                "SELECT Department, Employee, Salary FROM RankedSalaries WHERE rnk = 1 ORDER BY Department ASC, Employee ASC;"
            )
        },
        "sql_test_cases": [
            {
                "id": "sql-tc-1",
                "label": "Default Tables (With Tie)",
                "setup_sql": None,
                "expected_columns": ["Department", "Employee", "Salary"],
                "expected_rows": [
                    ["IT", "Jim", 90000],
                    ["IT", "Max", 90000],
                    ["Sales", "Henry", 80000],
                ],
                "order_matters": True,
                "is_sample": True,
            },
            {
                "id": "sql-tc-2",
                "label": "Single Employee Per Department",
                "setup_sql": (
                    "CREATE TABLE Department (id INTEGER PRIMARY KEY, name TEXT);\n"
                    "CREATE TABLE Employee (id INTEGER PRIMARY KEY, name TEXT, salary INTEGER, departmentId INTEGER);\n"
                    "INSERT INTO Department VALUES (1, 'Platform'), (2, 'Security');\n"
                    "INSERT INTO Employee VALUES (1, 'Aria', 130000, 1), (2, 'Devon', 125000, 2), (3, 'Kai', 110000, 1);"
                ),
                "expected_columns": ["Department", "Employee", "Salary"],
                "expected_rows": [
                    ["Platform", "Aria", 130000],
                    ["Security", "Devon", 125000],
                ],
                "order_matters": True,
                "is_sample": False,
            },
        ],
    },
    {
        "id": "category-revenue-summary",
        "title": "High-Revenue Product Categories",
        "problem_type": "sql",
        "difficulty": "medium",
        "category": "SQL & Databases",
        "time_complexity": "O(n log n)",
        "space_complexity": "O(n)",
        "supported_languages": ["sql"],
        "description": (
            "Given `orders(id, category, quantity, unit_price)`, compute the total order count (`order_count`) "
            "and total revenue (`total_revenue = SUM(quantity * unit_price)`) per `category`.\n\n"
            "Return only categories with `total_revenue >= 500`, ordered by `total_revenue` DESC, `category` ASC."
        ),
        "examples": [
            {
                "input": "orders table with Electronics, Books, Accessories rows",
                "output": "Categories where SUM(quantity * unit_price) >= 500",
                "explanation": "Group by category and filter aggregated revenue using HAVING.",
            }
        ],
        "constraints": [
            "Return exact columns: category, order_count, total_revenue",
            "Filter aggregated groups with HAVING total_revenue >= 500",
            "Order by total_revenue DESC, category ASC",
        ],
        "hints": [
            "Use GROUP BY category and HAVING SUM(quantity * unit_price) >= 500.",
        ],
        "sql_schema": [
            {
                "table_name": "orders",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "category", "type": "TEXT"},
                    {"name": "quantity", "type": "INTEGER"},
                    {"name": "unit_price", "type": "INTEGER"},
                ],
                "sample_rows": [
                    [1, "Electronics", 2, 300],
                    [2, "Books", 5, 20],
                    [3, "Electronics", 1, 250],
                    [4, "Furniture", 1, 520],
                    [5, "Books", 3, 30],
                ],
            }
        ],
        "sql_setup": (
            "CREATE TABLE orders (id INTEGER PRIMARY KEY, category TEXT, quantity INTEGER, unit_price INTEGER);\n"
            "INSERT INTO orders VALUES\n"
            "  (1, 'Electronics', 2, 300),\n"
            "  (2, 'Books', 5, 20),\n"
            "  (3, 'Electronics', 1, 250),\n"
            "  (4, 'Furniture', 1, 520),\n"
            "  (5, 'Books', 3, 30);"
        ),
        "starter_code": {
            "sql": (
                "-- Table: orders(id, category, quantity, unit_price)\n"
                "-- Write your SQL query below\n\n"
                "SELECT\n"
                "    \n"
                "FROM orders;\n"
            )
        },
        "reference_solutions": {
            "sql": (
                "SELECT category, COUNT(*) AS order_count, SUM(quantity * unit_price) AS total_revenue\n"
                "FROM orders\n"
                "GROUP BY category\n"
                "HAVING SUM(quantity * unit_price) >= 500\n"
                "ORDER BY total_revenue DESC, category ASC;"
            )
        },
        "sql_test_cases": [
            {
                "id": "sql-tc-1",
                "label": "Default Orders",
                "setup_sql": None,
                "expected_columns": ["category", "order_count", "total_revenue"],
                "expected_rows": [
                    ["Electronics", 2, 850],
                    ["Furniture", 1, 520],
                ],
                "order_matters": True,
                "is_sample": True,
            },
            {
                "id": "sql-tc-2",
                "label": "Exact Threshold Tie",
                "setup_sql": (
                    "CREATE TABLE orders (id INTEGER PRIMARY KEY, category TEXT, quantity INTEGER, unit_price INTEGER);\n"
                    "INSERT INTO orders VALUES (1, 'Audio', 2, 250), (2, 'Cables', 10, 50), (3, 'Cases', 4, 100);"
                ),
                "expected_columns": ["category", "order_count", "total_revenue"],
                "expected_rows": [
                    ["Audio", 1, 500],
                    ["Cables", 1, 500],
                ],
                "order_matters": True,
                "is_sample": False,
            },
        ],
    },

    # ------------------------------------------------------------------ HARD (Programming)
    {
        "id": "coin-change",
        "title": "Coin Change",
        "problem_type": "programming",
        "difficulty": "hard",
        "category": "Dynamic Programming",
        "time_complexity": "O(amount * n)",
        "space_complexity": "O(amount)",
        "function_name": "coinChange",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "You are given an integer array `coins` representing coins of different denominations and an integer "
            "`amount` representing a total amount of money.\n\n"
            "Return the **fewest number of coins** that you need to make up that amount. If that amount of money "
            "cannot be made up by any combination of the coins, return `-1`."
        ),
        "examples": [
            {
                "input": "coins = [1, 2, 5], amount = 11",
                "output": "3",
                "explanation": "11 = 5 + 5 + 1 uses 3 coins.",
            },
            {
                "input": "coins = [2], amount = 3",
                "output": "-1",
                "explanation": "Amount 3 cannot be formed using only 2-value coins.",
            },
        ],
        "constraints": [
            "1 <= coins.length <= 12",
            "1 <= coins[i] <= 2^31 - 1",
            "0 <= amount <= 10^4",
        ],
        "hints": [
            "Define `dp[a]` as the minimum coins needed to reach amount `a`, initialized to `amount + 1`.",
            "For each `a` from 1 to `amount`, update `dp[a] = min(dp[a], dp[a - coin] + 1)` for every `coin <= a`.",
        ],
        "default_stdin": "[1, 2, 5]\n11",
        "starter_code": {
            "python": (
                "def coinChange(coins, amount):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {number[]} coins\n"
                " * @param {number} amount\n"
                " * @return {number}\n"
                " */\n"
                "function coinChange(coins, amount) {\n"
                "  // Write your solution here\n"
                "  return -1;\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <vector>\n"
                "using namespace std;\n\n"
                "int coinChange(const vector<int>& coins, int amount) {\n"
                "    // Write your solution here\n"
                "    return -1;\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "public class Solution {\n"
                "    public static int coinChange(int[] coins, int amount) {\n"
                "        // Write your solution here\n"
                "        return -1;\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def coinChange(coins, amount):\n"
                "    dp = [amount + 1] * (amount + 1)\n"
                "    dp[0] = 0\n"
                "    for a in range(1, amount + 1):\n"
                "        for c in coins:\n"
                "            if c <= a:\n"
                "                dp[a] = min(dp[a], dp[a - c] + 1)\n"
                "    return dp[amount] if dp[amount] <= amount else -1\n"
            ),
            "javascript": (
                "function coinChange(coins, amount) {\n"
                "  const dp = new Array(amount + 1).fill(amount + 1);\n"
                "  dp[0] = 0;\n"
                "  for (let a = 1; a <= amount; a++) {\n"
                "    for (const c of coins) if (c <= a) dp[a] = Math.min(dp[a], dp[a - c] + 1);\n"
                "  }\n"
                "  return dp[amount] <= amount ? dp[amount] : -1;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Optimal Combination",
                "args": [[1, 2, 5], 11],
                "input_display": "coins = [1, 2, 5], amount = 11",
                "expected_output": 3,
                "expected_display": "3",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "Impossible Amount",
                "args": [[2], 3],
                "input_display": "coins = [2], amount = 3",
                "expected_output": -1,
                "expected_display": "-1",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Zero Amount",
                "args": [[1, 2], 0],
                "input_display": "coins = [1, 2], amount = 0",
                "expected_output": 0,
                "expected_display": "0",
                "is_sample": False,
            },
        ],
    },
    {
        "id": "trapping-rain-water",
        "title": "Trapping Rain Water",
        "problem_type": "programming",
        "difficulty": "hard",
        "category": "Stacks & Trees",
        "time_complexity": "O(n)",
        "space_complexity": "O(1)",
        "function_name": "trap",
        "supported_languages": ["python", "javascript", "cpp", "java"],
        "description": (
            "Given `n` non-negative integers representing an elevation map where the width of each bar is `1`, "
            "compute how much water it can trap after raining."
        ),
        "examples": [
            {
                "input": "height = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]",
                "output": "6",
                "explanation": "The elevation map traps 6 units of rain water.",
            },
            {
                "input": "height = [4, 2, 0, 3, 2, 5]",
                "output": "9",
                "explanation": "Water pools between the walls of heights 4 and 5.",
            },
        ],
        "constraints": [
            "1 <= height.length <= 2 * 10^4",
            "0 <= height[i] <= 10^5",
        ],
        "hints": [
            "At any index i, trapped water equals `min(max_left, max_right) - height[i]`.",
            "Use two pointers (`left`, `right`) moving inward from the lower side to achieve O(1) space.",
        ],
        "default_stdin": "[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]",
        "starter_code": {
            "python": (
                "def trap(height):\n"
                "    # Write your solution here\n"
                "    pass\n"
            ),
            "javascript": (
                "/**\n"
                " * @param {number[]} height\n"
                " * @return {number}\n"
                " */\n"
                "function trap(height) {\n"
                "  // Write your solution here\n"
                "  return 0;\n"
                "}\n"
            ),
            "cpp": (
                "#include <iostream>\n"
                "#include <vector>\n"
                "using namespace std;\n\n"
                "int trap(const vector<int>& height) {\n"
                "    // Write your solution here\n"
                "    return 0;\n"
                "}\n\n"
                "int main() {\n"
                "    return 0;\n"
                "}\n"
            ),
            "java": (
                "public class Solution {\n"
                "    public static int trap(int[] height) {\n"
                "        // Write your solution here\n"
                "        return 0;\n"
                "    }\n\n"
                "    public static void main(String[] args) {\n"
                "    }\n"
                "}\n"
            ),
        },
        "reference_solutions": {
            "python": (
                "def trap(height):\n"
                "    l, r = 0, len(height) - 1\n"
                "    left_max = right_max = water = 0\n"
                "    while l < r:\n"
                "        if height[l] < height[r]:\n"
                "            left_max = max(left_max, height[l])\n"
                "            water += left_max - height[l]\n"
                "            l += 1\n"
                "        else:\n"
                "            right_max = max(right_max, height[r])\n"
                "            water += right_max - height[r]\n"
                "            r -= 1\n"
                "    return water\n"
            ),
            "javascript": (
                "function trap(height) {\n"
                "  let l = 0, r = height.length - 1, lMax = 0, rMax = 0, water = 0;\n"
                "  while (l < r) {\n"
                "    if (height[l] < height[r]) {\n"
                "      lMax = Math.max(lMax, height[l]);\n"
                "      water += lMax - height[l++];\n"
                "    } else {\n"
                "      rMax = Math.max(rMax, height[r]);\n"
                "      water += rMax - height[r--];\n"
                "    }\n"
                "  }\n"
                "  return water;\n"
                "}\n"
            ),
        },
        "test_cases": [
            {
                "id": "tc-1",
                "label": "Standard Valley",
                "args": [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]],
                "input_display": "height = [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]",
                "expected_output": 6,
                "expected_display": "6",
                "is_sample": True,
            },
            {
                "id": "tc-2",
                "label": "Deep Basin",
                "args": [[4, 2, 0, 3, 2, 5]],
                "input_display": "height = [4, 2, 0, 3, 2, 5]",
                "expected_output": 9,
                "expected_display": "9",
                "is_sample": True,
            },
            {
                "id": "tc-3",
                "label": "Monotonic Bars",
                "args": [[1, 2, 3, 4]],
                "input_display": "height = [1, 2, 3, 4]",
                "expected_output": 0,
                "expected_display": "0",
                "is_sample": False,
            },
        ],
    },

    # ------------------------------------------------------------------ HARD (SQL)
    {
        "id": "running-revenue-total",
        "title": "Regional Running Revenue Total",
        "problem_type": "sql",
        "difficulty": "hard",
        "category": "SQL & Databases",
        "time_complexity": "O(n log n)",
        "space_complexity": "O(n)",
        "supported_languages": ["sql"],
        "description": (
            "Given a `sales` table with `(id, sale_date, region, amount)`, write an SQL query that computes "
            "the **cumulative running revenue** per `region` ordered chronologically by `sale_date` (and `id` as tie-breaker).\n\n"
            "Return columns `region`, `sale_date`, `amount`, and `running_total`, ordered by `region` ASC, `sale_date` ASC, `id` ASC."
        ),
        "examples": [
            {
                "input": "North: (2026-01-01, 100), (2026-01-02, 250); South: (2026-01-01, 300)",
                "output": "North: running_total 100 -> 350; South: running_total 300",
                "explanation": "Window function SUM(amount) OVER (PARTITION BY region ORDER BY sale_date, id) accumulates per region.",
            }
        ],
        "constraints": [
            "Return exact columns: region, sale_date, amount, running_total",
            "Partition running total independently per region",
            "Order output by region ASC, sale_date ASC, id ASC",
        ],
        "hints": [
            "Use a window frame: SUM(amount) OVER (PARTITION BY region ORDER BY sale_date, id).",
            "Do not collapse rows with GROUP BY; window functions preserve every individual row.",
        ],
        "sql_schema": [
            {
                "table_name": "sales",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "sale_date", "type": "TEXT"},
                    {"name": "region", "type": "TEXT"},
                    {"name": "amount", "type": "INTEGER"},
                ],
                "sample_rows": [
                    [1, "2026-01-01", "North", 100],
                    [2, "2026-01-01", "South", 300],
                    [3, "2026-01-02", "North", 250],
                    [4, "2026-01-03", "South", 150],
                ],
            }
        ],
        "sql_setup": (
            "CREATE TABLE sales (id INTEGER PRIMARY KEY, sale_date TEXT, region TEXT, amount INTEGER);\n"
            "INSERT INTO sales VALUES\n"
            "  (1, '2026-01-01', 'North', 100),\n"
            "  (2, '2026-01-01', 'South', 300),\n"
            "  (3, '2026-01-02', 'North', 250),\n"
            "  (4, '2026-01-03', 'South', 150);"
        ),
        "starter_code": {
            "sql": (
                "-- Table: sales(id, sale_date, region, amount)\n"
                "-- Write your SQL query below\n\n"
                "SELECT\n"
                "    \n"
                "FROM sales;\n"
            )
        },
        "reference_solutions": {
            "sql": (
                "SELECT region, sale_date, amount,\n"
                "       SUM(amount) OVER (PARTITION BY region ORDER BY sale_date ASC, id ASC) AS running_total\n"
                "FROM sales\n"
                "ORDER BY region ASC, sale_date ASC, id ASC;"
            )
        },
        "sql_test_cases": [
            {
                "id": "sql-tc-1",
                "label": "Multi-Region Cumulative Sum",
                "setup_sql": None,
                "expected_columns": ["region", "sale_date", "amount", "running_total"],
                "expected_rows": [
                    ["North", "2026-01-01", 100, 100],
                    ["North", "2026-01-02", 250, 350],
                    ["South", "2026-01-01", 300, 300],
                    ["South", "2026-01-03", 150, 450],
                ],
                "order_matters": True,
                "is_sample": True,
            },
            {
                "id": "sql-tc-2",
                "label": "Same-Day Tie Breaker",
                "setup_sql": (
                    "CREATE TABLE sales (id INTEGER PRIMARY KEY, sale_date TEXT, region TEXT, amount INTEGER);\n"
                    "INSERT INTO sales VALUES (1, '2026-02-01', 'East', 40), (2, '2026-02-01', 'East', 60);"
                ),
                "expected_columns": ["region", "sale_date", "amount", "running_total"],
                "expected_rows": [
                    ["East", "2026-02-01", 40, 40],
                    ["East", "2026-02-01", 60, 100],
                ],
                "order_matters": True,
                "is_sample": False,
            },
        ],
    },
    {
        "id": "top-two-products-per-category",
        "title": "Top 2 Products Per Category",
        "problem_type": "sql",
        "difficulty": "hard",
        "category": "Window Functions",
        "time_complexity": "O(n log n)",
        "space_complexity": "O(n)",
        "supported_languages": ["sql"],
        "description": (
            "Given `products(id, name, category, revenue)`, write an SQL query to return the **top 2 products** "
            "by `revenue` within each `category` (using `DENSE_RANK()` so ties within top 2 ranks are preserved).\n\n"
            "Return columns `category`, `name`, `revenue`, ordered by `category` ASC, `revenue` DESC, `name` ASC."
        ),
        "examples": [
            {
                "input": "products with Cloud and AI categories",
                "output": "Up to top 2 distinct revenue ranks per category",
                "explanation": "Rank products per category via DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC) and filter rank <= 2.",
            }
        ],
        "constraints": [
            "Return exact columns: category, name, revenue",
            "Use DENSE_RANK() semantics for ties",
            "Order by category ASC, revenue DESC, name ASC",
        ],
        "hints": [
            "Compute `DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC)` inside a CTE.",
            "Filter `WHERE rnk <= 2` in the outer SELECT.",
        ],
        "sql_schema": [
            {
                "table_name": "products",
                "columns": [
                    {"name": "id", "type": "INTEGER"},
                    {"name": "name", "type": "TEXT"},
                    {"name": "category", "type": "TEXT"},
                    {"name": "revenue", "type": "INTEGER"},
                ],
                "sample_rows": [
                    [1, "Atlas DB", "Cloud", 950],
                    [2, "Edge CDN", "Cloud", 720],
                    [3, "Object Store", "Cloud", 500],
                    [4, "Vision API", "AI", 880],
                    [5, "Speech SDK", "AI", 640],
                    [6, "Text Embed", "AI", 410],
                ],
            }
        ],
        "sql_setup": (
            "CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, revenue INTEGER);\n"
            "INSERT INTO products VALUES\n"
            "  (1, 'Atlas DB', 'Cloud', 950),\n"
            "  (2, 'Edge CDN', 'Cloud', 720),\n"
            "  (3, 'Object Store', 'Cloud', 500),\n"
            "  (4, 'Vision API', 'AI', 880),\n"
            "  (5, 'Speech SDK', 'AI', 640),\n"
            "  (6, 'Text Embed', 'AI', 410);"
        ),
        "starter_code": {
            "sql": (
                "-- Table: products(id, name, category, revenue)\n"
                "-- Write your SQL query below\n\n"
                "SELECT\n"
                "    \n"
                "FROM products;\n"
            )
        },
        "reference_solutions": {
            "sql": (
                "WITH Ranked AS (\n"
                "    SELECT category, name, revenue,\n"
                "           DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS rnk\n"
                "    FROM products\n"
                ")\n"
                "SELECT category, name, revenue\n"
                "FROM Ranked\n"
                "WHERE rnk <= 2\n"
                "ORDER BY category ASC, revenue DESC, name ASC;"
            )
        },
        "sql_test_cases": [
            {
                "id": "sql-tc-1",
                "label": "Default Catalog",
                "setup_sql": None,
                "expected_columns": ["category", "name", "revenue"],
                "expected_rows": [
                    ["AI", "Vision API", 880],
                    ["AI", "Speech SDK", 640],
                    ["Cloud", "Atlas DB", 950],
                    ["Cloud", "Edge CDN", 720],
                ],
                "order_matters": True,
                "is_sample": True,
            },
            {
                "id": "sql-tc-2",
                "label": "Revenue Tie at Rank 2",
                "setup_sql": (
                    "CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, revenue INTEGER);\n"
                    "INSERT INTO products VALUES\n"
                    "  (1, 'Alpha', 'Core', 500),\n"
                    "  (2, 'Beta', 'Core', 300),\n"
                    "  (3, 'Gamma', 'Core', 300),\n"
                    "  (4, 'Delta', 'Core', 100);"
                ),
                "expected_columns": ["category", "name", "revenue"],
                "expected_rows": [
                    ["Core", "Alpha", 500],
                    ["Core", "Beta", 300],
                    ["Core", "Gamma", 300],
                ],
                "order_matters": True,
                "is_sample": False,
            },
        ],
    },
]

_CHALLENGES_BY_ID: Dict[str, Dict[str, Any]] = {c["id"]: c for c in CODING_CHALLENGES}


def get_challenge_by_id(challenge_id: str) -> Optional[Dict[str, Any]]:
    return _CHALLENGES_BY_ID.get(challenge_id)


def serialize_challenge_for_client(challenge: Dict[str, Any]) -> Dict[str, Any]:
    """
    Returns a sanitized challenge payload safe to send to the candidate's browser.
    Strips `reference_solutions` and all hidden test cases (`is_sample == False`),
    exposing only sample test cases and `hidden_test_count`.
    """
    is_sql = challenge.get("problem_type") == "sql"
    raw_cases = challenge.get("sql_test_cases" if is_sql else "test_cases") or []
    sample_cases = [copy.deepcopy(tc) for tc in raw_cases if tc.get("is_sample")]
    hidden_count = sum(1 for tc in raw_cases if not tc.get("is_sample"))

    payload: Dict[str, Any] = {
        "id": challenge["id"],
        "title": challenge["title"],
        "problem_type": challenge["problem_type"],
        "difficulty": challenge["difficulty"],
        "category": challenge["category"],
        "time_complexity": challenge.get("time_complexity"),
        "space_complexity": challenge.get("space_complexity"),
        "supported_languages": list(challenge.get("supported_languages") or []),
        "description": challenge["description"],
        "examples": copy.deepcopy(challenge.get("examples") or []),
        "constraints": copy.deepcopy(challenge.get("constraints") or []),
        "hints": copy.deepcopy(challenge.get("hints") or []),
        "starter_code": copy.deepcopy(challenge.get("starter_code") or {}),
        "hidden_test_count": hidden_count,
    }
    if is_sql:
        payload["sql_schema"] = copy.deepcopy(challenge.get("sql_schema") or [])
        payload["sql_setup"] = challenge.get("sql_setup") or ""
        payload["sql_test_cases"] = sample_cases
    else:
        payload["function_name"] = challenge.get("function_name")
        payload["default_stdin"] = challenge.get("default_stdin") or ""
        payload["test_cases"] = sample_cases
    return payload


def select_coding_challenges(
    difficulty: str = "medium",
    question_count: int = 3,
    focus_areas: Optional[List[str]] = None,
    exclude_ids: Optional[Sequence[str]] = None,
    seed: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """
    Selects coding & SQL challenges matching difficulty and focus areas while
    randomizing selection and prioritizing challenges not recently attempted.
    """
    target_count = max(1, min(int(question_count or 3), len(CODING_CHALLENGES)))
    diff_norm = (difficulty or "medium").strip().lower()
    focus_lower = {f.strip().lower() for f in (focus_areas or []) if f}
    excluded = set(exclude_ids or [])

    wants_sql = any(k in item for item in focus_lower for k in ("sql", "database", "postgres", "query", "window"))
    wants_algo = any(
        k in item
        for item in focus_lower
        for k in ("algorithm", "data structure", "array", "string", "dynamic", "stack", "tree", "hash")
    )

    rng = random.Random(seed) if seed is not None else random

    def _matches_type(ch: Dict[str, Any]) -> bool:
        if wants_sql and not wants_algo:
            return ch["problem_type"] == "sql"
        if wants_algo and not wants_sql:
            return ch["problem_type"] == "programming"
        return True

    def _matches_focus(ch: Dict[str, Any]) -> bool:
        if not focus_lower:
            return True
        cat = ch.get("category", "").lower()
        return any(f in cat or cat in f for f in focus_lower)

    # Tier candidates: unseen + exact difficulty + focus first, recycling excluded only if needed
    buckets: List[List[Dict[str, Any]]] = [[] for _ in range(8)]
    for ch in CODING_CHALLENGES:
        seen_penalty = 4 if ch["id"] in excluded else 0
        type_penalty = 0 if _matches_type(ch) else 2
        diff_penalty = 0 if ch["difficulty"] == diff_norm else 1
        idx = seen_penalty + type_penalty + diff_penalty
        buckets[idx].append(ch)

    ordered: List[Dict[str, Any]] = []
    for bucket in buckets:
        if not bucket:
            continue
        # Within a bucket, keep focus-area matches ahead while randomizing inside each sub-group
        focused = [c for c in bucket if _matches_focus(c)]
        unfocused = [c for c in bucket if not _matches_focus(c)]
        rng.shuffle(focused)
        rng.shuffle(unfocused)
        ordered.extend(focused)
        ordered.extend(unfocused)

    selected = ordered[:target_count]

    # When both types are allowed and >= 2 challenges requested, ensure SQL + Programming variety
    if not (wants_algo and not wants_sql) and not (wants_sql and not wants_algo) and target_count >= 2:
        has_sql = any(c["problem_type"] == "sql" for c in selected)
        has_prog = any(c["problem_type"] == "programming" for c in selected)
        if not has_sql:
            replacement = next((c for c in ordered[target_count:] if c["problem_type"] == "sql"), None)
            if replacement:
                selected[-1] = replacement
        elif not has_prog:
            replacement = next((c for c in ordered[target_count:] if c["problem_type"] == "programming"), None)
            if replacement:
                selected[-1] = replacement

    return selected
