import { AdminNotificationsController } from "@contexts/identity/interface/admin-notifications.controller";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { AdminDemoImagesController } from "@contexts/receipt-reading/interface/admin-demo-images.controller";
import { GUARDS_METADATA } from "@nestjs/common/constants";

const guardsOf = (target: object): unknown[] => Reflect.getMetadata(GUARDS_METADATA, target) ?? [];

/** PFA-339 — the activity, the notices and the images: no session is 401, any non-admin 403. */
describe("admin activity routes", () => {
  it("put the notices behind the session and the admin guard, and marking read behind CSRF", () => {
    expect(guardsOf(AdminNotificationsController)).toEqual([SessionAuthGuard, AdminGuard]);
    expect(guardsOf(AdminNotificationsController.prototype.markRead)).toEqual([CsrfGuard]);
  });

  it("put the demo images behind the session and the admin guard", () => {
    expect(guardsOf(AdminDemoImagesController)).toEqual([SessionAuthGuard, AdminGuard]);
  });
});
