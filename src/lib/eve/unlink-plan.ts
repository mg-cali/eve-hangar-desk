export const REVOKE_FAILED_MESSAGE =
  "Could not revoke this character's EVE refresh token. The character is still linked. Try again.";

/** Keep the local row when CCP did not revoke a token we still hold. */
export function planCharacterUnlink(input: { hadToken: boolean; revokeError: unknown }): {
  deleteLocal: boolean;
} {
  if (input.hadToken && input.revokeError) {
    throw new Error(REVOKE_FAILED_MESSAGE);
  }
  return { deleteLocal: true };
}
