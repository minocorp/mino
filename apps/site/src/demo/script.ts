import type { Question } from "@mino/proto";

import type { Beat, DemoSession } from "./model";

export const COMPUTERS = [
  { name: "Studio", os: "macOS", address: "100.64.0.2" },
  { name: "devbox", os: "Linux", address: "100.64.0.7" },
  { name: "tower", os: "Windows", address: "100.64.0.9" },
] as const;

const CLAUDE = { agent: "claude", model: "Opus 5.6" } as const;
const CODEX = { agent: "codex", model: "GPT-6.2 Sol" } as const;
const ANTIGRAVITY = { agent: "antigravity", model: "Gemini Neon" } as const;

export const MODELS = [CLAUDE, CODEX, ANTIGRAVITY] as const;

const SIGN_IN_QUESTION: Question = {
  text: "How long should a sign-in last?",
  options: [
    { label: "30 days", description: "People stay signed in on their own devices" },
    { label: "Until the browser closes", description: "Safer on shared computers" },
  ],
  is_multiple: false,
};

const IMAGES_QUESTION: Question = {
  text: "When should I move the old images?",
  options: [
    { label: "All at once, now", description: "About 40 minutes, then the old bucket can go" },
    { label: "When someone opens one", description: "No wait, but both buckets stay for a while" },
  ],
  is_multiple: false,
};

export function firstSessions(): DemoSession[] {
  return [
    {
      ...CLAUDE,
      id: "sign-in",
      title: "Keep people signed in",
      project: "shop",
      computer: "Studio",
      status: "working",
      isUnread: false,
      age: "now",
      workingSince: -21,
      entries: [
        { kind: "message", text: "People get signed out every time they close the app. Fix that." },
        { kind: "step", action: "search", target: "expires", status: "done" },
        { kind: "step", action: "read", target: "src/auth/session.ts", status: "running" },
      ],
    },
    {
      ...CODEX,
      id: "slow-query",
      title: "Find the slow query",
      project: "shop-api",
      computer: "devbox",
      status: "working",
      isUnread: false,
      age: "2m",
      workingSince: -72,
      entries: [
        { kind: "message", text: "The orders page takes two seconds to load. Find out why and fix it." },
        { kind: "step", action: "read", target: "src/orders/list.sql", status: "done" },
        { kind: "step", action: "run", target: "psql -f explain.sql", status: "running" },
      ],
    },
    {
      ...ANTIGRAVITY,
      id: "images",
      title: "Move the images",
      project: "shop",
      computer: "tower",
      status: "working",
      isUnread: false,
      age: "4m",
      workingSince: -148,
      entries: [
        { kind: "message", text: "Move product images to the new bucket. Nothing on the site may break." },
        { kind: "step", action: "read", target: "src/media/upload.ts", status: "done" },
        { kind: "step", action: "run", target: "bun run images:count", status: "running" },
      ],
    },
    {
      ...CLAUDE,
      id: "totals",
      title: "Fix the cart total",
      project: "shop",
      computer: "Studio",
      status: "idle",
      isUnread: false,
      age: "1h",
      workingSince: 0,
      entries: [
        { kind: "message", text: "Some carts are one cent off. Find where we round." },
        { kind: "step", action: "edit", target: "src/cart/total.ts", status: "done", added: 4, removed: 4 },
        { kind: "step", action: "run", target: "bun test cart", status: "done" },
        {
          kind: "text",
          text: "Each line was rounded, then the sum was rounded again. Totals now stay in cents and round once, for tax.",
        },
        { kind: "changes", files: [{ path: "src/cart/total.ts", added: 4, removed: 4 }] },
      ],
    },
  ];
}

export const SLOW_QUERY_REST: Beat[] = [
  { kind: "step", step: { action: "read", target: "migrations/0041_orders.sql" }, seconds: 9 },
  { kind: "step", step: { action: "edit", target: "migrations/0042_orders_index.sql", added: 3, removed: 0 }, seconds: 12 },
  { kind: "step", step: { action: "run", target: "bun run db:migrate" }, seconds: 12 },
  {
    kind: "finish",
    text: "The page read every order to find one customer’s. I added an index on customer and date, and it now loads in 12 ms.",
    files: [{ path: "migrations/0042_orders_index.sql", added: 3, removed: 0 }],
  },
];

export const SIGN_IN_ASK: Beat[] = [{ kind: "ask", question: SIGN_IN_QUESTION }];
export const IMAGES_ASK: Beat[] = [{ kind: "ask", question: IMAGES_QUESTION }];

function afterSignIn(answer: string): Beat[] {
  const replies: Record<string, string> = {
    "30 days": "Sign-ins now last 30 days, and each visit starts the 30 days again. All 14 session tests pass.",
    "Until the browser closes":
      "Sign-ins now survive closing the app and end with the browser. All 14 session tests pass.",
  };
  return [
    { kind: "step", step: { action: "edit", target: "src/auth/session.ts", added: 12, removed: 4 }, seconds: 2.4 },
    { kind: "step", step: { action: "edit", target: "src/auth/session.test.ts", added: 18, removed: 0 }, seconds: 2.2 },
    { kind: "step", step: { action: "run", target: "bun test session" }, seconds: 2.6 },
    {
      kind: "finish",
      text: replies[answer] ?? `I went with your answer: “${answer}”. All 14 session tests pass.`,
      files: [
        { path: "src/auth/session.ts", added: 12, removed: 4 },
        { path: "src/auth/session.test.ts", added: 18, removed: 0 },
      ],
    },
  ];
}

function afterImages(answer: string): Beat[] {
  const replies: Record<string, string> = {
    "All at once, now": "All 8,214 images are in the new bucket and every product page loads them from there.",
    "When someone opens one": "Images now move the first time someone opens them. New uploads go straight to the new bucket.",
  };
  return [
    { kind: "step", step: { action: "edit", target: "src/media/upload.ts", added: 26, removed: 9 }, seconds: 2.4 },
    { kind: "step", step: { action: "run", target: "bun run images:move" }, seconds: 3.4 },
    {
      kind: "finish",
      text: replies[answer] ?? `I went with your answer: “${answer}”. New uploads go to the new bucket.`,
      files: [{ path: "src/media/upload.ts", added: 26, removed: 9 }],
    },
  ];
}

export function afterAnswer(id: string, answer: string): Beat[] {
  return id === "sign-in" ? afterSignIn(answer) : afterImages(answer);
}

export function afterMessage(agentName: string): Beat[] {
  return [
    {
      kind: "finish",
      text: `This page is a demo, so nothing ran. On your computer, ${agentName} would start on this now.`,
    },
  ];
}

export function afterReview(hasMore: boolean): Beat[] {
  const fixed = "Tax now rounds half to even, with the helper finance already uses.";
  return [
    { kind: "step", step: { action: "read", target: "src/lib/money.ts" }, seconds: 1.8 },
    { kind: "step", step: { action: "edit", target: "src/cart/total.ts", added: 2, removed: 1 }, seconds: 2.4 },
    { kind: "step", step: { action: "run", target: "bun test cart" }, seconds: 2.2 },
    {
      kind: "finish",
      text: hasMore ? `${fixed} This page is a demo, so your own comments weren’t worked on.` : fixed,
      files: [{ path: "src/cart/total.ts", added: 5, removed: 4 }],
    },
  ];
}
