/** Mail settings for a server on this machine (PFA-351); returns what puts the environment back. */
export function setMailSettings(settings: { url?: string; smtpPort?: number }): () => void {
  const values: Record<string, string> = {
    POSTWELL_URL: settings.url ?? "http://127.0.0.1:1",
    POSTWELL_API_KEY: "test-key",
    POSTWELL_SMTP_HOST: "127.0.0.1",
    POSTWELL_SMTP_PORT: String(settings.smtpPort ?? 1),
    POSTWELL_SMTP_LOGIN: "test-login",
    POSTWELL_SMTP_PASSWORD: "test-password",
    MAIL_FROM: "demo@pfa.test",
    FRONTEND_URL: "https://pfa.test",
  };
  const before = Object.keys(values).map((name) => [name, process.env[name]] as const);
  Object.assign(process.env, values);
  return () => {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}
