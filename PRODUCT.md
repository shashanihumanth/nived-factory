# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Solo developers who already run DeepSeek Harness (dsh) on their own computer, and want its agents to take an idea to merged code. They work in dsh's web interface.

## Product Purpose

Nived Factory is a plugin that turns dsh into a software factory. Success means that a change goes from idea to merged pull request, with green CI and a review, without the user managing each step.

## Positioning

One plugin covers the whole path: planning, building, review and a merged pull request, for any language or platform.

## Operating Context

- Runs inside `dsh web`. The user chooses the Factory preset for a session and starts skills by typing `/` and their name.
- Works on Git repositories. Labels, ticket comments and screenshots need GitHub and `gh`.
- Users switch components on or off in dsh's **Plugins** page.

## Capabilities and Constraints

- Seven components: the Factory preset (Veda's name and voice, 28 skills, delivery rules, screenshots, build tools and design checks), Web search through the user's own SearXNG, Web fetch, the Factory theme, the Dashboard, a live view of an `/implement-spec` run, Prompt suggestions, the user's likely next message in the empty chat box, and Memory, which lasts between Factory chats.
- The interface work so far is the theme's colors, the logo and name in the sidebar and browser tab, two restyled controls (New Session and the buttons under a message), the greeting and the character ripple on the new session page, the character that acts out a funny line while an agent works, and the texts, icons and preview image in **Plugins**. The Dashboard and Memory tabs are the plugin's only screens of its own.
- The dashboard only shows a run. It observes agents, git and GitHub; agents never report to it, and it gives no time estimates.
- Never edit dsh's own files. Change it only through what plugins may do.
- dsh's own presets stay unchanged. Skills appear only in Factory sessions.
- Every component must keep working when the others are switched off.
- The theme changes colors, brand, those two controls, the headline and click animation of the new session page, and the sign of a running agent only. Other fonts, other layout, syntax highlighting, charts and file icons stay as dsh has them.
- Veda's voice appears only in chat messages to the user, never in the work, and subagents do not have it. It says nothing about how work is done: that belongs to the delivery rules.
- Delivery rules are instructions that agents follow, not locks. Only GitHub's own protection is a lock.
- A suggestion is only text in the chat box: the user sends it. It never suggests deleting data, spending money or publishing, as far as the model follows that instruction.
- Memory is private: it lives in dsh's data folder, never in the user's repository, and never stores secrets. Only the main agent deletes memories; the background reviewer only saves and updates, and subagents only read. The Memory tab only shows the project's memories and what memory did in the chat.
- Texts are in English only. Suggestions follow the user's language.

Undecided: enhancements to the theme. Add them here when they are planned.

## Brand Commitments

- Name: Nived Factory.
- The logo with moving eyes and the name drawing, described in `DESIGN.md`.
- The hand-drawn "Software Factory" picture on the plugin page.
- Plain, concise English. Titles in sentence case; descriptions end with a full stop.
- The plugin's pages in **Plugins** look like dsh's own.

## Evidence on Hand

- Logo and name: `brand/logo.svg`, `brand/name.svg`, `docs/logo.svg`.
- Plugin page picture: `docs/preview.svg`.
- What works, and what is not tested: `README.md`.
- There are no testimonials, user numbers or benchmarks. Do not invent any.

## Product Principles

- Finish the path. Work that stops before a merged pull request is not done, unless the user must decide something.
- Work for any stack. Solve the general cause, not one language or tool.
- Fit into dsh. Extend it, and let the user switch each part off.
- Say what is true. State limits and untested parts openly.

## Accessibility & Inclusion

- Text has a contrast of at least 4.5:1, in light and dark mode. Only disabled text may be fainter.
- The logo, the character of a running agent and the dashboard stay still, and the character ripple does not appear, for people who ask their system for less motion. In high-contrast mode the ripple also stays away and that character is still. Screen readers hear "Working" instead of the funny lines.
- Everything on the dashboard and in the Memory tab works with the keyboard, and no state is shown by color or movement alone.
