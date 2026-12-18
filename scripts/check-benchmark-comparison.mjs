import assert from "node:assert/strict";

export async function checkComparison(page, data, raw) {
  const picker = page.locator(".benchmark-picker");
  assert.equal(await picker.locator("button").count(), data.problems.length);
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    for (const problem of data.problems) {
      const id = problem.benchmark_name;
      if (width === 390) await picker.locator("select").selectOption(id);
      else await picker.locator(`[aria-controls="${id}"]`).click();
      const section = page.locator(".benchmark-problem:visible");
      assert.equal(await section.getAttribute("id"), id);
      const attempts = raw.results.filter((r) => r.benchmark_name === problem.benchmark_name);
      for (const budget of problem.time_limits_seconds) {
        await section.locator(`[data-seconds="${budget}"]`).click();
        const panel = section.locator("[data-comparison]:visible");
        assert.equal(
          await panel.getAttribute("data-comparison"),
          String(budget),
        );
        const order = problem.scale
          ? problem.scale.instances[0].rows.map((r) => r.solver)
          : problem.solver_orders[budget];
        const rows = panel.locator("[data-id]:visible");
        const read = () =>
          rows.evaluateAll((items) =>
            items.map((row) => ({
              solver: row.dataset.id,
              rank: row.querySelector("em").innerText,
              version: row.querySelector(".solver small").innerText,
              value: row.querySelector("strong").innerText,
              clipped: [...row.children].some(
                (el) => el.scrollWidth > el.clientWidth + 1,
              ),
            })),
          );
        const actual = await read();
        assert.deepEqual(
          actual.map((r) => r.solver),
          order,
          `${id} ${budget}s order at ${width}px`,
        );
        assert.ok(await panel.locator(".reason").first().isVisible());
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        for (const [i, row] of actual.entries()) {
          const summary = problem.summaries.find(
            (r) => r.solver === row.solver && r.budget === budget,
          );
          const score = problem.scale?.instances[0].rows[i];
          assert.equal(
            row.rank,
            score && (!score.score || score.excluded) ? "—" : String(i + 1),
          );
          assert.equal(row.version, summary.version);
          assert.equal(
            row.value,
            score
              ? (score.hard_violations?.toLocaleString("en-US") ?? "—")
              : `${summary.feasible} / ${summary.total}`,
          );
          assert.ok(!row.clipped, `${id} ${row.solver} clipped at ${width}px`);
        }
        if (width !== 1440) continue;
        await section.locator(".choose summary").click();
        const hidden = await section
          .locator(".choices input")
          .first()
          .getAttribute("value");
        await section.locator(".choices input").first().uncheck();
        assert.deepEqual(
          await read(),
          actual.filter((row) => row.solver !== hidden),
        );
        await section.locator(".clear").click();
        const late = attempts.filter(
          (r) =>
            r.time_limit_seconds === budget &&
            (r.watchdog_killed ||
              r.actual_time_seconds == null ||
              r.actual_time_seconds > budget * 1.1),
        );
        await section.locator(".controls select").selectOption("late");
        assert.deepEqual(
          await read(),
          actual.filter((row) => late.some((r) => r.solver === row.solver)),
        );
        await section.locator(".clear").click();
        assert.deepEqual(await read(), actual);
      }
      if (width === 1440) {
        await section.locator(".benchmark-breakdown > summary").click();
        assert.ok(await section.locator("figure").first().isVisible());
      }
    }
  }
}