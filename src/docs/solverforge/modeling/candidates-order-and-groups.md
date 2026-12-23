---
title: "Candidates, order and groups"
description: "Choose which values to try first without changing the legal domain."
---

### Guided Scalar Search

Declare `search_entity_order_key = "fn_name"` to rank ordinary scalar change
and swap entities, and `search_value_order_key = "fn_name"` to rank ordinary
change values. The signatures are `fn(&S, &Entity) -> i64` and
`fn(&S, &Entity, value: usize) -> i64`. Lower keys are tried first; equal keys
retain the seeded candidate order. Variables without these hooks retain their
unguided ordering. These hooks rank enumeration, not acceptance: the score,
acceptor, and forager still decide which candidate is committed.

Callbacks may read the whole solution. A change to another entity can change
a candidate domain, order key, legality verdict, or ownership policy; do not
treat a callback as row-local merely because it receives one entity.

Scalar variables remain direct one-slot assignments. When planning owns
membership or order as well as assignment, use a list variable instead.

[Return to the guide](/docs/solverforge/modeling/planning-entities/).

## Runtime details

- **Guided native scalar search**: `search_entity_order_key` and
  `search_value_order_key` guide change enumeration; swap uses the entity key
  for its left traversal. Lower keys come first, missing keys come last, and
  equal keys retain seeded order. Construction-order hooks remain separate.
- **Assignment-backed scalar groups**: `ScalarGroup::assignment(...)` declares
  required nullable scalar slots, capacity keys, sequence/position hooks, and
  construction ordering; grouped construction and `grouped_scalar_move_selector`
  consume the same `group_name` from `solver.toml`.
- **Model-owned scalar hooks**: `candidate_values`,
  `nearby_value_candidates`, `nearby_entity_candidates`,
  `construction_entity_order_key`, and `construction_value_order_key` declare
  bounded scalar neighborhoods and construction ordering on the model.
