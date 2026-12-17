# A model's constraint groups with their counts, each linking to the group on
# the model's constraints page.
class Studio::Groups < Bridgetown::Component
  def initialize(site:, model:)
    @model = Studio::Data.model(site, model)
  end

  attr_reader :model

  def groups
    Studio::Data.groups(@model)
  end

  def counts
    Studio::Data.counts(@model)
  end

  def url(group = nil)
    base = relative_url(Studio::Data.constraints_url(@model["id"]))
    group ? "#{base}##{Studio::Data.group_anchor(group)}" : base
  end

  def levels(rules)
    Studio::Data::LEVELS.filter_map do |level|
      n = rules.count { |r| r["level"] == level }
      "#{n} #{level}" if n.positive?
    end.join(", ")
  end
end
