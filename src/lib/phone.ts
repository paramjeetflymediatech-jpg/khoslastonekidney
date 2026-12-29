/**
 * Normalizes an Indian mobile number input (supporting optional `+91`, `91`,
 * leading `0`, spaces, and hyphens) to a 10-digit number starting with 6-9,
 * or returns an empty string when invalid.
 */
export function normalizeIndianMobile(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    digits = digits.slice(1);
  }
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}
