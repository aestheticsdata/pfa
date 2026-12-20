import { FIELD_LIMITS } from "@config/field-limits";
import { DEMO_LIFETIME_HOURS } from "@contexts/identity/domain/demo-account";
import { IsEmail, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from "class-validator";

/**
 * A demo account's recipient info and lifetime (PFA-337), at creation and on edit. Every field is
 * optional: an empty body creates an account with the default lifetime; null clears a field.
 */
export class DemoAccountFieldsDto {
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.demoLabel)
  label?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.demoLabel)
  recipientName?: string | null;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ["http", "https"] })
  @MaxLength(FIELD_LIMITS.url)
  linkedinUrl?: string | null;

  @IsOptional()
  @IsEmail()
  @MaxLength(FIELD_LIMITS.email)
  contactEmail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.demoNotes)
  notes?: string | null;

  @IsOptional()
  @IsInt()
  @Min(DEMO_LIFETIME_HOURS.min)
  @Max(DEMO_LIFETIME_HOURS.max)
  lifetimeHours?: number;
}
