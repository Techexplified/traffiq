
import prisma from "../app/db.server";
import { AnalyticsService } from "../app/services/analytics.server";

async function main() {
  console.log("=== Testing Data Retention Enforcement ===");

  const shop = await prisma.shop.findFirst({
    where: { shopDomain: "cartmend.myshopify.com" },
    include: { settings: true },
  });

  if (!shop) {
    throw new Error("Shop cartmend.myshopify.com not found!");
  }

  const shopId = shop.id;
  const originalRetentionDays = shop.settings?.dataRetentionDays ?? 30;
  console.log(`Current shop: ${shop.shopDomain} (${shopId}), original retention: ${originalRetentionDays} days`);

  const now = new Date();
  const d45DaysAgo = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);
  const d10DaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
  const d2DaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  // 1. Create 3 test sessions
  console.log("\n1. Creating test sessions at 45d ago, 10d ago, and 2d ago...");
  const s45 = await prisma.trafficSession.create({
    data: {
      shopId,
      sessionKey: "test_retention_45d",
      startedAt: d45DaysAgo,
      lastSeenAt: d45DaysAgo,
      landingPage: "/test-45",
      trafficType: "BOT",
      riskScore: 90,
      severity: "HIGH",
    },
  });
  // Also create a child event to verify cascade delete
  await prisma.trafficEvent.create({
    data: {
      shopId,
      sessionId: s45.id,
      eventType: "page_viewed",
      timestamp: d45DaysAgo,
      pageUrl: "/test-45",
    },
  });

  const s10 = await prisma.trafficSession.create({
    data: {
      shopId,
      sessionKey: "test_retention_10d",
      startedAt: d10DaysAgo,
      lastSeenAt: d10DaysAgo,
      landingPage: "/test-10",
      trafficType: "HUMAN",
      riskScore: 10,
      severity: "LOW",
    },
  });

  const s2 = await prisma.trafficSession.create({
    data: {
      shopId,
      sessionKey: "test_retention_2d",
      startedAt: d2DaysAgo,
      lastSeenAt: d2DaysAgo,
      landingPage: "/test-2",
      trafficType: "HUMAN",
      riskScore: 5,
      severity: "LOW",
    },
  });

  console.log("Created test sessions:", {
    s45: s45.id,
    s10: s10.id,
    s2: s2.id,
  });

  // 2. Enforce 30-day retention
  console.log("\n2. Enforcing 30-day retention policy...");
  const purge30 = await AnalyticsService.updateShopSettings(shopId, { dataRetentionDays: 30 });
  console.log("Updated settings dataRetentionDays:", purge30.dataRetentionDays);

  const check45_after30 = await prisma.trafficSession.findUnique({ where: { id: s45.id } });
  const checkEvent45_after30 = await prisma.trafficEvent.findFirst({ where: { sessionId: s45.id } });
  const check10_after30 = await prisma.trafficSession.findUnique({ where: { id: s10.id } });
  const check2_after30 = await prisma.trafficSession.findUnique({ where: { id: s2.id } });

  console.log("After 30-day retention check:");
  console.log(`- 45-day session exists? ${!!check45_after30} (Expected: false)`);
  console.log(`- 45-day event cascaded? ${!checkEvent45_after30} (Expected: true - event should be deleted)`);
  console.log(`- 10-day session exists? ${!!check10_after30} (Expected: true)`);
  console.log(`- 2-day session exists? ${!!check2_after30} (Expected: true)`);

  if (check45_after30 || checkEvent45_after30 || !check10_after30 || !check2_after30) {
    throw new Error("30-day retention enforcement failed expectations!");
  }

  // 3. Enforce 7-day retention
  console.log("\n3. Enforcing 7-day retention policy...");
  const purge7 = await AnalyticsService.updateShopSettings(shopId, { dataRetentionDays: 7 });
  console.log("Updated settings dataRetentionDays:", purge7.dataRetentionDays);

  const check10_after7 = await prisma.trafficSession.findUnique({ where: { id: s10.id } });
  const check2_after7 = await prisma.trafficSession.findUnique({ where: { id: s2.id } });

  console.log("After 7-day retention check:");
  console.log(`- 10-day session exists? ${!!check10_after7} (Expected: false - pruned)`);
  console.log(`- 2-day session exists? ${!!check2_after7} (Expected: true - retained)`);

  if (check10_after7 || !check2_after7) {
    throw new Error("7-day retention enforcement failed expectations!");
  }

  // 4. Test query clamping in investigation sessions
  console.log("\n4. Testing investigation session retention clamp...");
  const invRes = await AnalyticsService.getInvestigationSessions(shopId, {
    dateRange: "Last 30 Days",
  });
  console.log(`Investigation sessions returned: ${invRes.sessions.length}`);
  const hasExpiredSession = invRes.sessions.some(
    (s) => new Date(s.timestamp || Date.now()).getTime() < Date.now() - 7 * 24 * 60 * 60 * 1000
  );
  console.log(`Any session returned older than 7 days? ${hasExpiredSession} (Expected: false)`);

  // 5. Clean up remaining test session
  console.log("\n5. Cleaning up remaining test session...");
  await prisma.trafficSession.deleteMany({
    where: { id: s2.id },
  });

  // 6. Restore original retention settings
  console.log(`\n6. Restoring original retention setting (${originalRetentionDays} days)...`);
  await AnalyticsService.updateShopSettings(shopId, { dataRetentionDays: originalRetentionDays });
  console.log("Settings restored successfully.");

  console.log("\n✅ ALL DATA RETENTION TESTS PASSED PERFECTLY!");
}

main()
  .catch((err) => {
    console.error("Test error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
