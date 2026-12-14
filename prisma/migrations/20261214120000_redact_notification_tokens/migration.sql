UPDATE "NotificationLog"
SET "corps" = regexp_replace(
  "corps",
  '(/rdv/)[^/?#[:space:]<>"]+',
  E'\\1[jeton-masque]',
  'gi'
)
WHERE "corps" ~* '/rdv/[^/?#[:space:]<>"]+';
