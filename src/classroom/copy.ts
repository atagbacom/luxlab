// navigator.clipboard n'existe pas en http sur un réseau local.
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
