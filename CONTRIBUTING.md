# 🤝 Contributing to KundliVed

Thank you for helping improve KundliVed. Contributions should make the project more accurate, accessible, understandable, secure or maintainable.

## Before you start

- Search existing issues and pull requests.
- For a large change, open an issue first to agree on scope.
- Keep pull requests focused; explain the user problem and the smallest safe solution.
- Do not include real people's birth details in issues, screenshots, logs or test fixtures without explicit permission.

## Development setup

```bash
git clone https://github.com/SUFISIR/kundlived.git
cd kundlived
python3 -m http.server 8931 --directory site
```

Open http://127.0.0.1:8931.

The optional API has its own dependencies and setup. See [DEPLOY.md](DEPLOY.md) and the `api/` directory.

## Pull request checklist

- [ ] The change has a clear purpose and does not add unrelated scope.
- [ ] Existing chart calculations, conventions and privacy behaviour are preserved unless the change explicitly targets them.
- [ ] Tests are added or updated where appropriate.
- [ ] Keyboard access, readable contrast and mobile layouts are considered.
- [ ] Documentation is updated when behaviour, setup or architecture changes.
- [ ] No secrets, private workspace paths, personal birth data or generated build debris are included.
- [ ] Licensing and attribution for new assets or dependencies are clear.

## Important project boundaries

- Do not silently change the astronomy engine, ayanamsa defaults, node convention or chart conventions.
- Do not add death or longevity predictions.
- The main chart calculation is local-first. Any new network transfer of birth information must be clearly disclosed, optional where appropriate, and reviewed before implementation.
- Do not weaken CI checks to make a change pass.

## Commit and review

Use concise commit messages that describe the change. Explain what changed, why it changed, how it was tested and any known limitations in the pull request description.

All contributions are subject to the repository's [AGPL-3.0 licence](LICENSE).
