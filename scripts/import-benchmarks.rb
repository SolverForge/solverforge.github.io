#!/usr/bin/env ruby
# frozen_string_literal: true

# Read existing publishable DWH results; never execute benchmark workloads.
require "json"
require "open3"
require "optparse"
require "fileutils"
require_relative "lib/benchmark_timing"

module BenchmarkImport
  ROOT = File.expand_path("..", __dir__)

  QUERY = <<~SQL.freeze

    BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
    SET LOCAL TIME ZONE 'UTC';
    SET LOCAL statement_timeout = '60s';
    SET LOCAL jit = off;
    SET LOCAL enable_nestloop = off;
    WITH selected AS MATERIALIZED (
      SELECT DISTINCT ON (benchmark_name)
        id, benchmark_name, completed_at, run_kind, nightly, result_count,
        git_commit, git_dirty, solvers, time_limits_seconds, benchmark_category
      FROM publishable_benchmark_runs r
      WHERE run_kind = 'candidate'
        AND EXISTS (SELECT 1 FROM publishable_benchmark_result_facts f WHERE f.run_id = r.id)
        AND NOT EXISTS (SELECT 1 FROM publishable_benchmark_result_facts f
          WHERE f.run_id = r.id AND f.dataset_set IS DISTINCT FROM 'canonical')
      ORDER BY benchmark_name, completed_at DESC, id DESC
    )
    SELECT json_build_object(
      'source', 'publishable_benchmark_result_facts',
      'selection', 'Latest publishable full canonical candidate run per problem, by completed_at',
      'runs', (SELECT json_agg(selected ORDER BY benchmark_name) FROM selected),
      'results', (SELECT json_agg(row_to_json(public_result) ORDER BY benchmark_name, instance, time_limit_seconds, solver)
        FROM (
          SELECT f.run_id, f.benchmark_name, f.dataset, f.dataset_set, f.instance,
            f.solver, f.solver_version, f.time_limit_seconds, f.hard_feasible,
            f.cost, f.reference_cost, f.quality_ratio, f.actual_time_seconds,
            f.wall_time_over_limit, f.watchdog_killed,
            (NULLIF(f.run_error, '') IS NOT NULL OR NULLIF(f.validation_error, '') IS NOT NULL) AS error
          FROM publishable_benchmark_result_facts f JOIN selected s ON s.id = f.run_id
        ) public_result),
      'scale_outcomes', (SELECT json_agg(row_to_json(scale_outcome) ORDER BY benchmark_name, instance, time_limit_seconds, solver)
        FROM (
          SELECT f.run_id, f.benchmark_name, f.instance, f.solver, f.time_limit_seconds,
            CASE WHEN f.hard_feasible THEN '0hard/' || (-f.cost)::bigint || 'soft'
              ELSE COALESCE(f.native_fields #>> '{solver_metadata,fresh_score}', f.native_fields ->> 'native_reported_score')
            END AS score,
            f.native_fields - 'solver_metadata' AS native
          FROM publishable_benchmark_result_facts f JOIN selected s ON s.id = f.run_id
          WHERE s.benchmark_category = 'huge_scale'
        ) scale_outcome),
      'references', (SELECT json_agg(row_to_json(reference_catalog) ORDER BY benchmark_name, instance)
        FROM (
          SELECT c.benchmark_name, c.dataset, c.instance, c.reference_cost, c.reference_kind,
                 c.source_name, c.source_revision
          FROM benchmark_reference_catalog c
          WHERE c.benchmark_name IN (SELECT benchmark_name FROM selected)
        ) reference_catalog)
    );
    COMMIT;
  SQL

  LABELS = {
    "cvrp" => ["Capacitated vehicle routing", "Assign customers to vehicle routes while respecting capacity. Lower route cost is better."],
    "employee-scheduling" => ["Employee scheduling", "Assign nurses to shifts while respecting hard rules. Among feasible schedules, lower penalty cost is better."],
    "job-shop-scheduling" => ["Job-shop scheduling", "Sequence jobs on machines while respecting operation order and machine capacity. Lower makespan is better."],
    "hospital-scale" => ["Hospital rostering at scale", "Roster 100,000 required shifts across 10,000 employees under the hospital ruleset, on one synthetic instance with a single 300-second budget."],
    "delivery-scale" => ["Delivery routing at scale", "Route 10,000 deliveries with time windows on a fixed fleet, on one synthetic instance with a single 300-second budget."]
  }.freeze

  # Large-scale problems compare solvers on the score both solvers optimize:
  # hard-constraint violations first, then soft cost. Feasibility alone says
  # nothing when no solver returns a feasible plan in the budget.
  SCALE_METRICS = {
    "hospital-scale" => [
      { "id" => "assigned", "title" => "Shifts assigned", "better" => "higher", "max" => "shifts",
        "note" => "Required shifts assigned in the recorded roster. Every unassigned shift is a hard-constraint violation, so more is better." }
    ],
    "delivery-scale" => [
      { "id" => "hard_violations", "title" => "Hard-constraint violations", "better" => "lower",
        "note" => "Broken time windows, capacity, fleet size or delivery coverage in the returned plan. Zero is a feasible plan." },
      { "id" => "soft_cost", "title" => "Total travel time", "better" => "lower", "unit" => "s",
        "note" => "Driving seconds over every route, depot to depot. Lower is better." }
    ]
  }.freeze

  SCALE_SHAPES = {
    "hospital-scale" => %w[employees shifts],
    "delivery-scale" => %w[deliveries vehicles]
  }.freeze

  SCORE = %r{\A(-?\d+)hard/(-?\d+)soft\z}

  module_function

  def credited?(row)
    row.fetch("hard_feasible") == true && BenchmarkTiming.eligible?(row)
  end

  # Score is hard-first: fewer hard-constraint violations wins, and soft cost
  # decides only between equal hard scores. A row without a score ranks last.
  def score_key(row)
    return [Float::INFINITY, Float::INFINITY, row.fetch("solver")] if row["excluded"]

    [row["hard_violations"] || Float::INFINITY, row["soft_cost"] || Float::INFINITY, row.fetch("solver")]
  end

  def scale_fields(run, rows, outcomes)
    return {} unless run["benchmark_category"] == "huge_scale"

    name = run.fetch("benchmark_name")
    outcomes = outcomes.select { |outcome| outcome.fetch("benchmark_name") == name }
    key = ->(row) { [row.fetch("run_id"), row.fetch("instance"), row.fetch("solver"), row.fetch("time_limit_seconds")] }
    unless outcomes.map(&key).sort == rows.map(&key).sort
      raise ArgumentError, "Incomplete large-scale outcomes for #{name}"
    end

    instances = rows.group_by { |row| [row.fetch("instance"), row.fetch("time_limit_seconds")] }.sort.map do |(instance, budget), group|
      native = nil
      entries = group.map do |row|
        outcome = outcomes.find { |candidate| key.call(candidate) == key.call(row) }
        native = outcome.fetch("native")
        match = SCORE.match(outcome["score"].to_s)
        entry = {
          "solver" => row.fetch("solver"), "version" => row.fetch("solver_version"),
          "excluded" => !BenchmarkTiming.eligible?(row),
          "score" => outcome["score"], "feasible" => row.fetch("hard_feasible") == true,
          "hard_violations" => match && -Integer(match[1]), "soft_cost" => match && -Integer(match[2]),
          "seconds" => row.fetch("actual_time_seconds")
        }
        # A returned roster has every shift assigned: the wrappers reject any
        # roster with an unassigned shift and record the count instead.
        if native["termination_status"] == "solution_returned" && native.key?("shifts")
          entry["assigned"] = native.fetch("shifts")
        elsif native.key?("unassigned_shifts")
          entry["assigned"] = native.fetch("shifts") - native.fetch("unassigned_shifts")
        end
        entry
      end.sort_by { |entry| score_key(entry) }
      shape = SCALE_SHAPES.fetch(name).to_h { |field| [field, native.fetch(field)] }
      metrics = SCALE_METRICS.fetch(name).map do |metric|
        values = entries.map { |entry| entry[metric.fetch("id")] }.compact
        metric.merge("max" => metric.key?("max") ? shape.fetch(metric.fetch("max")) : values.max)
      end
      { "instance" => instance, "budget" => budget, "shape" => shape, "metrics" => metrics, "rows" => entries }
    end
    # Every instance shares the solver set; totals across instances rank the problem.
    order = run.fetch("solvers").sort_by do |solver|
      picked = instances.map { |instance| instance.fetch("rows").find { |entry| entry.fetch("solver") == solver } }
      sum = ->(field) { picked.all? { |entry| !entry["excluded"] && entry[field] } ? picked.sum { |entry| entry[field] } : nil }
      score_key("solver" => solver, "hard_violations" => sum.call("hard_violations"), "soft_cost" => sum.call("soft_cost"))
    end
    {
      "scale" => { "instances" => instances },
      "solvers" => order,
      "solver_orders" => run.fetch("time_limits_seconds").to_h { |budget| [budget.to_s, order] }
    }
  end

  # Gate progression records observed feasibility, not process duration.
  def rank_solvers(summaries, solver_order, budget = nil)
    budget ||= summaries.map { |row| row.fetch("budget") }.max
    rows = summaries.select { |row| row.fetch("budget") == budget }.to_h { |row| [row.fetch("solver"), row] }
    earlier = summaries.map { |row| row.fetch("budget") }.select { |gate| gate < budget }.uniq.sort
    by_gate = summaries.to_h { |row| [[row.fetch("solver"), row.fetch("budget")], row] }
    solver_order.sort_by do |solver|
      row = rows.fetch(solver)
      [row.fetch("total") - row.fetch("feasible"),
       earlier.map { |gate| -by_gate.fetch([solver, gate]).fetch("feasible") },
       row.fetch("gap_percent") || Float::INFINITY,
       row.fetch("mean_cost") || Float::INFINITY, solver]
    end
  end

  # A newer published bound changes the gap, never the recorded solution.
  def apply_catalog!(snapshot)
    costs = snapshot.fetch("references").to_h do |entry|
      [entry.values_at("benchmark_name", "dataset", "instance"), entry.fetch("reference_cost")]
    end
    snapshot.fetch("results").each do |row|
      next unless row.fetch("reference_cost")

      cost = costs.fetch(row.values_at("benchmark_name", "dataset", "instance"))
      next if row.fetch("reference_cost") == cost

      raise ArgumentError, "Invalid catalog cost" unless cost.positive?

      row["recorded_reference_cost"] ||= row.fetch("reference_cost")
      row["recorded_quality_ratio"] = row.fetch("quality_ratio") unless row.key?("recorded_quality_ratio")
      row["reference_cost"] = cost
      row["quality_ratio"] = row.fetch("cost").fdiv(cost) if row.fetch("quality_ratio")
    end
  end

  def summarize(snapshot)
    runs = snapshot["runs"] || []
    results = snapshot["results"] || []
    raise ArgumentError, "No publishable warehouse results" if runs.empty? || results.empty?
    unless runs.map { |run| run.fetch("benchmark_name") }.uniq.length == runs.length
      raise ArgumentError, "Expected one selected run per problem"
    end

    problems = runs.map do |run|
      rows = results.select { |row| row.fetch("benchmark_name") == run.fetch("benchmark_name") }
      extra = run["additional_source"]
      if extra && (extra.fetch("run_kind") != "candidate" || extra.fetch("git_dirty") ||
                   extra.fetch("id") == run.fetch("id") || !run.fetch("solvers").include?(extra.fetch("solver")) ||
                   rows.count { |row| row.fetch("run_id") == run.fetch("id") } != run.fetch("base_result_count"))
        raise ArgumentError, "Invalid additional benchmark source"
      end
      rows.each do |row|
        source = extra && row.fetch("solver") == extra.fetch("solver") ? extra : run
        unless row.fetch("run_id") == source.fetch("id") && run.fetch("solvers").include?(row.fetch("solver")) &&
               run.fetch("time_limits_seconds").include?(row.fetch("time_limit_seconds"))
          raise ArgumentError, "Unexpected solver, budget or source run"
        end
      end
      unless run.fetch("run_kind") == "candidate" && rows.all? { |row| row.fetch("dataset_set") == "canonical" }
        raise ArgumentError, "Only full canonical candidate runs may be published"
      end
      unless rows.length == run.fetch("result_count")
        raise ArgumentError, "Incomplete result snapshot for #{run.fetch('benchmark_name')}"
      end
      keys = rows.map { |row| [row.fetch("instance"), row.fetch("solver"), row.fetch("time_limit_seconds")] }.uniq
      run_instances = rows.map { |row| row.fetch("instance") }.uniq
      expected = run_instances.length * run.fetch("solvers").length * run.fetch("time_limits_seconds").length
      unless keys.length == rows.length && rows.length == expected
        raise ArgumentError, "Incomplete or duplicated comparison matrix"
      end
      groups = rows.group_by { |row| [row.fetch("time_limit_seconds"), row.fetch("solver"), row.fetch("solver_version")] }
      summaries = groups.sort.map do |(budget, solver, version), group|
        feasible = group.select { |row| credited?(row) }
        ratios = feasible.map { |row| row.fetch("quality_ratio") }.compact
        costs = feasible.map { |row| row.fetch("cost") }.compact
        times = group.map { |row| row.fetch("actual_time_seconds") }.compact
        feasible_times = feasible.map { |row| row.fetch("actual_time_seconds") }.compact
        # Float division matters even for integer-valued JSON costs.
        {
          "budget" => budget, "solver" => solver, "version" => version, "total" => group.length,
          "feasible" => feasible.length, "quality_samples" => ratios.length, "cost_samples" => costs.length,
          "feasible_time_samples" => feasible_times.length,
          "gap_percent" => ratios.empty? ? nil : 100 * (ratios.sum / ratios.length.to_f - 1),
          "mean_cost" => costs.empty? ? nil : costs.sum / costs.length.to_f,
          "mean_seconds" => times.empty? ? nil : times.sum / times.length.to_f,
          "mean_feasible_seconds" => feasible_times.empty? ? nil : feasible_times.sum / feasible_times.length.to_f,
          "errors" => group.count { |row| row.fetch("error") == true },
          "over_budget" => group.count { |row| !BenchmarkTiming.within_tolerance?(row) }
        }
      end
      name = run.fetch("benchmark_name")
      title, description = LABELS.fetch(name) { [name.tr("-", " ").capitalize, "Lower validated cost is better; feasibility comes first."] }
      problem_references = (snapshot["references"] || []).select { |row| row.fetch("benchmark_name") == name }
      kinds = problem_references.map { |row| row.fetch("reference_kind") }.uniq.sort
      sources = problem_references.map { |row| [row.fetch("source_name"), row.fetch("source_revision")] }.uniq.sort
      reference_instances = problem_references.map { |row| row.fetch("instance") }.uniq
      covered_run_instances = reference_instances & run_instances
      first_feasible_gates = run.fetch("solvers").to_h do |solver|
        earliest = {}
        rows.each do |row|
          next unless row.fetch("solver") == solver && credited?(row)

          instance = row.fetch("instance")
          earliest[instance] = [earliest.fetch(instance, Float::INFINITY), row.fetch("time_limit_seconds")].min
        end
        [solver, {
          "counts" => run.fetch("time_limits_seconds").sort.to_h { |gate| [gate.to_s, earliest.values.count(gate)] },
          "never" => run_instances.length - earliest.length
        }]
      end
      { "first_feasible_gates" => first_feasible_gates }.merge(run.reject { |key, _| key == "solvers" }).merge(
        "title" => title, "description" => description,
        "instances" => run_instances.length,
        "datasets" => rows.map { |row| row.fetch("dataset") }.uniq.sort,
        "dataset_sets" => rows.map { |row| row.fetch("dataset_set") }.uniq.sort,
        "summaries" => summaries,
        "solvers" => rank_solvers(summaries, run.fetch("solvers")),
        "solver_orders" => run.fetch("time_limits_seconds").to_h { |budget| [budget.to_s, rank_solvers(summaries, run.fetch("solvers"), budget)] },
        "reference_present" => !problem_references.empty?,
        "reference_instances" => reference_instances.length,
        "reference_covered_run_instances" => covered_run_instances.length,
        "reference_covers_run" => !run_instances.empty? && covered_run_instances.length == run_instances.length,
        "reference_kinds" => kinds,
        "reference_sources" => sources.map { |source, revision| { "name" => source, "revision" => revision } }
      ).merge(scale_fields(run, rows, snapshot["scale_outcomes"] || []))
    end
    unless problems.sum { |problem| problem.fetch("result_count") } == results.length
      raise ArgumentError, "Unexpected rows outside selected runs"
    end
    # Page order follows LABELS: the 1/10/60-second suites, then the large-scale ones.
    problems = problems.sort_by { |problem| [LABELS.keys.index(problem.fetch("benchmark_name")) || LABELS.length, problem.fetch("benchmark_name")] }
    names = problems.map { |problem| problem.fetch("benchmark_name") }
    {
      "ranking_policy" => BenchmarkTiming::POLICY,
      "source" => snapshot.fetch("source"), "selection" => snapshot.fetch("selection"), "problems" => problems,
      "unavailable" => LABELS.filter_map { |name, details| { "id" => name, "title" => details[0] } unless names.include?(name) }
    }
  end
  def main(argv = ARGV)
    options = {
      database_url: ENV.fetch("BENCH_DATABASE_URL", "postgresql://postgres@localhost/solverforge_bench"),
      summary_output: File.join(ROOT, "src/_data/benchmarks.json"),
      results_output: File.join(ROOT, "src/benchmarks/results.json"),
      summary_only: false
    }
    parser = OptionParser.new do |opts|
      opts.banner = "Usage: ruby scripts/import-benchmarks.rb [options]"
      opts.separator "Read existing publishable DWH results; never execute benchmark workloads."
      opts.on("--database-url URL", "Database URL (default: BENCH_DATABASE_URL or local solverforge_bench)") { |value| options[:database_url] = value }
      opts.on("--snapshot PATH", "Read an existing JSON snapshot offline; do not contact the warehouse") { |value| options[:snapshot] = value }
      opts.on("--summary-only", "Offline mode: regenerate the summary without rewriting evidence (requires --snapshot)") { options[:summary_only] = true }
      opts.on("--summary-output PATH", "Summary destination (default: src/_data/benchmarks.json)") { |value| options[:summary_output] = value }
      opts.on("--results-output PATH", "Evidence destination (default: src/benchmarks/results.json)") { |value| options[:results_output] = value }
      opts.on("-h", "--help", "Show this help") { options[:help] = true }
    end
    remaining = parser.parse(argv.dup)
    if options[:help]
      puts parser
      return 0
    end
    unless remaining.empty?
      warn "Benchmark import failed: unexpected positional arguments. Use --help."
      return 2
    end
    if options[:summary_only] && !options[:snapshot]
      warn "Benchmark import failed: --summary-only requires --snapshot."
      return 2
    end

    if options[:snapshot]
      snapshot = JSON.parse(File.read(options[:snapshot]))
    else
      response, _stderr, status = Open3.capture3(
        "psql", options[:database_url], "-X", "-qAt", "-v", "ON_ERROR_STOP=1",
        stdin_data: QUERY
      )
      unless status.success?
        # Never relay psql stderr or its arguments: they may contain credentials.
        warn "Benchmark import failed: read-only warehouse query failed. Check database access and publication views."
        return 1
      end
      snapshot = JSON.parse(response)
    end
    apply_catalog!(snapshot) unless options[:summary_only]
    summary = summarize(snapshot)
    outputs = [[options[:summary_output], summary]]
    outputs << [options[:results_output], snapshot] unless options[:summary_only]
    # Validate JSON serialization before changing either destination.
    serialized = outputs.map { |path, data| [path, JSON.pretty_generate(data, allow_nan: false) + "\n"] }
    serialized.each do |path, data|
      FileUtils.mkdir_p(File.dirname(path))
      File.write(path, data)
    end
    puts "Imported #{summary.fetch('problems').length} problems, #{snapshot.fetch('results').length} existing results. No benchmarks executed."
    0
  rescue OptionParser::ParseError
    # An invalid argument can itself be a secret; omit the parser's raw message.
    warn "Benchmark import failed: invalid command-line options. Use --help."
    2
  rescue JSON::ParserError, JSON::GeneratorError
    warn "Benchmark import failed: invalid snapshot JSON or non-finite summary numbers."
    1
  rescue SystemCallError, IOError
    warn "Benchmark import failed: unable to access input/output files or execute psql."
    1
  rescue StandardError
    warn "Benchmark import failed: snapshot validation or summarization failed."
    1
  end
end

exit BenchmarkImport.main if $PROGRAM_NAME == __FILE__