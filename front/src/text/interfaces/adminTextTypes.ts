/** What the "copy message" of a generated demo account is made of (PFA-337). */
export interface DemoShareMessage {
  url: string;
  login: string;
  password: string;
  /** The account's lifetime, already written out ("7 j"). */
  duration: string;
}
