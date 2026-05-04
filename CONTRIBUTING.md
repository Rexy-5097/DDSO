# Contributing to DDSO

Thank you for your interest in contributing to the Dynamic Disk Scheduling Optimizer project.

---

## Ownership Boundaries

This project has clearly defined ownership areas to prevent conflicts and ensure accountability.

### Rexy-5097 (Primary Owner)
- `kernel/` — All kernel module code, decision engine logic, tracepoint definitions
- `docs/` — Architecture documentation, decision engine rationale
- `artifacts/` — Validation evidence and trace outputs
- Root files: `README.md`, `CONTRIBUTING.md`, `LICENSE`, `.gitignore`

### AkankshuGuleria (Collaborator)
- `frontend/` — Next.js dashboard, React components, styling
- `backend/` — WebSocket bridge server (`server.mjs`)
- `scripts/` — Workload configs, startup scripts, device setup utilities

---

## Development Workflow

1. **Create a feature branch** from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```

2. **Make changes** within your ownership area only.

3. **Test locally** before pushing:
   - Kernel changes: rebuild module, run `fio` workload, verify via `trace-cmd`
   - Frontend changes: `npm run dev`, verify dashboard renders correctly
   - Backend changes: start server, verify WebSocket stream

4. **Commit with conventional commits**:
   ```
   feat(kernel): add new scheduling heuristic
   fix(frontend): correct graph rendering for batch mode
   docs: update architecture diagram
   ```

5. **Push and open a Pull Request** targeting `main`.

---

## Commit Message Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

| Prefix       | Usage                                |
|-------------|--------------------------------------|
| `feat`      | New feature or capability            |
| `fix`       | Bug fix                              |
| `docs`      | Documentation changes                |
| `chore`     | Build, config, or tooling changes    |
| `refactor`  | Code restructuring (no behavior change) |
| `test`      | Adding or updating tests             |

Scopes: `kernel`, `frontend`, `backend`, `scripts`, `docs`

---

## Code Standards

- **Kernel code:** Follow Linux kernel coding style (`scripts/checkpatch.pl`)
- **JavaScript/TypeScript:** ESLint with project config
- **Python:** PEP 8, type hints required
- **All files:** UTF-8 encoding, LF line endings

---

## Questions?

Open an issue on GitHub or reach out to the maintainers directly.
