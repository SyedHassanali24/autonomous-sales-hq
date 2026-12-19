# Agent office visualization — deferred

## Current status

The animated office/floor visualization is **not implemented** and is deliberately outside the current Sales HQ candidate scope.

The current **AI Agents** screen contains:
- Owner controls for the global scheduler pause and dry-run agent settings.
- Role-based schedule cards showing saved agent configuration and enabled/paused state.
- Recent persisted scheduler tasks, their statuses, attempts and safe summaries.
- Read-only status refresh while the AI Agents screen is open. This refresh feeds the real schedule and task panels; it does not animate or simulate an office.

## Explicitly not present

- No office floor, room layout, desks or shared work table.
- No moving avatar/initials markers, desk-to-table routes or simulated work animation.
- No synthetic status used to imply that an agent is working.
- No added AI provider, external research, email/WhatsApp send or customer outreach.

The ten named roles and their bounded internal task handlers are existing application concepts. The UI displays saved configuration and persisted task state only. The global pause remains authoritative, and the roles are not activated by this documentation or by a visual layer.

## Scope boundary

Keep the office/floor mock visualization deferred. Do not add it to the dashboard, candidate Preview or Production release unless the workspace owner explicitly approves that visual feature in a separate instruction.

This document records the deferred scope; it is not a build specification or evidence that an office visualization has shipped.
