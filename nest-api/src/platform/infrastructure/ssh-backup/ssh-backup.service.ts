import { SshBackupConfig } from "@config/ssh-backup.config";
import { errorCode } from "@infrastructure/zeus/error-code";
import { ExternalCalls } from "@infrastructure/zeus/external-calls";
import { EXTERNAL_API } from "@infrastructure/zeus/zeus-names";
import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { SFTPWrapper } from "ssh2";
import { Client } from "ssh2";

@Injectable()
export class SshBackupService implements OnModuleDestroy {
  private readonly logger = new Logger(SshBackupService.name);
  private readonly config: SshBackupConfig;

  constructor(
    private readonly configService: ConfigService,
    private readonly externalCalls: ExternalCalls,
  ) {
    this.config = this.configService.getOrThrow<SshBackupConfig>("sshBackup");
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get backupInvoicesPath(): string {
    return this.config.backupInvoicesPath;
  }

  onModuleDestroy() {
    this.logger.log("SSH backup service destroyed");
  }

  async copyFile(localPath: string, remotePath: string): Promise<void> {
    if (!this.config.enabled) return;

    await this.onServer(async (sftp) => {
      await this.ensureRemoteDir(sftp, remotePath);
      await new Promise<void>((resolve, reject) => {
        sftp.fastPut(localPath, remotePath, {}, (err) => (err ? reject(err) : resolve()));
      });
      this.logger.log(`Backup copy OK: ${remotePath}`);
    });
  }

  async deleteFile(remotePath: string): Promise<void> {
    if (!this.config.enabled) return;

    await this.onServer(async (sftp) => {
      await new Promise<void>((resolve, reject) => {
        sftp.unlink(remotePath, (err) => {
          if (err && String((err as { code?: number | string }).code) === "2") {
            this.logger.warn(`Backup file not found (already deleted?): ${remotePath}`);
            resolve();
            return;
          }
          err ? reject(err) : resolve();
        });
      });
      this.logger.log(`Backup delete OK: ${remotePath}`);
    });
  }

  /**
   * Removes a folder of files and the folder itself (PFA-340: a deleted account's receipts). One
   * level only, like the receipts folders; a folder that does not exist is already removed.
   */
  async deleteDirectory(remoteDir: string): Promise<void> {
    if (!this.config.enabled) return;

    await this.onServer(async (sftp) => {
      const names = await new Promise<string[]>((resolve, reject) => {
        sftp.readdir(remoteDir, (err, list) => {
          if (err && String((err as { code?: number | string }).code) === "2") {
            resolve([]);
            return;
          }
          err ? reject(err) : resolve(list.map((entry) => entry.filename));
        });
      });
      for (const name of names) {
        await new Promise<void>((resolve, reject) => {
          sftp.unlink(`${remoteDir}/${name}`, (err) => (err ? reject(err) : resolve()));
        });
      }
      await new Promise<void>((resolve, reject) => {
        sftp.rmdir(remoteDir, (err) =>
          err && String((err as { code?: number | string }).code) !== "2" ? reject(err) : resolve(),
        );
      });
      this.logger.log(`Backup folder removed: ${remoteDir}`);
    });
  }

  async fileExists(remotePath: string): Promise<boolean> {
    return this.onServer(async (sftp) => {
      return await new Promise<boolean>((resolve) => {
        sftp.stat(remotePath, (err) => resolve(!err));
      });
    });
  }

  /** One visit to the backup server, counted for Zeus as one call (PFA-356). */
  private async onServer<T>(work: (sftp: SFTPWrapper) => Promise<T>): Promise<T> {
    const startedAt = new Date();
    const record = (failure: string | null) =>
      this.externalCalls.record({ api: EXTERNAL_API.receiptsBackup, startedAt, failure });
    try {
      const sftp = await this.connect();
      try {
        const result = await work(sftp);
        record(null);
        return result;
      } finally {
        sftp.end();
      }
    } catch (error) {
      record(failureOf(error));
      throw error;
    }
  }

  private connect(): Promise<SFTPWrapper> {
    return new Promise((resolve, reject) => {
      const conn = new Client();
      conn.on("error", (err) => {
        this.logger.error(`SSH connection error: ${err.message}`);
        reject(err);
      });
      conn.on("ready", () => {
        conn.sftp((err, sftp) => {
          if (err) {
            conn.end();
            reject(err);
            return;
          }
          sftp.on("close", () => conn.end());
          resolve(sftp);
        });
      });
      conn.connect({
        host: this.config.host,
        port: this.config.port,
        username: this.config.username,
        privateKey: this.config.privateKey ?? undefined,
      });
    });
  }

  private async ensureRemoteDir(sftp: SFTPWrapper, filePath: string): Promise<void> {
    const dir = filePath.substring(0, filePath.lastIndexOf("/"));
    await this.mkdirRecursive(sftp, dir);
  }

  private mkdirRecursive(sftp: SFTPWrapper, dir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      sftp.stat(dir, (err) => {
        if (!err) {
          resolve();
          return;
        }
        const parent = dir.substring(0, dir.lastIndexOf("/"));
        this.mkdirRecursive(sftp, parent)
          .then(() => {
            sftp.mkdir(dir, (mkdirErr) => {
              if (mkdirErr && String((mkdirErr as { code?: number | string }).code) !== "4") {
                reject(mkdirErr);
                return;
              }
              resolve();
            });
          })
          .catch(reject);
      });
    });
  }
}

/** SFTP numbers its refusals; the rest are the network's codes. */
function failureOf(error: unknown): string {
  const { code } = error as { code?: unknown };
  return typeof code === "number" ? `SFTP ${code}` : errorCode(error);
}
