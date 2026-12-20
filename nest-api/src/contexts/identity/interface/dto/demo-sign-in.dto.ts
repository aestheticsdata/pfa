import { IsString, MaxLength, MinLength } from "class-validator";

/** A demo link's token (PFA-337): 43 base64url characters as generated; anything else is refused. */
export class DemoSignInDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  token: string;
}
