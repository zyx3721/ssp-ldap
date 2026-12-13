/** 按字符去重，保留首次出现的顺序；按码点处理，避免拆开 emoji 等代理对。 */
export function uniqueChars(value: string): string {
  return Array.from(new Set(Array.from(value))).join("");
}

/** 用于规则提示中的字符集合展示，过长时截断。 */
export function formatCharList(value: string, limit = 12): string {
  const chars = Array.from(uniqueChars(value));
  return chars.length > limit ? `${chars.slice(0, limit).join("")}…` : chars.join("");
}