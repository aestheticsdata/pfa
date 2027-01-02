import { LOG_LEVELS, NODE_ENV } from "@config/env";
import { plainToInstance } from "class-transformer";
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsPort,
  IsString,
  IsUrl,
  Matches,
  MinLength,
  ValidateIf,
  validateSync,
} from "class-validator";

const BOOLEAN_STRINGS = ["true", "false"];

/** Required in production — the backups and the receipts' storage only run there. */
const inProductionOrSet = (name: keyof EnvironmentVariables) => (vars: EnvironmentVariables) =>
  vars.NODE_ENV === NODE_ENV.production || vars[name] !== undefined;

/** The mail app's settings (PFA-351). */
const MAIL_SETTINGS = [
  "POSTWELL_URL",
  "POSTWELL_API_KEY",
  "POSTWELL_SMTP_HOST",
  "POSTWELL_SMTP_PORT",
  "POSTWELL_SMTP_LOGIN",
  "POSTWELL_SMTP_PASSWORD",
  "MAIL_FROM",
] as const;

/** All of them or none, an empty one counting as missing. */
const withMail = (vars: EnvironmentVariables) => MAIL_SETTINGS.some((name) => Boolean(vars[name]));
const mailMessage = (rule: string) => ({
  message: `$property must be ${rule}: the POSTWELL_* settings and MAIL_FROM are set all together or not at all`,
});

/** The owner's registry of accounts (PFA-358): both or none, an empty one counting as missing. */
const withKeepsake = (vars: EnvironmentVariables) => Boolean(vars.KEEPSAKE_URL || vars.KEEPSAKE_KEY);
const keepsakeMessage = (rule: string) => ({
  message: `$property must be ${rule}: KEEPSAKE_URL and KEEPSAKE_KEY are set together or not at all`,
});

/**
 * Every variable the API reads (PFA-264), checked when the app starts. Read them through
 * `env` (`@config/env`), never `process.env`. `.env.example` documents each one.
 */
class EnvironmentVariables {
  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  @IsNumberString()
  PORT!: string;

  /** PFA-312: the most processes the load may bring up; unset or 1 = one plain process. */
  @IsOptional()
  @Matches(/^[1-9][0-9]*$/, { message: "PFA_API_MAX_WORKERS must be a whole number, 1 or more" })
  PFA_API_MAX_WORKERS?: string;

  @Matches(/^(mysql|mariadb):\/\/.+/, { message: "DATABASE_URL must be a mysql:// or mariadb:// URL" })
  DATABASE_URL!: string;

  @IsString()
  @MinLength(16)
  SESSION_SECRET!: string;

  @IsOptional()
  @Matches(/^rediss?:\/\/.+/, { message: "REDIS_URL must be a redis:// URL" })
  REDIS_URL?: string;

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  FRONTEND_URL?: string;

  @IsOptional()
  @IsIn(BOOLEAN_STRINGS)
  COOKIE_SECURE?: string;

  @IsOptional()
  @IsIn(LOG_LEVELS)
  LOG_LEVEL?: string;

  @ValidateIf(inProductionOrSet("PFA_INVOICES_IMAGES_PATH"))
  @IsNotEmpty()
  PFA_INVOICES_IMAGES_PATH?: string;

  @IsOptional()
  @IsIn(BOOLEAN_STRINGS)
  SIGNUPS_ENABLED?: string;

  /** May be empty: no bot address allowed. */
  @IsOptional()
  @IsString()
  SYNTHETIC_ALLOWED_IPS?: string;

  /** Unset: the bot back-office route answers 404. */
  @IsOptional()
  @MinLength(32)
  SYNTHETIC_ADMIN_TOKEN?: string;

  /** Unset: no account is admin, every /admin route answers 403. */
  @IsOptional()
  @IsEmail()
  ADMIN_EMAIL?: string;

  @ValidateIf(inProductionOrSet("PFA_BACKUP_SERVER_IP"))
  @IsNotEmpty()
  PFA_BACKUP_SERVER_IP?: string;

  @ValidateIf(inProductionOrSet("DEBIAN_OVH_VPS_SSH_USER"))
  @IsNotEmpty()
  DEBIAN_OVH_VPS_SSH_USER?: string;

  @ValidateIf(inProductionOrSet("DEBIAN_OVH_VPS_SSH_KEY_PATH"))
  @IsNotEmpty()
  DEBIAN_OVH_VPS_SSH_KEY_PATH?: string;

  @ValidateIf(inProductionOrSet("PFA_BACKUP_INVOICES_SERVER_PATH"))
  @IsNotEmpty()
  PFA_BACKUP_INVOICES_SERVER_PATH?: string;

  /** Reports to Zeus (COS-422, PFA-356): without the address or the token, a silent no-op; the name defaults to pfa. */
  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true })
  ZEUS_INGEST_URL?: string;

  @IsOptional()
  @IsString()
  ZEUS_INGEST_TOKEN?: string;

  @IsOptional()
  @IsString()
  ZEUS_APP_NAME?: string;

  /** The demo accounts' mailboxes (PFA-351): all seven or none; unset = no mailbox, nor a word about one. */
  @ValidateIf(withMail)
  @IsUrl({ protocols: ["http", "https"], require_tld: false, require_protocol: true }, mailMessage("an http(s) URL"))
  POSTWELL_URL?: string;

  @ValidateIf(withMail)
  @IsNotEmpty(mailMessage("set"))
  POSTWELL_API_KEY?: string;

  @ValidateIf(withMail)
  @IsNotEmpty(mailMessage("set"))
  POSTWELL_SMTP_HOST?: string;

  @ValidateIf(withMail)
  @IsPort(mailMessage("a port number"))
  POSTWELL_SMTP_PORT?: string;

  @ValidateIf(withMail)
  @IsNotEmpty(mailMessage("set"))
  POSTWELL_SMTP_LOGIN?: string;

  @ValidateIf(withMail)
  @IsNotEmpty(mailMessage("set"))
  POSTWELL_SMTP_PASSWORD?: string;

  @ValidateIf(withMail)
  @IsEmail({}, mailMessage("an email address"))
  MAIL_FROM?: string;

  /** Keepsake, told about the demo accounts (PFA-358); unset = nobody is told. */
  @ValidateIf(withKeepsake)
  @IsUrl(
    { protocols: ["http", "https"], require_tld: false, require_protocol: true },
    keepsakeMessage("an http(s) URL"),
  )
  KEEPSAKE_URL?: string;

  @ValidateIf(withKeepsake)
  @IsNotEmpty(keepsakeMessage("set"))
  KEEPSAKE_KEY?: string;
}

/** Stops the start-up on the first look at the environment, naming every variable at fault. */
export function validate(config: Record<string, unknown>): Record<string, unknown> {
  const vars = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(vars, { skipMissingProperties: false });

  if (errors.length > 0) {
    const lines = errors.map((error) => `  ${error.property}: ${Object.values(error.constraints ?? {}).join("; ")}`);
    throw new Error(`Invalid environment:\n${lines.join("\n")}`);
  }
  return config;
}
