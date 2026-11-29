import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { emailOTP } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendOtpEmail, smtpHealth } from "@/lib/mailer";
import { getValkey } from "@/lib/valkey";
import { allowOtpSendForEmail } from "@/lib/otp-throttle";
import { isBootstrapAdmin } from "@/lib/roles";

/** OAuth providers are enabled only once their credentials are configured. */
export function enabledSocialProviders() {
  return {
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  };
}

const providers = enabledSocialProviders();

const csv = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
// Where the real client IP comes from (rate limits are per IP). The default, a single-value
// X-Forwarded-For, is right behind Coolify's proxy. Behind Cloudflare set
// CLIENT_IP_HEADERS=cf-connecting-ip; behind a chain of proxies list them in TRUSTED_PROXIES.
const clientIpHeaders = csv(process.env.CLIENT_IP_HEADERS).map((h) => h.toLowerCase());
const trustedProxies = csv(process.env.TRUSTED_PROXIES);
const valkey = getValkey();

const secondaryStorage: BetterAuthOptions["secondaryStorage"] = valkey
  ? {
      get: async (key) => await valkey.get(key),
      getAndDelete: async (key) => await valkey.getdel(key),
      // INCR + EXPIRE-on-create in one atomic script, as Better Auth's rate limiter requires.
      increment: async (key, ttl) =>
        Number(
          await valkey.eval(
            "local v = redis.call('INCR', KEYS[1]); if v == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return v",
            1,
            key,
            ttl,
          ),
        ),
      set: async (key, value, ttl) => {
        if (ttl) await valkey.set(key, value, "EX", ttl);
        else await valkey.set(key, value);
      },
      delete: async (key) => {
        await valkey.del(key);
      },
    }
  : undefined;

export const auth = betterAuth({
  appName: "YRC Hackathon 2027",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,

  database: drizzleAdapter(db, { provider: "pg", schema }),
  secondaryStorage,

  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "PARTICIPANT", input: false },
      githubUsername: { type: "string", required: false, input: true },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          if (isBootstrapAdmin(newUser.email)) {
            return { data: { ...newUser, role: "ADMIN" } };
          }
          return { data: newUser };
        },
      },
    },
  },

  account: {
    encryptOAuthTokens: true,
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github"],
      allowDifferentEmails: false,
    },
  },

  socialProviders: {
    ...(providers.google && {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        scope: ["openid", "email", "profile"],
      },
    }),
    ...(providers.github && {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID!,
        clientSecret: process.env.GITHUB_CLIENT_SECRET!,
        scope: ["read:user", "user:email"],
        mapProfileToUser: (profile: { login: string }) => ({ githubUsername: profile.login }),
      },
    }),
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // Sessions live in PostgreSQL even when Valkey is used as a cache (data-sovereignty invariant).
    storeSessionInDatabase: true,
    // Short, so a role change made on the admin People page applies within a minute.
    cookieCache: { enabled: true, maxAge: 60 },
  },

  advanced: {
    ipAddress: {
      ...(clientIpHeaders.length > 0 && { ipAddressHeaders: clientIpHeaders }),
      ...(trustedProxies.length > 0 && { trustedProxies }),
    },
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    // Better Auth's built-in limits are 3 code emails a minute and 3 sign-ins per 10 s per IP.
    // A whole hostel or campus shares one public IP, so that would make students queue behind
    // each other. Codes stay safe: each one dies after 5 wrong tries, and code emails are
    // also limited per address (see hooks below).
    customRules: {
      "/email-otp/send-verification-otp": { window: 60, max: 15 },
      "/sign-in/*": { window: 60, max: 30 },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/email-otp/send-verification-otp") return;
      // Better Auth answers "sent" even if the email then fails, so check delivery works first.
      const mail = await smtpHealth();
      if (!mail.ok) {
        console.error(`[auth] refusing sign-in code: ${mail.detail}`);
        throw new APIError("SERVICE_UNAVAILABLE", {
          message: "We can't send sign-in emails right now. Please try again in a few minutes, or contact the organisers.",
        });
      }
      const email = typeof ctx.body?.email === "string" ? ctx.body.email : "";
      if (email && !(await allowOtpSendForEmail(email))) {
        throw new APIError("TOO_MANY_REQUESTS", {
          message: "Too many sign-in codes requested for this email. Please wait 15 minutes and try again.",
        });
      }
    }),
  },

  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 5,
      async sendVerificationOTP({ email, otp, type }) {
        await sendOtpEmail({ email, otp, type });
      },
    }),
    // Must remain last so Server Actions can set cookies.
    nextCookies(),
  ],
});

export type Auth = typeof auth;
export type Session = typeof auth.$Infer.Session;
