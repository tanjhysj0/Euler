package review

import (
	"context"
	"errors"
	"log/slog"

	"euler/internal/agent"
	"euler/internal/approval"
	"euler/internal/event"
)

// ErrNoGate 表示当前策略既没有可用的机器审核，也没有人工审核实现。
var ErrNoGate = errors.New("no review gate available")

// exemptToolNames 是免审核工具：工作区内的文件增删改查不产生审核请求。
// 越界路径仍由 workspace 的边界校验拒绝，不依赖审核流程兜底。
var exemptToolNames = []string{
	"file_read",
	"file_list",
	"file_search",
	"file_write",
	"file_patch",
	"file_delete",
}

var exemptTools = func() map[string]struct{} {
	exempt := make(map[string]struct{}, len(exemptToolNames))
	for _, name := range exemptToolNames {
		exempt[name] = struct{}{}
	}
	return exempt
}()

// ExemptTools 返回免审核工具名的副本，供设置界面展示。
func ExemptTools() []string {
	names := make([]string, len(exemptToolNames))
	copy(names, exemptToolNames)
	return names
}

// Exempt 报告一次工具调用是否免审核。
func Exempt(name string) bool {
	_, ok := exemptTools[name]
	return ok
}

// PolicyGate 按当前审核模式把请求路由到人工或机器审核关卡。
// 模式在每次调用时读取，因此设置切换对新发起的工具调用立即生效。
type PolicyGate struct {
	mode    func() string
	human   approval.Gate
	machine approval.Gate
}

// NewPolicyGate 组装策略关卡；human 与 machine 允许为 nil，缺失时按需回退。
func NewPolicyGate(mode func() string, human, machine approval.Gate) *PolicyGate {
	return &PolicyGate{mode: mode, human: human, machine: machine}
}

var _ approval.Gate = (*PolicyGate)(nil)

// Require 先放行免审核工具；完全访问模式下所有工具直接执行；
// 其余情况按模式选择审核实现，机器审核不可用时回退到人工审核，
// 避免因为审核组件故障导致所有敏感操作被静默放行。
func (g *PolicyGate) Require(
	ctx context.Context, request approval.Request,
) (approval.Decision, error) {
	if Exempt(request.Name) {
		return approval.Decision{Approved: true, Status: approval.StatusApproved}, nil
	}
	mode := g.mode()
	if mode == ModeAllowAll {
		return approval.Decision{Approved: true, Status: approval.StatusApproved}, nil
	}
	if mode == ModeMachine && g.machine != nil {
		return g.machine.Require(ctx, request)
	}
	if g.human != nil {
		return g.human.Require(ctx, request)
	}
	return approval.Decision{}, ErrNoGate
}

// GateBuilder 为每次 run 构建审核关卡。机器审核复用该 run 的模型配置，
// 因此这里按模型参数实例化审核 Agent。
type GateBuilder struct {
	settings *Service
	human    approval.Gate
	factory  agent.ChatModelFactory
	events   event.Publisher
}

// NewGateBuilder 组装按 run 构建的审核关卡工厂。
func NewGateBuilder(
	settings *Service, human approval.Gate,
	factory agent.ChatModelFactory, events event.Publisher,
) *GateBuilder {
	return &GateBuilder{settings: settings, human: human, factory: factory, events: events}
}

var _ agent.GateBuilder = (*GateBuilder)(nil)

// Build 为当前 run 构建策略关卡；模型无法用于机器审核时只保留人工审核。
func (b *GateBuilder) Build(ctx context.Context, spec agent.ModelSpec) approval.Gate {
	return NewPolicyGate(b.settings.Mode, b.human, b.machineGate(ctx, spec))
}

// machineGate 尝试构建机器审核；失败只降级为人工审核，不阻断 run 启动。
func (b *GateBuilder) machineGate(ctx context.Context, spec agent.ModelSpec) approval.Gate {
	judge, err := NewModelJudge(ctx, b.factory, spec)
	if err != nil {
		slog.Warn("machine review unavailable, fallback to manual", "error", err)
		return nil
	}
	return newMachineGate(judge, b.events, b.human)
}
