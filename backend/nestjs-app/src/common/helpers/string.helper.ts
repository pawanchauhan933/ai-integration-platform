
/**
 * Checks whether a string is empty or contains only whitespace.
 */
export function isEmpty(value: string | null | undefined): boolean {
  return !value || value.trim().length === 0;
}

/**
 * Capitalizes the first character of a string.
 */
export function capitalize(value: string): string {
  if (isEmpty(value)) {
    return '';
  }

  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Converts a string into lowercase.
 */
export function toLowerCase(value: string): string {
  return value.toLowerCase();
}

/**
 * Removes leading and trailing whitespace.
 */
export function trimString(value: string): string {
  return value.trim();
}
