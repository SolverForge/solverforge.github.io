---
title: "List Move Selectors"
linkTitle: "List Selectors"
weight: 34
description: >
  Route and sequence selectors for list planning variables.
---

List selectors operate on ordered list planning variables. They are the normal
surface for vehicle routing, machine sequences, visit ordering, task queues,
and other domains where position matters.

The runtime compiler validates the required list operations and metadata before
the phase starts. Dynamic lists declare set, whole-row replace, reverse, and
atomic sublist capabilities explicitly; an absent operation rejects a selector
that needs it instead of being emulated from weaker mutations. Route,
precedence, distance, ownership, and savings bundles are validated the same way.

Every concrete leaf can also choose `original`, seeded `random`, `shuffled`,
`sorted`, or `probabilistic` order. Sorted and probabilistic leaves require a
registered named candidate metric; omitted stock leaves use seeded random order.

## Baseline Route Selectors

For most route or sequence models, start with nearby relocation, nearby swap,
and reverse:

```toml
[phases.move_selector]
type = "union_move_selector"
selection_order = "round_robin"

[[phases.move_selector.selectors]]
type = "nearby_list_change_move_selector"
variable_name = "visits"
max_nearby = 16

[[phases.move_selector.selectors]]
type = "nearby_list_swap_move_selector"
variable_name = "visits"
max_nearby = 16

[[phases.move_selector.selectors]]
type = "list_reverse_move_selector"
variable_name = "visits"
```

## Relocation And Swap

| Selector | Use |
| -------- | --- |
| `list_change_move_selector` | move one list element to another position |
| `nearby_list_change_move_selector` | distance-pruned relocation |
| `list_swap_move_selector` | swap two list elements |
| `nearby_list_swap_move_selector` | distance-pruned swaps |

```toml
[phases.move_selector]
type = "nearby_list_change_move_selector"
variable_name = "visits"
max_nearby = 20
```

Nearby list selectors use list distance meters and stable tie ordering so seeded
local search remains reproducible.

## Sublist Selectors

Sublist selectors move or swap contiguous list segments. They are useful when a
run of adjacent visits or tasks should stay together while moving elsewhere.

| Selector | Use |
| -------- | --- |
| `sublist_change_move_selector` | move a contiguous segment to another position |
| `sublist_swap_move_selector` | swap two contiguous segments |

```toml
[phases.move_selector]
type = "sublist_change_move_selector"
variable_name = "visits"
min_sublist_size = 1
max_sublist_size = 4
```

Both sublist selectors require `min_sublist_size` and `max_sublist_size`, with
`1 <= min_sublist_size <= max_sublist_size`.

## Permutation and Precedence

`list_permute_move_selector` permutes a contiguous window within one list. Use
it when small reorderings matter but full k-opt routing semantics are not the
right model.

```toml
[phases.move_selector]
type = "list_permute_move_selector"
variable_name = "operations"
min_window_size = 2
max_window_size = 5
```

`list_precedence_move_selector` is for list variables that expose
`precedence_duration_fn` and `precedence_successors_fn` through
`#[planning_list_variable]`. It generates critical-path, singleton critical-node,
and critical-sublist support moves for precedence makespan models, while normal
list change, swap, reverse, sublist, ruin, and k-opt selectors use the same
precedence graph to reject cycle-forming same-route candidates.

```toml
[phases.move_selector]
type = "list_precedence_move_selector"
entity_class = "Route"
variable_name = "operations"
```

## Route Improvement

### `list_reverse_move_selector`

Reverses a contiguous segment. Use it as the basic 2-opt style improvement for
routes and ordered sequences. Local search skips a reversal of a whole list
when the score stays the same: when the score does not see a list's
direction, that step reaches no solution the score can tell apart.

```toml
[phases.move_selector]
type = "list_reverse_move_selector"
variable_name = "visits"
```

### `k_opt_move_selector`

Performs K-opt route reconnection for routing-style list variables.

```toml
[phases.move_selector]
type = "k_opt_move_selector"
variable_name = "visits"
k = 3
min_segment_len = 1
max_nearby = 0
```

`k` (2 to 5), `min_segment_len` (at least 1), and `max_nearby` are required.
`max_nearby = 0` enumerates every cut; a positive value uses distance-pruned
nearby k-opt candidates. The selector never emits a reconnection that reverses
a one-element segment: it would reproduce the starting route or a
reconnection the selector already emits.

K-opt improvement uses the route-local hook bundle declared on
`#[planning_list_variable]`. Stock CVRP lists can use `domain = "cvrp"`; that
profile wires strict `solverforge::cvrp::route_hooks` so k-opt rejects candidate
routes that violate stock capacity, time-window feasibility, or reachable-leg
requirements. Stock distance hooks clamp unreachable or extreme route distances
into the solver's scoring domain instead of panicking or overflowing. Custom
route domains can wire `route_hooks` explicitly. That module exports `get`,
`set`, `depot`, `distance`, and `feasible`, and the owner argument is part of
the contract: distance and feasibility should be evaluated in the vehicle,
route, or machine context that will own the candidate route. Clarke-Wright
construction stays on the separate `savings_hooks` module plus optional
`savings_metric_class_fn` and `savings_neighbors_fn`, so construction savings
can share a metric class and stay bounded without collapsing route-local
assignment semantics.

