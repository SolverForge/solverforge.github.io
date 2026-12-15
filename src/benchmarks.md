---
title: Benchmarks
eyebrow: Measured performance
page_class: benchmarks-page
description: Latest full benchmark results from solverforge-bench, grouped by problem and labeled with the versions actually tested.
---

Latest completed **full canonical runs**, with the versions actually tested.
Quick and partial runs are excluded; these are not measurements of newer releases.

**Read the gates from left to right: 1s → 10s → 60s.** First, compare how many
instances reach a valid solution at the earliest tested gate. Then compare quality
at that same gate; later gates show improvement. A short process runtime is not a win.

Only results received within the budget plus **0.05 seconds** count.
Late results and watchdog kills forfeit. Each gate ranks **feasibility → earlier-gate feasibility → solution quality**,
never process duration. Among solvers with equal current coverage, more valid
solutions at 1s wins first, then at 10s where applicable; quality breaks the
remaining tie.
**0% gap matches the reference.** Without references, lower validated mean cost
is shown instead. Quality averages cover feasible results only; different solved
subsets are not a like-for-like quality comparison. Problems are compared separately.

The two **large-scale** problems at the end run one synthetic instance each, far
larger than the catalog instances above, with a single 300-second budget. Their
instances are generated, so they carry no reference values: solvers rank by
score, fewer hard-constraint violations first, then lower soft cost.

