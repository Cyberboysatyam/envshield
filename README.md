# EnvShield

A dependency-free, local-first dotenv linter. Paste a configuration and optionally its template to catch mistakes before a commit or deployment.

## Try it

Open `index.html` in a modern browser. Click **Load fake example** to see a duplicate key, a placeholder, a public-prefix warning, and template drift. Click **Clear** to wipe the fields and findings. Do not use live production credentials in any web tool; use redacted or development data.

If your browser restricts local files, run `python -m http.server 8000 --bind 127.0.0.1` in this folder and open `http://localhost:8000`.

## Checks

- Duplicate, invalid, empty, and unclosed assignments, plus unexpected text after quoted values.
- Secret-like variable names combined with common frontend prefixes such as `VITE_` or `NEXT_PUBLIC_`.
- Placeholder values in secret-like settings.
- Missing and extra keys compared with a template. Template findings are labeled separately.

The app does not expand variables, execute shell commands, call APIs, add telemetry, store data, or include values in findings. The original pasted text is visible in the input until cleared. The scanner is heuristic and is not a compatibility test for a particular dotenv loader. Public-prefix warnings indicate a possible exposure, not proof of a leak.

## Test

Run `node --test checker.test.js` (Node.js 18+).

| File | Purpose |
| --- | --- |
| `index.html` | Accessible static browser UI, with a restrictive Content Security Policy |
| `checker.js` | Dotenv parser, checking rules, and rendering |
| `checker.test.js` | Regression tests for parser behavior and value redaction |
