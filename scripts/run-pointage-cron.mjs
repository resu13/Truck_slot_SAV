const appUrl = process.env.NEXT_PUBLIC_APP_URL;
const cronSecret = process.env.CRON_SECRET;

if (!appUrl || !cronSecret) {
  throw new Error("NEXT_PUBLIC_APP_URL et CRON_SECRET sont requis pour vérifier les pointages.");
}

const response = await fetch(new URL("/api/sav/pointage/cron", appUrl), {
  method: "POST",
  headers: { Authorization: `Bearer ${cronSecret}` },
});
const responseBody = await response.text();

if (!response.ok) {
  throw new Error(`Le cron de pointage a échoué (${response.status}): ${responseBody}`);
}

console.log(`Résultat du cron de pointage: ${responseBody}`);
