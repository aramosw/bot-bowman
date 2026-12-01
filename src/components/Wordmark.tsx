/** Five floats of lane rope: red at the walls, blue, and yellow at the 15 m mark. The logo's ampersand. */
export function RopeAmpersand({ className }: { className?: string }) {
  return (
    <span className={`rope-amp${className ? ` ${className}` : ''}`} aria-hidden="true">
      <span className="rope-amp__float rope-amp__float--red" />
      <span className="rope-amp__float rope-amp__float--blue" />
      <span className="rope-amp__float rope-amp__float--yellow" />
      <span className="rope-amp__float rope-amp__float--blue" />
      <span className="rope-amp__float rope-amp__float--red" />
    </span>
  )
}

/** The Set & Split logo: "set", a short length of lane rope for the ampersand, "split". */
export function Wordmark() {
  return (
    <span className="wordmark">
      <span aria-hidden="true">set</span>
      <RopeAmpersand />
      <span aria-hidden="true">split</span>
      <span className="visually-hidden">Set &amp; Split</span>
    </span>
  )
}
