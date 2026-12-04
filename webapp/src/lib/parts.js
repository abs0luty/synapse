const PALETTE = ["#1d4e89", "#0b6b5f", "#a86417", "#6d4c9a", "#a33b4e", "#2f7d8c"];

export function colorForPart(part, index) {
  const role = String(part.role || "").toLowerCase();
  const name = String(part.name || "").toLowerCase();
  if (name === "backbone" || role.includes("origin")) return "#8a969c";
  if (role.includes("sensor")) return "#1d4e89";
  if (role.includes("reporter") || role.includes("output")) return "#a86417";
  if (
    role.includes("sum") ||
    role.includes("subtract") ||
    role.includes("multiply") ||
    role.includes("divide") ||
    role.includes("ratio") ||
    role.includes("gain")
  ) {
    return "#0b6b5f";
  }
  if (
    role.includes("hill") ||
    role.includes("band") ||
    role.includes("log") ||
    role.includes("power") ||
    role.includes("exp")
  ) {
    return "#6d4c9a";
  }
  if (role.includes("nor") || role.includes("not")) return "#1f6b4f";
  return PALETTE[index % PALETTE.length];
}
