import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { AppConfig } from "@config/app.config";
import { AccountFiles } from "@contexts/identity/domain/ports/account-files";
import { SshBackupService } from "@infrastructure/ssh-backup/ssh-backup.service";
import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/** A user id is a UUID: anything else could name a folder outside the account's own. */
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Receipt images live in `<invoicesPath>/<userId>/`, mirrored on the backup under the same name
 * (`LocalReceiptFileStore`). Deleting an account removes both folders. The rows are already gone
 * when this runs, so a backup that cannot be reached is logged, not raised: the copies are
 * orphans nobody can open, and the next deletion of that folder would find nothing to do.
 */
@Injectable()
export class LocalAccountFiles extends AccountFiles {
  private readonly logger = new Logger(LocalAccountFiles.name);

  constructor(
    private readonly config: ConfigService,
    private readonly sshBackup: SshBackupService,
  ) {
    super();
  }

  async removeAll(userId: string): Promise<void> {
    if (!USER_ID.test(userId)) throw new Error(`Refusing to remove files of ${userId}: not a user id`);
    const invoicesPath = this.config.getOrThrow<AppConfig>("app").invoicesPath;
    await rm(resolve(invoicesPath, userId), { recursive: true, force: true });
    await this.sshBackup.deleteDirectory(`${this.sshBackup.backupInvoicesPath}${userId}`).catch((error: Error) => {
      this.logger.error(`Backup folder of ${userId} not removed: ${error.message}`);
    });
  }
}
