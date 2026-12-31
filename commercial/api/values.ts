import { valid } from "./db";
export function integer(v: unknown, min = 0, max = 1000000000) {
  valid(
    typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max,
  );
  return v;
}
export function text(v: unknown) {
  valid(typeof v === "string" && v.trim() && v.length <= 120);
  return v.trim();
}
