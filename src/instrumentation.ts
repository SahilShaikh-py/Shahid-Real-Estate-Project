export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.NEXT_PHASE === "phase-production-build"
  )
    return;
  const global = globalThis as typeof globalThis & {
    estateflowWorker?: ReturnType<typeof setInterval>;
    estateflowTicks?: number;
  };
  if (global.estateflowWorker) return;
  let running = false;
  global.estateflowWorker = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const { runFollowups } = await import("@/lib/automation");
      await runFollowups();
      // Business workflows are heavier, so run them every 10th tick (about every 10 minutes).
      global.estateflowTicks = (global.estateflowTicks || 0) + 1;
      if (global.estateflowTicks % 10 === 1) {
        const { runWorkflows } = await import("@/lib/workflow");
        await runWorkflows();
      }
    } catch {
      console.warn(
        "EstateFlow: follow-up worker will retry on its next interval.",
      );
    } finally {
      running = false;
    }
  }, 60000);
  global.estateflowWorker.unref?.();
}
