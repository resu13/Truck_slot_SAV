export function redactSecureRdvLinks(content: string): string {
  return content.replace(/\/rdv\/[^/?#\s"'<>]+/gi, "/rdv/[jeton-masque]");
}
