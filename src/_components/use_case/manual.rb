class UseCase::Manual < Bridgetown::Component
  # The Studio manual's chapters in reading order (src/_data/studio_manual.yml).
  #
  # part: :contents is the chapter list on the mini site and the manual's
  # cover, :sidebar the list beside a chapter, :pager its previous/next links.
  BASE = "/use-cases/solverforge-studio/manual/"

  Chapter = Struct.new(:number, :url, :title, :description, keyword_init: true)

  def initialize(site:, part:, current_url: nil)
    @site = site
    @part = part
    @current_url = current_url
  end

  def parts
    @parts ||= begin
      pages = @site.collections.pages.resources.to_h { |page| [page.relative_url, page] }
      number = 0
      @site.data.studio_manual.parts.map do |part|
        chapters = part["chapters"].map do |slug|
          url = "#{BASE}#{slug}/"
          page = pages.fetch(url)
          number += 1
          Chapter.new(number: number, url: url, title: page.data.title, description: page.data.description)
        end
        [part["title"], chapters]
      end
    end
  end

  def chapters
    parts.flat_map(&:last)
  end

  def neighbours
    index = chapters.index { |chapter| chapter.url == @current_url }
    return [nil, chapters.first] unless index

    [index.zero? ? nil : chapters[index - 1], chapters[index + 1]]
  end
end
