import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({
  admit: vi.fn(),
  transcribe: vi.fn(),
  release: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("../../src/lib/opportunities/rateLimit", () => ({
  consumeOpportunityAiLimit: h.admit,
}));
vi.mock("../../src/lib/integrations/telegramDelivery", async (original) => ({
  ...(await original<typeof import("../../src/lib/integrations/telegramDelivery")>()),
  notifyTelegramCaptureResult: h.notify,
}));
vi.mock("../../src/lib/audio/transcribeAudio", async (original) => ({
  ...(await original<typeof import("../../src/lib/audio/transcribeAudio")>()),
  transcribeAudio: h.transcribe,
}));
import { AudioTranscriptionError } from "../../src/lib/audio/transcribeAudio";
import { TelegramApiError } from "../../src/lib/integrations/telegram";
import {
  formatTelegramCaptureFailureMessage,
  processOpportunityCaptureJobs,
} from "../../src/lib/opportunities/captureJobs";
import { OpportunityCaptureError } from "../../src/lib/opportunities/captureService";
import { OpportunityCreateError } from "../../src/lib/opportunities/createOpportunityService";
import { OpportunityInputExtractionError } from "../../src/lib/opportunities/inputExtractionService";
const job = {
  id: "job-1",
  user_id: "owner",
  input_kind: "attachments",
  payload: {
    attachments: [
      {
        path: "owner/job/voice.ogg",
        name: "voice.ogg",
        type: "audio/ogg",
        size: 4,
      },
    ],
  },
  attempt_count: 3,
  max_attempts: 3,
  messaging_event_id: null,
};
const service = (claimedJob: Record<string, unknown> = job) => {
  const chain: any = {
    select: () => chain,
    not: () => chain,
    is: () => chain,
    lte: () => chain,
    order: () => chain,
    eq: () => chain,
    update: vi.fn(() => chain),
    limit: async () => ({ data: [], error: null }),
    then: (resolve: any) => resolve({ data: [], error: null }),
  };
  return {
    from: () => chain,
    rpc: async () => ({ data: [claimedJob], error: null }),
    storage: {
      from: () => ({
        download: async () => ({
          data: new Blob(["test"], { type: "audio/ogg" }),
          error: null,
        }),
      }),
    },
  };
};
beforeEach(() => {
  vi.clearAllMocks();
  h.admit.mockResolvedValue({
    allowed: false,
    status: 429,
    code: "AI_MONTHLY_LIMIT_REACHED",
    message: "Monthly allowance exhausted",
  });
});
describe("Telegram voice cost admission", () => {
  it("does not transcribe an exhausted account", async () => {
    const result = await processOpportunityCaptureJobs({
      serviceClient: service() as any,
    });
    expect(result.failed).toBe(1);
    expect(h.admit).toHaveBeenCalledWith(expect.anything(), "owner");
    expect(h.transcribe).not.toHaveBeenCalled();
  });
  it("releases concurrency capacity if paid transcription fails", async () => {
    h.admit.mockResolvedValue({ allowed: true, release: h.release });
    h.transcribe.mockRejectedValue(new Error("Provider unavailable"));
    await processOpportunityCaptureJobs({ serviceClient: service() as any });
    expect(h.transcribe).toHaveBeenCalledOnce();
    expect(h.release).toHaveBeenCalledOnce();
  });
  it("sends the prominent monthly limit error to Telegram instead of asking for context", async () => {
    await processOpportunityCaptureJobs({
      serviceClient: service({ ...job, attempt_count: 1, messaging_event_id: "evt-1" }) as any,
    });
    expect(h.notify).toHaveBeenCalledWith(expect.objectContaining({
      jobId: "job-1",
      messagingEventId: "evt-1",
      failedMessage: expect.stringContaining("Monthly AI limit reached · Not saved"),
    }));
    expect(h.notify.mock.calls[0][0].failedMessage).not.toContain("more context");
  });
  it("sends a clear burst-limit message when rate limited without allowance copy", async () => {
    h.admit.mockResolvedValue({ allowed: false, retryAfter: 42, unavailable: false });
    await processOpportunityCaptureJobs({
      serviceClient: service({ ...job, attempt_count: 3, messaging_event_id: "evt-2" }) as any,
    });
    expect(h.notify).toHaveBeenCalledWith(expect.objectContaining({
      failedMessage: expect.stringContaining("Capture paused · Not saved"),
    }));
    expect(h.notify.mock.calls[0][0].failedMessage).toContain("Try again in 1 minute.");
  });
});

describe("Telegram capture failure formatting", () => {
  it("formats quota, capacity, auth, file, link, and audio failures clearly", () => {
    expect(formatTelegramCaptureFailureMessage(
      new OpportunityInputExtractionError("Used up", 429, "AI_MONTHLY_LIMIT_REACHED"),
    )).toContain("Monthly AI limit reached · Not saved");
    expect(formatTelegramCaptureFailureMessage(
      new OpportunityCreateError("Full", 409, "SAVED_CAPACITY_REACHED"),
    )).toContain("Saved limit reached (100/100) · Not saved");
    expect(formatTelegramCaptureFailureMessage(
      new OpportunityInputExtractionError("Sign in", 401, "CAPTURE_AUTH_REQUIRED"),
    )).toContain("Sign-in required · Not saved");
    expect(formatTelegramCaptureFailureMessage(
      new TelegramApiError("Telegram file is larger than 20 MB.", 413, "TELEGRAM_FILE_TOO_LARGE"),
    )).toContain("File too large · Not saved");
    expect(formatTelegramCaptureFailureMessage(
      new OpportunityInputExtractionError("Unsupported attachment: scan.heic.", 415, "UNSUPPORTED_ATTACHMENT"),
    )).toContain("Unsupported file type · Not saved");
    expect(formatTelegramCaptureFailureMessage(
      new OpportunityCaptureError("Enter a valid HTTP or HTTPS URL", 400, "INVALID_URL"),
    )).toContain("Invalid link · Not saved");
    expect(formatTelegramCaptureFailureMessage(
      new AudioTranscriptionError("The voice note did not contain recognisable speech.", 422),
    )).toContain("Could not hear speech · Not saved");
  });

  it("does not leak raw internal error text into Telegram", () => {
    const providerFailure = formatTelegramCaptureFailureMessage(
      new AudioTranscriptionError("OpenAI internal secret trace", 502),
    );
    expect(providerFailure).toContain("Voice note failed · Not saved");
    expect(providerFailure).not.toContain("secret trace");

    const unexpectedFailure = formatTelegramCaptureFailureMessage(
      new Error("Postgres column foo does not exist"),
    );
    expect(unexpectedFailure).toContain("Capture failed · Not saved");
    expect(unexpectedFailure).not.toContain("Postgres");
  });
});
