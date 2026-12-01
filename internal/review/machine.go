package review

import (
	"context"
	"log/slog"

	"euler/internal/approval"
	"euler/internal/event"
)

const (
	// EventDecided 是机器审核完成后追加的审计事件类型。
	EventDecided = "review.decided"

	// sourceMachine 标明裁决来自机器审核。
	sourceMachine = "machine"
	// machineUnavailable 是审核 Agent 故障时的拒绝理由：宁可拒绝也不放行。
	machineUnavailable = "机器审核不可用，已拒绝该操作"
	// machineRejected 是审核 Agent 拒绝但未给出理由时的兜底文案。
	machineRejected = "机器审核判定该操作不安全"
	// unknownRisk 是审核失败或未给出风险等级时的占位值。
	unknownRisk = "unknown"
)

// machineGate 调用独立的审核 Agent 判定工具调用是否安全，并记录审计事件。
// 审核 Agent 故障时移交 fallback（人工审批），没有 fallback 才按拒绝处理。
type machineGate struct {
	judge    Judge
	events   event.Publisher
	fallback approval.Gate
}

func newMachineGate(
	judge Judge, events event.Publisher, fallback approval.Gate,
) *machineGate {
	return &machineGate{judge: judge, events: events, fallback: fallback}
}

var _ approval.Gate = (*machineGate)(nil)

// Require 用审核 Agent 的裁决构造审批决策。审核 Agent 故障时先尝试移交
// 人工审批（“必要时再询问你”），没有人工通道时按拒绝处理，保证异常路径
// 不会静默放行敏感操作；run 被取消时则原样返回 context 错误。
func (g *machineGate) Require(
	ctx context.Context, request approval.Request,
) (approval.Decision, error) {
	verdict, err := g.judge.Review(ctx, request)
	if err != nil {
		if ctxErr := ctx.Err(); ctxErr != nil {
			return approval.Decision{}, ctxErr
		}
		if g.fallback != nil {
			slog.Warn("machine review failed, fallback to manual",
				"tool", request.Name, "error", err)
			return g.fallback.Require(ctx, request)
		}
		slog.Warn("machine review failed",
			"tool", request.Name, "error", err)
		return g.reject(ctx, request, machineUnavailable, unknownRisk), nil
	}
	if !verdict.Approved {
		reason := verdict.Reason
		if reason == "" {
			reason = machineRejected
		}
		return g.reject(ctx, request, reason, verdict.Risk), nil
	}
	decision := approval.Decision{Approved: true, Status: approval.StatusApproved}
	g.record(ctx, request, decision, verdict.Risk)
	return decision, nil
}

// reject 构造拒绝决策并写入审计事件。
func (g *machineGate) reject(
	ctx context.Context, request approval.Request, reason, risk string,
) approval.Decision {
	decision := approval.Decision{
		Approved: false, Status: approval.StatusRejected, Reason: reason,
	}
	g.record(ctx, request, decision, risk)
	return decision
}

// record 追加一条 review.decided 事件，供审计与前端排查使用；
// 事件写入失败只记录日志，不影响裁决本身。
func (g *machineGate) record(
	ctx context.Context, request approval.Request,
	decision approval.Decision, risk string,
) {
	if g.events == nil {
		return
	}
	if risk == "" {
		risk = unknownRisk
	}
	payload := map[string]any{
		"tool_call_id": request.ToolCallID.String(),
		"name":         request.Name,
		"approved":     decision.Approved,
		"risk":         risk,
		"reason":       decision.Reason,
		"source":       sourceMachine,
	}
	if _, err := g.events.Append(ctx, request.RunID, EventDecided, payload); err != nil {
		slog.Warn("append review event failed",
			"tool", request.Name, "error", err)
	}
}
