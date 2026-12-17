function initializeComparison(section) {
  const controls = section.querySelector(".controls")
  const choices = controls.querySelector(".choose")
  const toggles = [...choices.querySelectorAll("input")]
  const outcome = controls.querySelector("select")
  const reset = controls.querySelector(".clear")
  const budgets = section.querySelectorAll("[data-seconds]")
  const panels = section.querySelectorAll("[data-comparison]")
  let budget = budgets[0].dataset.seconds

  function update() {
    const selected = new Set(
      toggles.filter((input) => input.checked).map((input) => input.value),
    )
    const filtered = selected.size !== toggles.length || outcome.value !== "all"
    for (const button of budgets)
      button.setAttribute("aria-pressed", button.dataset.seconds === budget)
    for (const panel of panels) {
      panel.hidden = panel.dataset.comparison !== budget
      if (panel.hidden) continue
      let count = 0
      for (const row of panel.querySelectorAll("[data-id]")) {
        const { id, full, flags, kills, late } = row.dataset
        const matches = {
          all: true,
          full: full === "true",
          miss: full === "false",
          flag: +flags > 0,
          clean: +flags === 0,
          kill: +kills > 0,
          late: +late > 0,
        }
        row.hidden = !selected.has(id) || !matches[outcome.value]
        if (!row.hidden) count++
      }
      panel.querySelector(".head").hidden = !count
      panel.querySelector(".reason").hidden = filtered
      const note = panel.querySelector(".filtered")
      note.hidden = !filtered
      note.textContent = count
        ? "Filters only hide rows. Published ranks, samples and charts stay unchanged."
        : "No solvers match. Change the outcome or reset filters."
      controls.querySelector("output").textContent =
        `${count} of ${toggles.length} solvers · ${budget} s`
    }
    reset.disabled = !filtered
    choices.querySelector("summary").textContent =
      `Solvers · ${selected.size}/${toggles.length}`
  }
  controls.addEventListener("change", update)
  reset.addEventListener("click", () => {
    for (const input of toggles) input.checked = true
    outcome.value = "all"
    choices.open = false
    update()
    choices.querySelector("summary").focus()
  })
  choices.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      choices.open = false
      choices.querySelector("summary").focus()
    }
  })
  document.addEventListener("click", (event) => {
    if (!choices.contains(event.target)) choices.open = false
  })
  for (const button of budgets)
    button.addEventListener("click", () => {
      budget = button.dataset.seconds
      update()
      const select = section.querySelector('[name="budget"]')
      select.value = budget
      select.dispatchEvent(new Event("input", { bubbles: true }))
    })
  update()
  controls.hidden = false
  section.querySelector(".switch").hidden = false
}

export function initializeBenchmarks() {
  const picker = document.querySelector(".benchmark-picker")
  const sections = [...document.querySelectorAll(".benchmark-problem")]
  if (!picker || !sections.length) return
  const buttons = picker.querySelectorAll("button")
  const mobile = picker.querySelector("select")
  function selectProblem(id) {
    mobile.value = id
    for (const section of sections) section.hidden = section.id !== id
    for (const button of buttons)
      button.setAttribute(
        "aria-pressed",
        button.getAttribute("aria-controls") === id,
      )
  }
  function fromHash() {
    selectProblem(
      (
        sections.find((section) => section.id === location.hash.slice(1)) ||
        sections[0]
      ).id,
    )
  }
  function choose(id) {
    selectProblem(id)
    history.replaceState(history.state, "", `#${id}`)
  }
  for (const button of buttons)
    button.addEventListener("click", () =>
      choose(button.getAttribute("aria-controls")),
    )
  mobile.addEventListener("change", () => choose(mobile.value))
  window.addEventListener("hashchange", fromHash)
  sections.forEach(initializeComparison)
  fromHash()
  picker.hidden = false

  document.querySelectorAll(".benchmark-attempts").forEach((panel) => {
    const inputs = panel.querySelector(".benchmark-attempts__filters")
    const rows = panel.querySelectorAll("tbody tr")
    inputs.addEventListener("input", () => {
      const value = (name) => inputs.querySelector(`[name="${name}"]`).value
      const instance = value("instance").trim().toLowerCase()
      const solver = value("solver")
      const budget = value("budget")
      const timing = value("timing")
      const outcome = value("outcome")
      let count = 0
      for (const row of rows) {
        row.hidden = Boolean(
          (solver && row.cells[1].textContent !== solver) ||
          (budget && row.cells[2].textContent !== `${budget} s`) ||
          (outcome && !row.dataset.outcomes.split(" ").includes(outcome)) ||
          (timing && row.dataset.timing !== timing) ||
          !row.cells[0].textContent.toLowerCase().includes(instance),
        )
        if (!row.hidden) count++
      }
      inputs.querySelector("output").textContent =
        `${count} of ${rows.length} attempts`
    })
  })
}
