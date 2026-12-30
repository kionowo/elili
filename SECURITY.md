# Security policy

Please report a vulnerability privately to **security@kionowo.com**, not in a
public issue. Include the version, what you observed and, if you can, a way to
reproduce it. You will get an answer within five working days.

Supported: the latest released version.

## What the viewer does with your data

- Labels, attributes and evidence are written as text, never as markup, and
  nothing in them is run.
- Links in evidence open only for `http`, `https`, `file` and `vscode://file/`.
- It makes no network request of its own. What your provider requests is yours.
- It does not check that the data is true, intact or from whom it says.
