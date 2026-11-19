export const colors = {
  purple: "#6A2BB8",
  purpleDark: "#4B1A87",
  ink: "#26104A",
  muted: "#6F6A82",
  line: "#ECE6F4",
  lavender: "#F3EAFB",
  mapBg: "#EDE7FB",
  heroBg: "#2A0F4F",
  green50: "#E8F3EC",
  greenInk: "#17503A",
  white: "#FFFFFF",
};

export function formatNaira(value: number | string, decimals = true) {
  const n = Number(value);
  const d = decimals ? 2 : 0;
  return `₦${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

export function formatQty(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}