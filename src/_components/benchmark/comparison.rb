# frozen_string_literal: true

class Benchmark::Comparison < Bridgetown::Component
  def initialize(problem:, links:, attempts:)
    @problem = problem
    @links = links
    @budgets = problem.fetch("time_limits_seconds").sort
    @scale = problem.dig("scale", "instances")&.first
    @summaries = problem.fetch("summaries").to_h { |row| [row.values_at("solver", "budget"), row] }
    @attempts = attempts.group_by { |row| row.values_at("solver", "time_limit_seconds") }
  end

  def name(id)
    @links.fetch(id).fetch("short") { @links.fetch(id).fetch("name") }
  end

  def order(budget)
    return @scale.fetch("rows").map { |row| row.fetch("solver") } if @scale

    @problem.fetch("solver_orders").fetch(budget.to_s)
  end

  def number(value, digits = 0, unit = "")
    return "—" if value.nil?

    format("%.#{digits}f", value).gsub(/(\d)(?=(\d{3})+(?:\.|$))/, '\1,') + unit
  end

  def scale_reason
    first, second = @scale.fetch("rows").select { |row| row["score"] && !row["excluded"] }
    return "No score qualified." unless first
    return "#{name(first['solver'])} returned the only qualifying score." unless second

    compare(first, second, { "hard_violations" => "hard violations", "soft_cost" => "soft cost" })
  end

  # Follow the published order; compare unrounded values, never formatted strings.
  def reason(budget)
    return scale_reason if @scale

    a, b = order(budget)
    return "#{name(a)} was the only solver tested." unless b

    [budget, *@budgets.select { |t| t < budget }].each do |t|
      x, y = [a, b].map { |s| @summaries.fetch([s, t]).fetch("feasible") }
      next if x == y

      tie = t == budget ? "" : "Coverage ties at #{budget} s. "
      return "#{tie}At #{t} s, #{name(a)} solved #{x} of #{@problem['instances']} within tolerance; #{name(b)} solved #{y}."
    end
    compare(@summaries.fetch([a, budget]), @summaries.fetch([b, budget]),
            { "gap_percent" => "mean gap", "mean_cost" => "mean cost" })
  end

  def compare(first, second, fields)
    a, b = [first, second].map { |r| name(r.fetch("solver")) }
    fields.each do |key, label|
      x, y = [first, second].map { |r| r[key] }
      next if x == y
      return "#{a} has a measured #{label}; #{b} has none." unless y

      unit = key == "gap_percent" ? "%" : ""
      values = [x, y].map { |v| number(v, @scale ? 0 : 2, unit) }
      values = [x, y].map { |v| "#{v}#{unit}" } if values.uniq.one?
      return "#{a} leads #{b} on #{label}: #{values.join(' vs ')}."
    end
    "#{a} and #{b} tie on performance. Solver ID determines display order."
  end
end
