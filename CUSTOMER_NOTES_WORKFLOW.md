# Customer Notes Intake and Roadmap Workflow

## Roles

| Role | Add customer | Add/edit customer note | Add comments | Move to roadmap |
|---|---:|---:|---:|---:|
| PMO | Yes | Yes | Yes | No |
| Product Owner | Yes | Yes | Yes | Yes |
| Business Analyst | Yes | Yes | Yes | Yes |

## Record lifecycle

`Draft → Open → Under Review / Needs Clarification → Ready for Roadmap → Moved to Roadmap → Closed`

The lifecycle is descriptive. A PO or BA may move any valid record in the prototype, while the status communicates review maturity.

## Copy behaviour

Moving a note does not relocate or delete it. The system:

1. Creates a new roadmap request.
2. Copies customer, title, original note, type, priority, owner and requested target date.
3. Sets the roadmap item to `Unplanned`, `Backlog`, `Intake` and `TBD` iteration.
4. Stores the source note ID and a source snapshot.
5. Updates the source note with the roadmap ID and movement audit details.
6. Retains the source comments only on the original note.

Comments added after movement do not silently change the independent roadmap copy. PMO can edit the roadmap item through normal roadmap governance while retaining the original evidence trail.
