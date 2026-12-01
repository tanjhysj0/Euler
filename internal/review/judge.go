package review

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/cloudwego/eino/components/model"
	"github.com/cloudwego/eino/schema"

	"euler/internal/agent"
	"euler/internal/approval"
)

// ErrInvalidVerdict 表示审核 Agent 的输出无法解析为结构化裁决。
var ErrInvalidVerdict = errors.New("invalid review verdict")

//go:embed prompts/reviewer.md
var reviewerPrompt string

const (
	// jsonObjectStart 与 jsonObjectEnd 用于从模型输出中截取 JSON 对象。
	jsonObjectStart = "{"
	jsonObjectEnd   = "}"
	// notFoundIndex 是 strings.Index 未命中时的返回值。
	notFoundIndex = -1
	// nextIndex 用于把结束下标转换为切片的上界。
	nextIndex = 1
)

// Verdict 是审核 Agent 对一次工具调用的安全裁决。
type Verdict struct {
	// Approved 为 true 表示允许执行该工具调用。
	Approved bool
	// Risk 是审核 Agent 给出的风险等级：low / medium / high。
	Risk string
	// Reason 是可回显给用户的裁决理由。
	Reason string
}

// Judge 对一次工具调用给出安全裁决。实现可以是模型，也可以是测试替身。
type Judge interface {
	Review(ctx context.Context, request approval.Request) (Verdict, error)
}

// ModelJudge 使用一个独立的模型会话审核工具调用，与主 Agent 的上下文隔离。
type ModelJudge struct{ chat model.BaseChatModel }

// NewModelJudge 基于当前 run 的模型参数构建审核模型。
func NewModelJudge(
	ctx context.Context, factory agent.ChatModelFactory, spec agent.ModelSpec,
) (*ModelJudge, error) {
	chat, err := factory.New(ctx, spec)
	if err != nil {
		return nil, fmt.Errorf("build review model: %w", err)
	}
	return &ModelJudge{chat: chat}, nil
}

var _ Judge = (*ModelJudge)(nil)

// Review 把工具名与参数交给审核模型，并解析其返回的 JSON 裁决。
func (j *ModelJudge) Review(
	ctx context.Context, request approval.Request,
) (Verdict, error) {
	payload, err := json.Marshal(request.Payload)
	if err != nil {
		return Verdict{}, fmt.Errorf("encode review payload: %w", err)
	}
	reply, err := j.chat.Generate(ctx, []*schema.Message{
		schema.SystemMessage(reviewerPrompt),
		schema.UserMessage(fmt.Sprintf("工具名称：%s\n调用参数：%s", request.Name, payload)),
	})
	if err != nil {
		return Verdict{}, err
	}
	return parseVerdict(reply.Content)
}

// verdictBody 是审核 Agent 必须返回的 JSON 结构。
type verdictBody struct {
	Approved *bool  `json:"approved"`
	Risk     string `json:"risk"`
	Reason   string `json:"reason"`
}

// parseVerdict 从模型输出中提取 JSON 裁决。模型常把 JSON 包在代码块或
// 解释文字里，因此先截取首尾花括号再严格解码；缺少 approved 字段视为无效。
func parseVerdict(content string) (Verdict, error) {
	body := extractJSONObject(content)
	if body == "" {
		return Verdict{}, ErrInvalidVerdict
	}
	var parsed verdictBody
	if err := json.Unmarshal([]byte(body), &parsed); err != nil {
		return Verdict{}, ErrInvalidVerdict
	}
	if parsed.Approved == nil {
		return Verdict{}, ErrInvalidVerdict
	}
	return Verdict{
		Approved: *parsed.Approved,
		Risk:     strings.TrimSpace(parsed.Risk),
		Reason:   strings.TrimSpace(parsed.Reason),
	}, nil
}

// extractJSONObject 截取文本中第一个 { 到最后一个 } 之间的内容。
func extractJSONObject(content string) string {
	start := strings.Index(content, jsonObjectStart)
	end := strings.LastIndex(content, jsonObjectEnd)
	if start == notFoundIndex || end <= start {
		return ""
	}
	return content[start : end+nextIndex]
}
