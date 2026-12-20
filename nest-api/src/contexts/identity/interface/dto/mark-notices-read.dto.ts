import { IsOptional, IsString } from "class-validator";

/** The notices to mark as read (PFA-339): those given, or every unread one when `ids` is omitted. */
export class MarkNoticesReadDto {
  @IsOptional()
  @IsString({ each: true })
  ids?: string[];
}
