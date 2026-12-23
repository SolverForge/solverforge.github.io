---
title: "Python move selectors"
description: "Choose a move and supply its required fields."
---

## Dynamic Move Support

Construction phases available to Python dynamic models include ordinary scalar
first-fit and cheapest insertion. Assignment groups additionally support
first-fit decreasing, weakest-fit, weakest-fit decreasing, strongest-fit, and
strongest-fit decreasing; decreasing variants require entity order and
weakest/strongest variants require value order. Dynamic list construction
supports list round robin, cheapest insertion, regret insertion,
Clarke-Wright, and k-opt polish when the model supplies the metadata bundle each
phase requires.

An explicit assignment `group_name` obeys its configured obligation and
termination. Omitted construction resolves required and optional stages in the
core, but mandatory work never bypasses a configured limit. Default local
search is assembled only when the top-level termination has an effective finite
limit, so an empty or invalid termination cannot create an unbounded solve.

Scalar selectors available to Python dynamic models:

- `change_move_selector`
- `swap_move_selector`
- `nearby_change_move_selector`
- `nearby_swap_move_selector`
- `pillar_change_move_selector`
- `pillar_swap_move_selector`
- `ruin_recreate_move_selector`
- `grouped_scalar_move_selector`
- `conflict_repair_move_selector`
- `compound_conflict_repair_move_selector`

List selectors available to Python dynamic models:

- `list_change_move_selector`
- `nearby_list_change_move_selector`
- `list_swap_move_selector`
- `nearby_list_swap_move_selector`
- `sublist_change_move_selector`
- `sublist_swap_move_selector`
- `list_reverse_move_selector`
- `list_permute_move_selector`
- `list_precedence_move_selector`
- `k_opt_move_selector`
- `list_ruin_move_selector`

Selector combinators available to Python dynamic models:

- `limited_neighborhood`
- `union_move_selector`
- two-child `cartesian_product_move_selector`

### Required Selector Fields

Every selector config takes a `type` key. These selectors also require the
listed keys; the solver rejects a config without them as `invalid solver config:
missing field`. `entity_class` and `variable_name` are optional and pick the
planning variable when a model has more than one.

| Selector `type` | Required keys |
| --- | --- |
| `change_move_selector` | none |
| `swap_move_selector` | none |
| `nearby_change_move_selector` | `max_nearby` |
| `nearby_swap_move_selector` | `max_nearby` |
| `pillar_change_move_selector` | `minimum_sub_pillar_size`, `maximum_sub_pillar_size` |
| `pillar_swap_move_selector` | `minimum_sub_pillar_size`, `maximum_sub_pillar_size` |
| `ruin_recreate_move_selector` | `min_ruin_count`, `max_ruin_count`, `recreate_heuristic_type` |
| `grouped_scalar_move_selector` | `group_name` |
| `conflict_repair_move_selector` | `constraints` |
| `compound_conflict_repair_move_selector` | `constraints` |
| `list_change_move_selector` | none |
| `nearby_list_change_move_selector` | `max_nearby` |
| `list_swap_move_selector` | none |
| `nearby_list_swap_move_selector` | `max_nearby` |
| `sublist_change_move_selector` | `min_sublist_size`, `max_sublist_size` |
| `sublist_swap_move_selector` | `min_sublist_size`, `max_sublist_size` |
| `list_reverse_move_selector` | none |
| `list_permute_move_selector` | `min_window_size`, `max_window_size` |
| `list_precedence_move_selector` | none |
| `k_opt_move_selector` | `k`, `min_segment_len`, `max_nearby` |
| `list_ruin_move_selector` | `min_ruin_count`, `max_ruin_count` |
| `limited_neighborhood` | `selected_count_limit`, `selector` |
| `union_move_selector` | `selectors` |
| `cartesian_product_move_selector` | `selectors` |

`recreate_heuristic_type` is `first_fit` or `cheapest_insertion`. `k_opt`
`max_nearby = 0` enumerates every reconnection.

### Callbacks, Ownership, And Cursors

Grouped scalar and conflict-repair selectors require Python callbacks declared
on the solution with `@scalar_group(...)` and `@conflict_repair(...)`.
Assignment-aware grouped scalar construction and grouped local search consume
`scalar_assignment_group(...)` metadata from the solution.

Assignment-owned variables are excluded from raw scalar, nearby, ruin, and
conflict-repair selectors. Their declared group is the only construction and
local-search ownership path. Multiple declarative assignment groups can still
compose through selector combinators.

Every scalar selector also respects the entity row's imported
`candidate_values` set as a hard domain. Change, swap, grouped-scalar, and
construction moves cannot assign a solution-level value that the row candidate
source excluded.

Dynamic neighborhoods are resumable cursor trees. Union children, limits,
Cartesian branches, pillar windows, and k-opt reconnections advance only when
the solver requests another candidate. Nearby Python callbacks may return any
iterable; the binding consumes it once into an exact bounded top-k. Losing
candidates are released when the forager no longer needs them, and only the
winner crosses the ownership boundary.

## Candidate Ordering

Leaf selectors can use `original`, seeded `random`, `shuffled`, `sorted`, or
`probabilistic` order. Sorted and probabilistic leaves name a candidate metric
registered through `@candidate_metric` and
`@planning_solution(candidate_metrics=[...])`:

```toml
[[phases]]
type = "local_search"

[phases.move_selector]
type = "change_move_selector"
entity_class = "Shift"
variable_name = "employee_idx"
selection_order = "sorted"
selection_metric = "dispatch_cost"
```

Sorted metrics are ascending. Metric results must be finite; probabilistic
weights must also be non-negative, and zero-weight candidates are omitted.

[Return to the guide](/docs/solverforge-python/solving-and-runtime/).

## Runtime details

- **Dynamic move parity**: supported scalar and list local-search selectors,
  including grouped scalar, conflict repair, compound conflict repair, k-opt,
  list precedence, list permute, list ruin, union, limited neighborhood, and
  two-child cartesian composition.
