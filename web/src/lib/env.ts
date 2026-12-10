import "server-only";
import { z } from "zod";

// Server environment, validated once. Secrets never use the NEXT_PUBLIC_ prefix,
// so Next.js never puts them in a browser bundle.
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  APP_URL: z.url().default("http://localhost:3000"),
  // Local development: the Supabase stack's test inbox. Its port is picked by `supabase start`, so
  // copy it from `supabase status`. When set, mail goes to Mailpit's HTTP API instead of SMTP.
  MAILPIT_URL: z
    .url()
    .refine((u) => ["127.0.0.1", "localhost"].includes(new URL(u).hostname), { message: "MAILPIT_URL must be a local address" })
    .optional(),
  SMTP_HOST: z.string().default("127.0.0.1"),
  SMTP_PORT: z.coerce.number().int().default(54325),
  MAIL_FROM: z.string().default("Dwellvia dues <dues@dwellvia.test>"),
  // Stripe: test mode only for the MVP. Empty means payments run through the local test gateway.
  STRIPE_SECRET_KEY: z
    .string()
    .refine((k) => k === "" || k.startsWith("sk_test_") || k.startsWith("rk_test_"), {
      message: "Only Stripe test-mode keys are allowed in this build",
    })
    .default(""),
  STRIPE_WEBHOOK_SECRET: z.string().default(""),
  CRON_SECRET: z.string().min(16).optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid server environment: ${z.prettifyError(parsed.error)}`);
    }
    cached = parsed.data;
  }
  return cached;
}
