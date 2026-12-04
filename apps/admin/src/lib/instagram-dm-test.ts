import { findTestConversation, getConversationMessages, limitInstagramMessage, sendInstagramDm } from "@/lib/instagram-dm-meta";
import { generateGeminiReply } from "@/lib/instagram-gemini";
import { readLocalDmSettings } from "@/lib/instagram-dm-local-settings";
import { formatDmInstructions, hasDmInstructions } from "@/lib/instagram-dm-settings";
import type { DmPreviewMessage } from "@/lib/instagram-dm-preview";
import {
  acquireConversationLock,
  claimMessages,
  getActiveTestRun,
  releaseConversationLock,
  setMessageStatus,
  setTestRunConversation,
  stopTestRun,
} from "@/lib/instagram-dm-test-store";

type CheckResult =
  | { status: "stopped" | "waiting" | "busy" }
  | { status: "sent"; received: string[]; reply: string }
  | { status: "retrying" | "attention"; error: string };

export async function checkInstagramDmTest(token: string, geminiKey: string, model: string): Promise<CheckResult> {
  let run = getActiveTestRun();
  if (!run) return { status: "stopped" };

  if (!run.conversationId) {
    const runId = run.id;
    const conversation = await findTestConversation(token, run.username);
    if (!conversation) return { status: "waiting" };
    setTestRunConversation(runId, conversation);
    run = getActiveTestRun();
    if (!run || run.id !== runId || !run.conversationId) return { status: "stopped" };
  }

  const owner = acquireConversationLock(run.conversationId);
  if (!owner) return { status: "busy" };

  let claimed: string[] = [];
  let sending = false;
  try {
    const messages = (await getConversationMessages(token, run.conversationId))
      .filter((message) => message.id && message.from?.id && Number.isFinite(Date.parse(message.created_time)))
      .reverse()
      .sort((first, second) => Date.parse(first.created_time) - Date.parse(second.created_time));
    const lastOutbound = messages.findLastIndex((message) => message.from?.id === run.accountId);
    const received = messages.slice(lastOutbound + 1).filter((message) =>
      message.from?.id === run.participantId &&
      typeof message.message === "string" && !!message.message.trim() &&
      Date.parse(message.created_time) >= Math.floor(run.startedAt / 1000) * 1000 &&
      Date.now() - Date.parse(message.created_time) < 24 * 60 * 60 * 1000,
    );
    if (!received.length) return { status: "waiting" };

    if (lastOutbound < 0) {
      stopTestRun(run.id);
      return { status: "attention", error: "맘픽이 먼저 보낸 DM을 확인하지 못했어요. 인스타그램에서 제안 DM을 보낸 뒤 다시 시작해 주세요." };
    }

    const claim = claimMessages(run.conversationId, received.map((message) => message.id));
    claimed = claim.claimed;
    if (claim.needsReview) {
      if (claimed.length) setMessageStatus(claimed, "pending");
      stopTestRun(run.id);
      return { status: "attention", error: "이전 답장의 전송 결과를 확인해 주세요. 인스타그램에서 확인한 뒤 다시 시험할 수 있어요." };
    }
    if (!claimed.length) return { status: "waiting" };

    const history: DmPreviewMessage[] = [];
    for (const message of messages) {
      if (!message.message?.trim()) continue;
      if (message.from?.id === run.accountId) history.push({ role: "assistant", content: message.message });
      if (message.from?.id === run.participantId) history.push({ role: "user", content: message.message });
    }
    const settings = readLocalDmSettings();
    const reply = limitInstagramMessage(await generateGeminiReply(history, geminiKey, settings?.model ?? model, settings && hasDmInstructions(settings) ? formatDmInstructions(settings) : undefined));
    if (!reply) throw new Error("empty_reply");

    if (getActiveTestRun()?.id !== run.id) {
      setMessageStatus(claimed, "pending");
      return { status: "stopped" };
    }
    const latestMessages = await getConversationMessages(token, run.conversationId);
    const lastReceivedId = received[received.length - 1].id;
    const lastReceivedIndex = latestMessages.findIndex((message) => message.id === lastReceivedId);
    if (lastReceivedIndex < 0) {
      setMessageStatus(claimed, "pending");
      return { status: "retrying", error: "새 DM을 확인하고 있어요." };
    }
    const newerMessages = latestMessages.slice(0, lastReceivedIndex);
    const alreadyAnswered = newerMessages.some((message) => message.from?.id === run.accountId);
    if (alreadyAnswered) {
      setMessageStatus(claimed, "sent");
      return { status: "waiting" };
    }
    if (newerMessages.some((message) => message.from?.id === run.participantId && message.message)) {
      setMessageStatus(claimed, "pending");
      return { status: "retrying", error: "새 DM을 확인하고 있어요." };
    }
    if (getActiveTestRun()?.id !== run.id) {
      setMessageStatus(claimed, "pending");
      return { status: "stopped" };
    }
    setMessageStatus(claimed, "sending");
    sending = true;
    await sendInstagramDm(token, run.accountId, run.participantId, reply);
    setMessageStatus(claimed, "sent");
    return {
      status: "sent",
      received: received.filter((message) => claimed.includes(message.id)).map((message) => message.message!),
      reply,
    };
  } catch (error) {
    if (claimed.length) {
      if (sending) {
        setMessageStatus(claimed, "unknown");
        stopTestRun(run.id);
        return { status: "attention", error: "답장의 전송 결과를 확인하지 못했어요. 인스타그램에서 확인한 뒤 다시 시험해 주세요." };
      }
      const failed = setMessageStatus(claimed, "retryable");
      if (failed) {
        stopTestRun(run.id);
        return { status: "attention", error: "답장을 만들지 못했어요. 연결 상태를 확인한 뒤 다시 시험해 주세요." };
      }
      return { status: "retrying", error: "답장을 준비하지 못했어요. 다시 확인할게요." };
    }
    throw error;
  } finally {
    releaseConversationLock(run.conversationId, owner);
  }
}
