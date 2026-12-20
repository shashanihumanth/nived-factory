# Ticket comments

Comments appear under the user's account, so each one starts with the line `> *Written by an AI agent.*`

**Acknowledgment**, before any other work on the ticket: assign it with `gh issue edit <n> --add-assignee @me`, then comment:

```markdown
> *Written by an AI agent.*

**Starting work** on branch `<branch>`.

<One or two sentences: what you understand the ticket to ask for, and how you will approach it.>
```

**Report**, when the ticket is built and its checks pass:

```markdown
> *Written by an AI agent.*

## What changed
<The behaviour that now works, then the main parts of the code that changed.>

## Decisions
<Choices the ticket left open, and anything that differs from it, with the reason. "None" if there were none.>

## Acceptance criteria
- [x] <criterion>: <how it was verified>

## Tests
<The commands you ran and their results, and the tests you added.>

## Commits
- <hash> <subject>

## Screenshots
<Only for frontend tickets: the table from screenshots.md.>
```

Leave a criterion unticked when it was not verified, and say why.
