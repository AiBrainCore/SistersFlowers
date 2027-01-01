/** Do not advertise a new SHA until the matching build is serving traffic. */
export function activeReleaseSha(
  buildId: string | null,
  builtBuildId: string | null,
  builtSha: string | null,
): string | null {
  const sha = builtSha?.trim();
  if (!buildId || buildId !== builtBuildId?.trim()) return null;
  return sha && /^[a-f0-9]{40}$/.test(sha) ? sha : null;
}
