export function initializeBenchmarkAttempts() {
  document.querySelectorAll(".benchmark-attempts").forEach((panel) => {
    const inputs = panel.querySelector(".benchmark-attempts__filters")
    const rows = panel.querySelectorAll("tbody tr")
    inputs.addEventListener("input", () => {
      const value = (name) => inputs.querySelector(`[name="${name}"]`).value
      const instance = value("instance").trim().toLowerCase()
      const solver = value("solver")
      const budget = value("budget")
      const timing = value("timing")
      let count = 0
      for (const row of rows) {
        row.hidden = Boolean(
          (solver && row.cells[1].textContent !== solver) ||
          (budget && row.cells[2].textContent !== `${budget} s`) ||
          (timing && row.dataset.timing !== timing) ||
          !row.cells[0].textContent.toLowerCase().includes(instance)
        )
        if (!row.hidden) count++
      }
      inputs.querySelector("output").textContent = `${count} of ${rows.length} attempts`
    })
  })
}
