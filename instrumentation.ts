/** Runs once when the server starts: picks up videos left unfinished by a restart, and begins the daily backups, monthly card payments, and the check for files nobody pays for. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startJobs } = await import("./lib/jobs");
    const { startBackups } = await import("./lib/backup");
    const { startCards } = await import("./lib/cards");
    const { startCleanup } = await import("./lib/cleanup");
    startJobs();
    startBackups();
    startCards();
    startCleanup();
  }
}