## List Ruin

`list_ruin_move_selector` removes a bounded number of list elements and
reinserts them. Use it for large-neighborhood search when small route edits are
not enough.

```toml
[phases.move_selector]
type = "list_ruin_move_selector"
variable_name = "visits"
min_ruin_count = 2
max_ruin_count = 8
```

The current runtime skips empty owners during list-ruin sampling, so empty
routes or sequences do not consume ruin attempts.

Recreate puts each removed element back at its best insertion. On a list
variable with a cross-position distance meter and no owner hook, precedence or
element groups, it tries only the lists near the removed elements: the lists
the ruin removed from and the non-empty lists nearest the first and last
removed position of each of them, at most eight lists, plus the first empty
list unless `skip_empty_destinations` is set. Every other list variable, and
a meter that ranks no other list at a finite distance, keeps recreate on
every list. A recreate that puts every element back where it was removed is
not a candidate, and neither is one that only rebuilds whole lists back to
front while the score stays the same.

### Contiguous Ruin

By default a ruin move draws its elements at random from one list.
`source_strategy = "contiguous"` removes consecutive elements instead, so
recreate can redraw how neighbouring routes split a local cluster:

```toml
[phases.move_selector]
type = "list_ruin_move_selector"
variable_name = "visits"
min_ruin_count = 4
max_ruin_count = 8
source_strategy = "contiguous"
max_source_routes = 2
```

Each move picks a random seed element, finds the element nearest to it on up
to `max_source_routes - 1` other lists, and grows a segment around each of
them until the move holds between `min_ruin_count` and `max_ruin_count`
elements. With routes `A B C D` and `E F G H` and `C` close to `F`, one move
can remove `B C` and `F G`; recreate then places each of the four stops on its
own.

- Nearness comes from the list variable's `distance_meter`; with
  `max_source_routes = 1` the move stays on the seed's list.
- A segment stops at an element that has no legal destination, and pinned
  entities are never a source. Recreate keeps every owner restriction.
- On a list with element groups, each removed element still takes its whole
  group along.
- `max_source_routes` takes 1 to 255 and defaults to 2. Setting it without
  `source_strategy = "contiguous"` fails the solve at that selector's path.

The default `random` strategy, and the move order a seeded solve produces
with it, are unchanged.

## Element Groups

A list variable with `element_group_fn` (see
[List Variables](/docs/solverforge/modeling/list-variables/#element-groups))
has two selectors that move whole groups:

```toml
[phases.move_selector]
type = "union_move_selector"

[[phases.move_selector.selectors]]
type = "list_group_change_move_selector"
variable_name = "stops"
max_member_distance = 4

[[phases.move_selector.selectors]]
type = "list_group_swap_move_selector"
variable_name = "stops"

[[phases.move_selector.selectors]]
type = "list_ruin_move_selector"
variable_name = "stops"
min_ruin_count = 1
max_ruin_count = 3
max_member_distance = 5
max_group_owners = 2
```

- `list_group_change_move_selector` moves a whole group, keeping its members'
  order, to positions of one owner, its own included. `max_member_distance`
  caps the positions from one member to the next (`1` keeps members
  adjacent); omitted, every placement is generated.
- `list_group_swap_move_selector` exchanges two groups of the same size on
  different owners, member slot for member slot.
- `list_ruin_move_selector` ruins whole groups on a grouped list and recreates
  them in one pass, each group at its best joint placement given the groups
  placed before it. `max_member_distance` bounds the joint placement and
  `max_group_owners` tries every placement only on that many owners, the ones
  where the group fits best contiguously.

Both bounds take 1 to 255. The group selectors, and the ruin bounds, require a
targeted list with element groups; a selector that finds none fails the
solve. The other list selectors keep a grouped element on its owner, so they
reorder it within its route but never split a group.

Omitted `move_selector` defaults give a grouped list group change and group
swap ahead of its other list families, and its own ruin with
`max_member_distance = 7` and `max_group_owners = 4`.

## Ownership Transfer and Exact Undo

List mutation kernels transfer values by ownership through remove/insert, swap,
reverse, sublist, ruin, permutation, and k-opt operations rather than cloning
list payloads to execute or undo a trial. Permutation undo carries inverse
permutation indexes and restores through the same gather operation. Relocation
notifications and undo maintain inverse owner/index supplies as well as the
canonical owner list. Generic value types may still have `Clone` bounds; those
bounds do not imply that payloads are cloned on the mutation path.

Compiled list cursors borrow their immutable list declaration instead of cloning
it into every emitter. Nearby and nearby k-opt pulls read the lent live solution;
open-time positional/index activation remains an explicit cursor contract.

## See Also

- [List Variables](/docs/solverforge/modeling/list-variables/) - modeling ordered planning variables
- [Composite Move Selectors](/docs/solverforge/solver/composite-move-selectors/) - combining list and scalar neighborhoods
