On GitHub, read `{{dir}}/labels.md`. In the breakdown that the user approves, show each ticket's areas, priority and type as well, then apply them when you publish.

If any ticket is `frontend` and the repository has no `PRODUCT.md`, tell the user to run `/impeccable init` before building: it interviews them, which the agents that build the tickets cannot do.

When the tickets build a new interface or replace its look, read `{{dir}}/design.md`:
- If no look is settled, tell the user to run `/impeccable shape` before building.
- Make one ticket the **look ticket**: it builds the first real screen in the chosen look and ends by writing `DESIGN.md` from the result. Link the brief and the sketch in it. It blocks every other `frontend` ticket, because they all copy it.

Next command: `/implement-spec` for all tickets, or `/implement` for one.
