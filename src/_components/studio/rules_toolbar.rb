# The search over one model's constraints, above its constraints page. The
# page reads in full without JavaScript; studio.js folds each constraint
# under its name and filters them with the Studio's own fuzzy match.
class Studio::RulesToolbar < Bridgetown::Component
  def initialize(site:, model:)
    @model = Studio::Data.model(site, model)
  end

  attr_reader :model

  def counts
    Studio::Data.counts(@model)
  end

  def levels
    Studio::Data::LEVELS
  end
end
