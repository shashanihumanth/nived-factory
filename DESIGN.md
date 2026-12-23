# Design

How Nived Factory looks inside dsh. This covers the plugin's own look only. Apps that Factory builds get the look their user chooses.

## Principles

- **Quiet grays, one accent.** Surfaces and text are neutral gray. Coral marks what is active or ready to send, and nothing else.
- **Main buttons are neutral.** Near-black in light mode, near-white in dark mode. Among buttons, only send is filled with coral.
- **Readable first.** Text has a contrast of at least 4.5:1 on the surfaces it sits on. Coral is too light for small text, so links and badges use `accent-text`. This includes captions, hints, and text on a tint of its own color or on a hovered row. Only disabled text may be fainter.
- **Depth by shade.** In dark mode, the closer a surface is to the user, the lighter it is.

## Colors

| Name | Light | Dark | Used for |
|---|---|---|---|
| `background` | `#ffffff` | `#1f1f1f` | Page and conversation |
| `sidebar` | `#fafafa` | `#242424` | Sidebar |
| `panel` | `#f3f3f3` | `#2a2a2a` | Code blocks, cards, tool output |
| `dialog` | `#ffffff` | `#2a2a2a` | Settings and other dialogs |
| `raised` | `#ffffff` | `#333333` | Message box, menus, floating buttons |
| `bubble` | `#f3f3f3` | `#333333` | Your messages |
| `inline-code` | `#f2f2f2` | `#303030` | Code inside a sentence, tags, citations |
| `hover` | `#ededed` | `#434343` | Solid hover fill |
| `hover-tint` | `rgb(0 0 0 / 5%)` | `rgb(255 255 255 / 8%)` | Hover over any surface, and the open session in the sidebar |
| `selected` | `#d6d6d6` | `#454545` | Solid selected fill |
| `selected-tint` | `rgb(0 0 0 / 14%)` | `rgb(255 255 255 / 15%)` | Selected or pressed row on any surface |
| `tooltip` | `#1f1f1f` | `#454545` | Tooltips, toasts |
| `hover-card` | `#1f1f1f` | `#2a2a2a` | Hover cards |
| `border` | `#e5e5e5` | `#363636` | Dividers and outlines |
| `border-strong` | `#dbdbdb` | `#434343` | Outlines that must stand out |
| `border-menu` | `#e5e5e5` | `#5c5c5c` | Edge of menus, which open over surfaces of the same color |
| `text` | `#191919` | `#efefef` | Headings and body text |
| `text-secondary` | `#3d3d3d` | `#c8c8c8` | Supporting text |
| `muted` | `#666666` | `#b0b0b0` | Labels and metadata |
| `caption` | `#6f6f6f` | `#9b9b9b` | Placeholders and fine print |
| `disabled` | `#c4c4c4` | `#5c5c5c` | Disabled text |
| `button` | `#1f1f1f` | `#eeeeee` | Main buttons |
| `button-hover` | `#3d3d3d` | `#d6d6d6` | Main buttons, hovered |
| `on-button` | `#ffffff` | `#1f1f1f` | Text on main buttons |
| `accent` | `#c56141` | `#c56141` | Send button, switches, progress |
| `accent-hover` | `#b05336` | `#b05336` | Send button, hovered |
| `accent-soft` | `#f8e9e4` | `#48302a` | Tinted badges and highlights |
| `accent-text` | `#9c4f36` | `#e09b83` | Links, active tabs, focus rings |
| `accent-on-dark` | `#e5a48d` | `#e5a48d` | Links in toasts, which are dark in both modes |
| `success` | `#2b7230` | `#66bf7b` | Success |
| `warning` | `#885909` | `#e39b11` | Warnings |
| `error` | `#a32a2c` | `#ed9595` | Errors |
| `assistant` | `#73569c` | `#b095da` | The assistant's steps in Trajectory |

`src/theme.ts` gives each color to the dsh tokens that need it, and lists the few places where a token needs another color. A test fails if this table and that file differ.

## Brand

- **Logo:** `brand/logo.svg`, in `accent` with moving eyes. They stay still for people who ask their system for less motion. The browser tab shows a still version. The eyes move in about five small steps a second, which looks smooth at this size and costs little; a larger logo needs more steps.
- **Name:** `brand/name.svg`, already turned into shapes, so no font is needed. "Nived" is Nunito 800 at 20px in `text`; "factory" is JetBrains Mono 400 at 15px in `muted`, set slightly tighter, because it is the quieter word.
- **Size:** the logo is 24px, the name 115 by 24px, and dsh's 5px gap stays between them. The letters stand 14px high, and "Nived" is centered on the logo.
- **Where:** the open and collapsed sidebar, the browser tab icon and its title. The new session page has no logo: the greeting stands there alone.

## Greeting

- **Words:** "What's up next, Ada?" on the new session page, in place of dsh's logo, headline and preview badge. It uses the first word of the DeepSeek account's name, or else of the user's full name on the computer, or else the login name with a capital letter.
- **Type:** Newsreader 400 at 42px with 50px lines, slightly tight, in `text`. It is the only serif in dsh, so it needs no color or size tricks to lead the page. Use it for nothing else.
- **Space:** 32px down to the workspace row. A narrow page breaks the line before the name.
- **Entrance:** it fades in and rises 8px once, in 0.6 seconds. It is simply there for people who ask their system for less motion.
- Side chats keep dsh's headline.

`src/greeting.ts` holds it. The font is `brand/newsreader.woff2`, cut down to one weight and Latin letters; names in other scripts use the browser's serif.

## Controls

- **New Session** in the open sidebar looks like the rows below it: 32px high, a 16px icon, no border or fill, and `hover-tint` when hovered.
- **Buttons under a message** are 24px wide with a 15px icon and no gap between them, in `caption`. They grow with the text size in Settings.

