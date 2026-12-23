---
title: "Improve a plan"
description: "Find out whether the problem is feasibility, preferences or the search budget."
---

Keep the input, pins and rule weights fixed. Save the current plan and [its matches](/docs/solverforge/constraints/score-analysis/). Compare the first score level that differs before looking at totals lower down.

1. **Missing work.** Check the legal domain and required groups. A task with no eligible worker cannot be fixed by giving search another minute.
2. **Hard violations.** Inspect one offending pair. Check whether a legal swap exists and whether a pin prevents it. Reproduce the violation in a [small test](/docs/solverforge/constraints/testing/).
3. **Construction only.** Check the resolved [phases](/docs/solverforge/solver/phases/) and effective termination. An omitted limit does not buy unlimited improvement.
4. **No progress.** Compare generated, evaluated and accepted moves in [telemetry](/docs/solverforge/solver/telemetry-and-traces/). A neighborhood that generates no useful moves needs different candidates; slow evaluation needs [profiling](/docs/solverforge/solver/performance/).
5. **Legal but undesirable.** Change one preference and re-evaluate both saved plans under the new weights. Scores from two different objectives cannot determine which search was better.

Repeat with a fixed seed, evaluator count and step budget for diagnosis. Then measure the actual time budget on the same input.
