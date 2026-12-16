export function pointageColor(elapsed: number, estimate: number): "green" | "orange" | "red" {
  const ratio = estimate > 0 ? elapsed / estimate : 0;
  return ratio <= 0.8 ? "green" : ratio <= 1 ? "orange" : "red";
}