<% site.data.benchmarks.problems.each do |problem| %>
<section class="benchmark-problem" id="<%= problem.fetch('benchmark_name') %>">
  <h2><%= problem.fetch('title') %></h2>
  <p><%= problem.fetch('description') %></p>
  <p>
    <strong><%= problem.fetch('datasets').join(', ') %></strong> ·
    <%= problem.fetch('instances') %> <%= problem.fetch('instances') == 1 ? 'instance' : 'instances' %> ·
    <%= problem.fetch('result_count') %> recorded results ·
    Completed <time datetime="<%= problem.fetch('completed_at') %>"><%= problem.fetch('completed_at')[0, 10] %></time>
  </p>
  <% if problem.fetch('legacy_timing') %>
    <p><strong>Legacy timing.</strong> These runs measured whole process duration and retained late plans.
    The tables apply the cutoff retrospectively to those durations. They are not cold-start reruns.</p>
  <% end %>
  <p class="benchmark-solvers">
    Solvers:
    <% problem.fetch('solvers').each_with_index do |solver, index| %><%= ', ' if index > 0 %><% entry = site.data.benchmark_solvers.fetch(solver) %><a href="<%= entry.fetch('url') %>" data-solver="<%= solver %>"><%= entry.fetch('name') %></a> (<code><%= solver %></code>)<% end %>
  </p>
  <% if problem['scale'] %>
    <p class="benchmark-references">
      No published reference values exist for this synthetic instance; solvers are compared with each other by score.
    </p>
  <% elsif problem.fetch('reference_present') %>
    <p class="benchmark-references">
      <% if problem.fetch('reference_covers_run') %>
        Reference values for all <strong><%= problem.fetch('instances') %></strong> instances, from
      <% else %>
        Reference values cover <strong><%= problem.fetch('reference_covered_run_instances') %></strong> of
        <strong><%= problem.fetch('instances') %></strong> instances in this run — the catalog holds
        <%= problem.fetch('reference_instances') %> published values for this problem, on
        history/week tuples this run does not select — so their mean gap is not shown. The values come from
      <% end %>
      <% problem.fetch('reference_sources').each_with_index do |source, index| %><%= ', ' if index > 0 %><%= source.fetch('name') %><% end %>:
      <% if problem.fetch('reference_kinds').include?('known_optimum') && problem.fetch('reference_kinds').include?('best_known_upper_bound') %>
        proven optima where the source closed the instance, best known bounds otherwise.
      <% elsif problem.fetch('reference_kinds').include?('known_optimum') %>
        all proven optima.
      <% else %>
        best known bounds, not proven optima.
      <% end %>
    </p>
  <% else %>
    <p class="benchmark-references">
      No published reference values exist for this problem's instances, so the mean gap is not shown;
      feasibility is the comparison this run supports.
    </p>
  <% end %>
  <% if problem['scale'] %>
  <%= render Benchmark::Scale.new(problem: problem) %>
  <% else %>
  <%= render Benchmark::Charts.new(problem: problem) %>
  <% problem.fetch('time_limits_seconds').sort.each_with_index do |budget, index| %>
    <% if index > 0 %><details><summary><%= budget %>-second budget</summary><% else %><h3><%= budget %>-second budget</h3><% end %>
    <p>Cutoff: <%= format('%.2f', budget + 0.05) %> s.
    <% unless problem.fetch('summaries').any? { |row| row['budget'] == budget && row['feasible'].positive? } %>No eligible winner.<% end %></p>
    <div class="benchmark-table" data-budget="<%= budget %>" role="region" aria-label="<%= problem.fetch('title') %>, <%= budget %>-second results" tabindex="0">
      <table>
        <thead><tr><th scope="col">Solver / tested version</th><th scope="col">Feasible</th><th scope="col">Mean gap</th><th scope="col">Mean cost</th><th scope="col">Runtime (feasible)</th><th scope="col">Mean runtime</th><th scope="col">Forfeits</th><th scope="col">Over nominal</th><th scope="col">Tolerance flags</th></tr></thead>
        <tbody>
          <% solver_rank = problem.fetch('solver_orders').fetch(budget.to_s).each_with_index.to_h %>
          <% problem.fetch('summaries').select { |row| row.fetch('budget') == budget }.sort_by { |row| solver_rank.fetch(row.fetch('solver'), 999) }.each do |row| %>
            <tr class="<%= row.fetch('solver').start_with?('solverforge') ? 'benchmark-solverforge' : '' %>">
              <th scope="row"><%= row.fetch('solver') %> <small><%= row.fetch('version') %></small></th>
              <td><%= row.fetch('feasible') %> / <%= row.fetch('total') %></td>
              <td><%= row['gap_percent'].nil? ? '—' : format('%.2f%%', row.fetch('gap_percent')) %> <small>(<%= row.fetch('quality_samples') %> samples)</small></td>
              <td><%= row['mean_cost'].nil? ? '—' : format('%.2f', row.fetch('mean_cost')) %> <small>(<%= row.fetch('cost_samples') %> samples)</small></td>
              <td><%= row['mean_feasible_seconds'].nil? ? '—' : format('%.2f s', row.fetch('mean_feasible_seconds')) %></td>
              <td><%= row['mean_seconds'].nil? ? '—' : format('%.2f s', row.fetch('mean_seconds')) %></td>
              <td><%= row.fetch('forfeits') %></td>
              <td><%= row.fetch('overshoots') %></td>
              <td><%= row.fetch('over_budget') %> / <%= row.fetch('total') %></td>
            </tr>
          <% end %>
        </tbody>
      </table>
    </div>
    <% if index > 0 %></details><% end %>
  <% end %>
  <% end %>
  <details>
    <summary>Run provenance</summary>
    <p>Full canonical <%= problem['nightly'] == false ? 'candidate run' : 'nightly candidate' %> · completed <%= problem.fetch('completed_at') %> (UTC). The warehouse's publication checks passed; the benchmark repository was clean.</p>
    <p>Run <code><%= problem.fetch('id') %></code><br />Harness commit <a href="https://github.com/SolverForge/solverforge-bench/commit/<%= problem.fetch('git_commit') %>"><code><%= problem.fetch('git_commit')[0, 12] %></code></a>.</p>
  </details>
</section>
<% end %>

<% site.data.benchmarks.unavailable.each do |problem| %>
<section class="benchmark-unavailable" id="<%= problem.fetch('id') %>">
  <h2><%= problem.fetch('title') %></h2>
  <p>No publishable full canonical run is available in the warehouse. Smaller quick runs are not substituted.</p>
</section>
<% end %>

## Evidence and methodology

Gates are independent runs with requested budgets, not samples of one continuous
search. First feasible gate means the earliest tested budget that returned a
hard-feasible result for that instance; it is not the instant feasibility was
discovered. No first-incumbent timestamps were recorded.

Mean runtime includes every measured attempt. Over nominal counts any positive
overshoot. Tolerance flags show the separate harness diagnostic (historically
1.1× the nominal budget). Neither diagnostic determines eligibility.
The tables start at 1s; expand the later gates to inspect improvement.

[Download the recorded results and run metadata (JSON)](<%= relative_url '/benchmarks/results.json' %>) ·
[How we benchmark SolverForge](<%= relative_url '/blog/technical/2026/05/14/how-we-benchmark-solverforge/' %>) ·
[Benchmark source](https://github.com/SolverForge/solverforge-bench)