`src/controls.ts` holds both.

## Motion

- **Character ripple:** a click on a blank part of the new session page sends out a ring of the symbols `.:-+*#`, like a drop falling in water. The leading ring is `accent`; three fainter rings in `caption` follow it. It fades with distance and is gone after about two seconds.
- The symbols stay on a fixed grid, behind the page's content, and are faint so that text over them stays readable. Waves that cross add up.
- It replaces dsh's whale animation. Nothing moves until a click, and nothing appears for people who ask their system for less motion or high contrast. A click that closes a menu starts no wave.

`src/ripple.ts` holds it.

## While an agent works

- **Character:** the logo's body, acting out the line beside it: it hammers a semicolon, welds brackets or feeds a hamster. It takes the place of dsh's whale tail at the end of a chat, at 30 by 20px, and grows with the text size in Settings. The row keeps its height, but on a narrow page a long line takes a second row.
- **Scenes:** the character stands on the left, with one prop on the right and room for nothing else. Its eyes show the mood: open, squinting, happy, sleepy, stern, or behind a welding mask. A prop must be clear at real size, in light and dark.
- **Color:** the body is `accent`. Props use only the gray `#8a8a8a`, the blue `#4f83cc` and the amber `#d19a2a`, which show on both backgrounds, with white and `#3d3d3d` for details on top of them.
- **Words:** a short, funny line about factory work or code, then the running time: "Sweating binaries for 3s ···". Each reply starts with a random line and changes it, with its scene, about every 20 seconds. A line is two to four words, starts with an "-ing" verb, and never sounds like an error or a real status.
- **Motion:** ten small steps a second, never smooth, because a scene can run for hours. For people who ask their system for less motion or high contrast, each line has a still picture of its scene instead.
- Screen readers hear "Working" once, and find "Working for 3s" in place of the line. Languages other than English keep dsh's text beside the sweating character.

`src/running.ts` holds it, and `src/running-scenes.ts` the lines and their scenes. To add a line, add its scene there.

## Dashboard

- **Order:** what the run is and how far it got, then what needs the user, then the board at full width, then Agents, GitHub and Comments side by side, then Activity. A narrow page stacks the three parts, and the board scrolls sideways.
- **Surfaces:** columns are `panel` without a border. Cards are a layer above them with a thin border, all of the same height. A column shows five cards and scrolls after that. Titles are 13px, and nothing is smaller than 11px. All of it grows with the text size in Settings.
- **Color:** `accent` marks what is being worked on, `success` what is merged, `warning` what needs the user or went wrong. Every state also has words. With the theme off, light mode darkens dsh's own text colors until they reach 4.5:1.
- **Characters:** one for each agent: a round body with two eyes, 44px in the Agents list and smaller on cards and in the history. The lead is always `accent`. The others take the next free of 12 colors, so no two active agents share one. Four movements (hop, sway, nod, lean), three ways of looking around and different speeds keep a group from moving in step. Waiting narrows the eyes, finished closes them, and stopped tilts and fades the body.
- **Links:** dotted lines join a ticket to the ones it waits for and the ones that wait for it, on hover or keyboard focus. The rest of the board fades. A focused card keeps the focus when it moves. If a linked card is scrolled away, its line ends at the column's edge with the ticket's number.
- **Motion:** a card flies to its new column. When the run finishes, its characters appear once in a row and bow, and one line sums up the run. Nothing moves for people who ask their system for less motion.
- **Cost:** animate `transform`, `scale` and `opacity` only, and as few elements as possible: at most two for each character. With 8 agents at work, 16 characters use about 20% of one processor core. With the tab closed they use nothing.

`src/dashboard/client/` holds it.

## Memory tab

- **Order:** the project and its number of memories with a search, a warning when memory is nearly full, then the list beside the open memory, and at the end what memory did in this chat, closed at first. The list and the open memory scroll on their own above the message box. On a page under 700px the open memory takes the place of the list, with a way back.
- **List:** grouped as "How to work", "Project", "People" and "References", newest change first. A row is the memory's description, at most two lines, and its age. The memory's name shows only in the open memory.
- **Surfaces:** the open memory is on `panel` without a border, and its row has the `hover` fill. Its text is dsh's own Markdown at 14px, at most 68 characters wide. Its code blocks take `background`, because their usual color is `panel` too. Pictures show as links, so that opening a memory asks no website for anything.
- **Color:** `warning` marks a nearly full memory and a deleted one, always with words. `accent-text` is for links and focus only.
- **Changes:** an open memory changes in place. If it is deleted, its text stays, marked "Deleted", until another one is opened.

`src/memory/client/` holds it, and `src/client/view.css` what it shares with the dashboard.

## Prompt suggestion

- **Text:** the color and size of dsh's own hint, on one line that ends in "…" when it is too long.
- **Key:** a small outlined `Tab` after the text sets it apart from dsh's hint. It stays visible when the text is cut.
- Screen readers hear "Suggestion: …, press Tab to use" as the name of the box. Nothing moves.

`src/client/suggestion.tsx` holds it.

## What stays as dsh has it

- Fonts, text sizes, spacing, corners, shadows and icons, except in the greeting, the controls and the sign of a running agent above.
- Colors that carry their own meaning: diff backgrounds, syntax highlighting, charts and file icons. Diff text in a chat uses `success` and `error`.

## Rules for new interface work

- Use dsh's `--dsw-alias-*` tokens in components, never a color value. The theme then applies by itself. The characters are the exception: their colors tell agents apart, in both modes.
- To change a color, change it here and in `src/theme.ts`. Check light and dark mode.
- Add a color only when none of these fits.
