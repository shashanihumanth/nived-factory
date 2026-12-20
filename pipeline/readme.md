# README and About

The README is the first thing a visitor reads, and the GitHub About section is what they see in search results. Both describe what is on the default branch now.

## When

- **README:** update it in the same pull request whenever a change alters what the project does, or how to install, configure, run or use it. Create it when the repository has none.
- **About:** set it when the README is created, and after the merge whenever the README's opening sentence, the website or the main technology changed.

## README

Write for someone who has never seen the project, in short, plain sentences. Use these sections in this order, and leave out those with nothing to say:

1. Name, then one sentence: what it is and who it is for.
2. A screenshot or a short example of it working. Commit the image under `docs/`.
3. What it does, as a short list.
4. Requirements, with versions.
5. Install, then usage with the smallest example that works.
6. Configuration: each option, its default and its effect.
7. Development: how to run, test and build it.
8. Contributing, and Security with a link to `SECURITY.md`, when those files exist.
9. License.

- Run every command you write down, in a clean checkout where possible, and correct the README until they work.
- State only what is true today. Plans belong in issues, and badges only where they show a live status.
- Improve an existing README in its own structure and voice. Remove what is no longer true.
- Keep secrets, personal data and paths from this machine out of the examples.

## About

`gh repo edit --description "<sentence>" --homepage "<url>" --add-topic <topic>`

- **Description:** the README's opening sentence, without the project's name, in at most 120 characters.
- **Website:** the live site or the documentation. Leave it empty when there is none.
- **Topics:** 4 to 8 that people search for: the language, the framework, the purpose. Lower case with hyphens. Remove wrong ones with `--remove-topic`.

Read it back with `gh repo view --json description,homepageUrl,repositoryTopics`.

## Files for a public repository

Offer these during setup, or add them when the user asks. A pull request for something else leaves them out.

- `LICENSE`: without one, nobody may legally use the code. The user chooses it; suggest MIT for general use, or Apache-2.0 when patents matter.
- `SECURITY.md`: how to report a vulnerability privately, with a link to the repository's `security/advisories/new` page, and which versions get fixes.
