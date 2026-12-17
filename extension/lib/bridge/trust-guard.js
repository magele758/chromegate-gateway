/**
 * token 调用的人工确认。页面正文不能打开高权限 scope，这里只看工具名、参数和调用前读到的控件文字。
 */

import { BridgeError, ERROR_CODES } from "./protocol.js";
import { approvalKey } from "../trust/approval-queue.js";
import { matchIrreversible } from "../trust/irreversible.js";

export function approvalPrincipal(record) {
  return `token:${record?.id || ""}`;
}

export function matchTokenIrreversible(toolName, args = {}, settings = {}, { targetUrl = "", elementText = "", elementTag = "", elementType = "" } = {}) {
  return matchIrreversible(toolName, args, settings, { targetUrl, elementText, elementTag, elementType });
}

export function checkTokenCall(toolName, args = {}, { record, settings = {}, targetUrl = "", elementText = "", elementTag = "", elementType = "" } = {}) {
  const irreversible = matchTokenIrreversible(toolName, args, settings, { targetUrl, elementText, elementTag, elementType });
  if (!irreversible) return { ok: true, irreversible: null };
  if (record?.skipIrreversible === true) return { ok: true, irreversible, optOut: true };
  return { ok: false, code: ERROR_CODES.CONFIRMATION_REQUIRED, irreversible };
}

export async function enforceTokenGuards(toolName, args = {}, {
  record,
  settings = {},
  targetUrl = "",
  elementText = "",
  elementTag = "",
  elementType = "",
  rereadHint = null,
  approvals,
  sessionId = "",
} = {}) {
  const verdict = checkTokenCall(toolName, args, { record, settings, targetUrl, elementText, elementTag, elementType });
  const item = verdict.irreversible;
  const principal = approvalPrincipal(record);
  const verifyHint = async () => (typeof rereadHint === "function" ? rereadHint() : elementText);

  async function rejectStale(consumed, fallback) {
    const freshText = typeof consumed.currentHint === "string" ? consumed.currentHint : "";
    const matched = matchTokenIrreversible(toolName, args, settings, {
      targetUrl,
      elementText: freshText,
      elementTag,
      elementType,
    });
    const base = matched || (consumed.item?.id ? { ...consumed.item, reason: consumed.item.reason || consumed.reason || "目标文案已变化" } : null) || fallback;
    const freshItem = base?.id
      ? { id: base.id, label: base.label, reason: base.reason || "目标文案已变化" }
      : { id: "publish_send", label: "发布 / 发送 / 提交", reason: "目标文案已变化" };
    const reason = `目标在批准后发生变化，需要重新确认：${freshItem.reason}`;
    const entry = await approvals.enqueue({
      toolName,
      args,
      reason,
      item: freshItem,
      principal,
      sessionId: sessionId || "",
      hintText: freshText,
    });
    throw new BridgeError(ERROR_CODES.CONFIRMATION_REQUIRED, reason, {
      hint: "批准期间页面文案已变化，原批准作废。请重新确认后用完全相同的参数重试。",
      details: { pendingId: entry.id, item: { id: freshItem.id, label: freshItem.label }, stale: true },
    });
  }

  if (verdict.ok) {
    if (!verdict.optOut && approvals) {
      const consumed = await approvals.consumeApproved(toolName, args, { principal, verifyHint });
      if (consumed?.stale) await rejectStale(consumed, item);
      if (consumed && !consumed.stale) return { confirmed: true, irreversible: consumed.item?.id || item?.id || null, optOut: false };
      const key = approvalKey(toolName, args);
      const pending = (await approvals.list({ status: "pending" })).find((entry) => entry.key === key && entry.principal === principal);
      if (pending) {
        const pendingItem = pending.item || { id: "publish_send", label: "发布 / 发送 / 提交" };
        throw new BridgeError(ERROR_CODES.CONFIRMATION_REQUIRED, pending.reason || `不可逆操作需用户批准：${pendingItem.label}`, {
          hint: "已放入待确认队列。请在 ChromeGate Gateway 弹窗里批准，然后用完全相同的参数重试（每次批准只放行一次）。",
          details: { pendingId: pending.id, item: { id: pendingItem.id, label: pendingItem.label } },
        });
      }
    }
    return { confirmed: false, irreversible: item?.id || null, optOut: verdict.optOut === true };
  }

  if (!approvals) {
    throw new BridgeError(ERROR_CODES.CONFIRMATION_REQUIRED, `不可逆操作需用户批准：${item.reason}`, {
      retryable: false,
      details: { item: { id: item.id, label: item.label } },
    });
  }
  const consumed = await approvals.consumeApproved(toolName, args, { principal, verifyHint });
  if (consumed?.stale) await rejectStale(consumed, item);
  if (consumed && !consumed.stale) return { confirmed: true, irreversible: item.id, optOut: false };
  if (await approvals.consumeRejected(toolName, args, { principal })) {
    throw new BridgeError(ERROR_CODES.CONFIRMATION_REJECTED, `用户拒绝了这次操作：${item.reason}`, {
      hint: "不要换别的工具绕过。再次用相同参数调用会重新进入待批准队列。",
      details: { item: { id: item.id, label: item.label } },
    });
  }
  const entry = await approvals.enqueue({
    toolName,
    args,
    reason: `外部 Agent「${record?.name || "?"}」：${item.reason}`,
    item,
    principal,
    sessionId: sessionId || "",
    hintText: elementText,
  });
  throw new BridgeError(ERROR_CODES.CONFIRMATION_REQUIRED, `不可逆操作需用户批准：${item.reason}`, {
    hint: "已放入待确认队列。请在 ChromeGate Gateway 弹窗里批准，然后用完全相同的参数重试（每次批准只放行一次）。",
    details: { pendingId: entry.id, item: { id: item.id, label: item.label } },
  });
}
