# Screenshots for frontend work

Frontend work shows its result as images in the pull request's Evidence section and in the ticket's report. Other work keeps test output as its evidence.

1. Create the folder `$(git rev-parse --path-format=absolute --git-common-dir)/factory/<branch>`. Git never tracks it, and the sandbox allows writing there.
2. Run the app with test data only, and capture each changed view at desktop (1440x900) and mobile (390x844) size: `impeccable shot <url> --viewport 1440x900,390x844 --out <folder>/<view>/after`. It names the files by size, so give each view, and its before and after, a folder of its own. The program is `../skills/impeccable/scripts/impeccable`, seen from the folder of this file. The browser needs the user's approval to start.
3. Capture "before" into `<folder>/<view>/before`, from the commit the branch started at. Do it before you change the view. For a view that did not exist, write "New" instead.
4. Open each image and confirm that it shows the change, not an error page or a loading state.
5. Write the body to a file in the same folder, with the images referenced by their path from that file in this table:

```markdown
| View | Before | After |
|---|---|---|
| Login, desktop | ![Login before, desktop](./login/before/1440x900.png) | ![Login after, desktop](./login/after/1440x900.png) |
| Login, mobile | ![Login before, mobile](./login/before/390x844.png) | ![Login after, mobile](./login/after/390x844.png) |
```

6. Post it with one `--attach` for each image: `gh pr create --body-file <file> --attach <image> --attach <image>`. `gh issue comment`, `gh pr comment` and `gh pr edit` take the same flags. `gh` uploads the images and replaces the paths with their addresses.
7. Read the published body back. Done when every image is a `https://github.com/user-attachments/` address inside the table.

If `gh` has no `--attach` flag, ask the user to update it. If the browser is refused or unavailable, say so in the Evidence section and continue without images.
