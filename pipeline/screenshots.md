# Screenshots for frontend work

Frontend work shows its result as images in the pull request's Evidence section and in the ticket's report. Other work keeps test output as its evidence.

1. Create the folder `$(git rev-parse --path-format=absolute --git-common-dir)/factory/<branch>`. Git never tracks it, and the sandbox allows writing there.
2. Run the app with test data only, and capture each changed view with the `screenshot` tool into `<folder>/<view>/after`. It saves `desktop.png` (1440x900) and `mobile.png` (390x844), so give each view, and its before and after, a folder of its own. Use its `steps` for a view that needs a click or typing first. It needs no approval.
   - **Desktop only:** when `PRODUCT.md` or `DESIGN.md` sets a minimum width above 390px, pass `sizes: ["desktop"]`, leave the mobile rows out, and write "Desktop only: minimum width <n>px" above the table. A mobile shot would show only the left edge of the page.
3. Capture "before" into `<folder>/<view>/before`, from the commit the branch started at. Do it before you change the view. For a view that did not exist, write "New" instead.
4. Open each image and confirm that it shows the change, not an error page or a loading state.
5. Write the body to a file in the same folder, with the images referenced by their path from that file in this table:

```markdown
| View | Before | After |
|---|---|---|
| Login, desktop | ![Login before, desktop](./login/before/desktop.png) | ![Login after, desktop](./login/after/desktop.png) |
| Login, mobile | ![Login before, mobile](./login/before/mobile.png) | ![Login after, mobile](./login/after/mobile.png) |
```

6. Post it with one `--attach` for each image: `gh pr create --body-file <file> --attach <image> --attach <image>`. `gh issue comment`, `gh pr comment` and `gh pr edit` take the same flags. `gh` uploads the images and replaces the paths with their addresses. For a ticket's report, `ticket-comments.md` has a script that does this step and the next.
7. Read the published body back. Done when every image is a `https://github.com/user-attachments/` address inside the table.

## Interfaces that are not web pages

The `screenshot` tool opens web pages only. For a mobile, desktop or terminal interface, skip it and use what the platform offers, such as `adb exec-out screencap -p`, `xcrun simctl io booted screenshot` or the UI test framework's own screenshots, at the sizes that matter there. Store and post them in the same way. If nothing can capture it here, for example because there is no emulator, say so in the Evidence section, attach the test output, and continue.

## When something is missing

If `gh` has no `--attach` flag, ask the user to update it. If the tool cannot start the browser, say so in the Evidence section and continue without images.
