---
title: "Ownership and precedence"
description: "Fix a task to one owner or make it wait for its predecessors."
---

## Ownership and Precedence Hooks

List variables can also declare plain stock hooks for fixed ownership,
construction order, and precedence-aware sequencing. Each attribute names a
function:

| Attribute | Supplies |
| --- | --- |
| `element_owner_fn` | the owner an element is fixed to, if any |
| `construction_element_order_key` | the order list construction inserts elements in |
| `precedence_duration_fn` | each element's duration |
| `precedence_successors_fn` | each element's fixed successor arcs |
| `element_group_fn` | the members of each element's group; see [Element Groups](/docs/solverforge/modeling/element-groups/#element-groups) |

`element_owner_fn` returns `Some(owner_index)` when an element is fixed to one
list owner and `None` when the element is unrestricted. Construction,
Clarke-Wright, ruin/recreate, and owner-changing list neighborhoods consume the
same normalized owner relation, so an element fixed to a different owner is not
silently moved.

`construction_element_order_key` affects list construction only. Precedence
hooks expose element durations and fixed successor arcs to the stock
`ListPrecedenceMakespanConstraint` and `list_precedence_move_selector`; they do
not introduce a benchmark-specific adapter or a new public selector trait.

### Precedence Makespan Scoring

`ListPrecedenceMakespanConstraint` combines fixed successor arcs with the
adjacency arcs implied by each owner's list. On an acyclic graph, each element
starts after all its predecessors finish; the soft score is the negative of the
largest finish time. For example, operations with durations 2 and 3 linked by a
fixed successor arc have makespan 5 even when they occupy different owner lists.

The hard score penalizes missing or duplicate assignments, invalid list entries
or fixed successor IDs, and assignments that violate the optional expected-owner
relation. A cycle adds a hard penalty equal to the total element count and sets
the makespan contribution to zero; zero soft penalty alone does not mean the
schedule is valid. Construction-source validation still rejects malformed
sources before search; scoring invalid trial states is a separate concern.

During a list edit, the scorer compares the owner's old and new adjacency edges
and refreshes affected downstream timings. Unchanged edges remain in the graph,
so a trial and its undo do not require removing and rebuilding the entire route.
Use the director's paired before/after notifications for custom mutations; see
[Extension Contracts](/reference/extend-solver/#precedence-score-notifications).

[Return to the guide](/docs/solverforge/modeling/list-variables/).
