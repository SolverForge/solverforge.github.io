# The four stock models with their constraint counts, linking each model page.
class Studio::Models < Bridgetown::Component

  def initialize(site:)
    @site = site
  end

  def site
    @site
  end

  def rows
    Studio::Data.models(@site)
  end

  def counts(model)
    Studio::Data.counts(model)
  end

  def groups(model)
    Studio::Data.groups(model).size
  end
end
