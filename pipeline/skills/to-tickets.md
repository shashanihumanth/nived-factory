Every "blocked by" slows the whole build down, so give each one a reason: what exactly the ticket needs that the blocker creates. Working on the same screen, or a nicer order, is no reason. Prefer a small first ticket that lays the shared base, then tickets that can be built side by side. Show the longest chain in the breakdown, and shorten it when it holds more than half of the tickets.

Spread the priorities, because the build takes ready tickets in that order: the ticket that lays the shared base and the look ticket get `P1`, the main features `P2`, and work that can come last, such as docs, CI gates and polish, `P3`.

On GitHub, read `{{dir}}/labels.md`. In the breakdown that the user approves, show each ticket's areas, priority and type as well, then apply them when you publish.

If any ticket is `frontend` and the repository has no `PRODUCT.md`, tell the user to run `/impeccable init` before building: it interviews them, which the agents that build the tickets cannot do.

When the tickets build a new interface or replace its look, settle the look as `{{dir}}/design.md` describes. Then make one ticket the **look ticket**: it builds the first real screen in the chosen look and ends by writing `DESIGN.md` from the result. Link the brief and the sketch in it. It blocks every other `frontend` ticket, because they all copy it.

Next command: `/implement-spec` for all tickets, or `/implement` for one.
