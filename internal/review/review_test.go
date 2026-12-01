package review

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"euler/internal/approval"
	"euler/internal/event"
)

// fakeRepo 是内存版审核策略存储。
type fakeRepo struct {
	settings Settings
	saves    int
}

func (r *fakeRepo) Load(_ context.Context) (Settings, error) { return r.settings, nil }

func (r *fakeRepo) Save(_ context.Context, settings Settings) error {
	r.settings = settings
	r.saves++
	return nil
}

// fakeGate 记录收到的审批请求并返回固定裁决。
type fakeGate struct {
	decision  approval.Decision
	requested []approval.Request
}

func (g *fakeGate) Require(
	_ context.Context, request approval.Request,
) (approval.Decision, error) {
	g.requested = append(g.requested, request)
	return g.decision, nil
}

// fakeJudge 返回预设裁决，用于测试机器审核关卡。
type fakeJudge struct {
	verdict Verdict
	err     error
	calls   int
}

func (j *fakeJudge) Review(
	_ context.Context, _ approval.Request,
) (Verdict, error) {
	j.calls++
	return j.verdict, j.err
}

// fakePublisher 记录追加的事件，其余订阅能力对测试无意义。
type fakePublisher struct {
	types    []string
	payloads []any
}

func (p *fakePublisher) Append(
	_ context.Context, runID uuid.UUID, eventType string, payload any,
) (event.Event, error) {
	p.types = append(p.types, eventType)
	p.payloads = append(p.payloads, payload)
	return event.Event{RunID: runID, Type: eventType}, nil
}

func (*fakePublisher) ListAfter(
	_ context.Context, _ uuid.UUID, _ int64,
) ([]event.Event, error) {
	return nil, nil
}

func (*fakePublisher) Subscribe(_ uuid.UUID) (<-chan event.Event, func()) {
	channel := make(chan event.Event)
	return channel, func() {}
}

func newReviewRequest(name string) approval.Request {
	return approval.Request{
		RunID:      uuid.New(),
		ToolCallID: uuid.New(),
		Name:       name,
		Payload:    map[string]any{"command": "ls"},
	}
}

func TestNewServiceFallsBackToManualForUnknownMode(t *testing.T) {
	service, err := NewService(context.Background(), &fakeRepo{settings: Settings{Mode: "bogus"}})
	require.NoError(t, err)
	require.Equal(t, ModeManual, service.Mode())
}

func TestServiceUpdatePersistsAndRejectsInvalidMode(t *testing.T) {
	repo := &fakeRepo{settings: Settings{Mode: ModeManual}}
	service, err := NewService(context.Background(), repo)
	require.NoError(t, err)

	settings, err := service.Update(context.Background(), ModeMachine)
	require.NoError(t, err)
	require.Equal(t, ModeMachine, settings.Mode)
	require.Equal(t, ModeMachine, service.Mode())
	require.Equal(t, ModeMachine, repo.settings.Mode)

	_, err = service.Update(context.Background(), "bogus")
	require.ErrorIs(t, err, ErrInvalidMode)
	require.Equal(t, ModeMachine, service.Mode())
	require.Equal(t, 1, repo.saves)
}

func TestPolicyGateExemptsWorkspaceFileTools(t *testing.T) {
	machine := &fakeGate{decision: approval.Decision{Status: approval.StatusRejected}}
	gate := NewPolicyGate(func() string { return ModeMachine }, nil, machine)
	for _, name := range exemptToolNames {
		decision, err := gate.Require(context.Background(), newReviewRequest(name))
		require.NoError(t, err)
		require.True(t, decision.Approved, name)
		require.Equal(t, approval.StatusApproved, decision.Status)
	}
	require.Empty(t, machine.requested)
}

func TestPolicyGateRoutesByMode(t *testing.T) {
	human := &fakeGate{decision: approval.Decision{
		Approved: true, Status: approval.StatusApproved,
	}}
	machine := &fakeGate{decision: approval.Decision{
		Approved: false, Status: approval.StatusRejected, Reason: "危险命令",
	}}
	mode := ModeManual
	gate := NewPolicyGate(func() string { return mode }, human, machine)

	// 人工审核模式下只询问人工关卡。
	_, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.Len(t, human.requested, 1)
	require.Empty(t, machine.requested)

	// 切换到机器审核后只询问审核 Agent。
	mode = ModeMachine
	decision, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.False(t, decision.Approved)
	require.Equal(t, "危险命令", decision.Reason)
	require.Len(t, human.requested, 1)
	require.Len(t, machine.requested, 1)
}

func TestPolicyGateFallsBackToHumanWithoutMachine(t *testing.T) {
	human := &fakeGate{decision: approval.Decision{
		Approved: true, Status: approval.StatusApproved,
	}}
	gate := NewPolicyGate(func() string { return ModeMachine }, human, nil)
	decision, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.True(t, decision.Approved)
	require.Len(t, human.requested, 1)
}

func TestPolicyGateAllowsEverythingInAllowAllMode(t *testing.T) {
	human := &fakeGate{}
	machine := &fakeGate{}
	gate := NewPolicyGate(func() string { return ModeAllowAll }, human, machine)
	decision, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.True(t, decision.Approved)
	require.Equal(t, approval.StatusApproved, decision.Status)
	require.Empty(t, human.requested)
	require.Empty(t, machine.requested)
}

func TestServiceUpdateAcceptsAllowAllMode(t *testing.T) {
	repo := &fakeRepo{settings: Settings{Mode: ModeManual}}
	service, err := NewService(context.Background(), repo)
	require.NoError(t, err)
	settings, err := service.Update(context.Background(), ModeAllowAll)
	require.NoError(t, err)
	require.Equal(t, ModeAllowAll, settings.Mode)
	require.Equal(t, ModeAllowAll, repo.settings.Mode)
}

func TestParseVerdictAcceptsWrappedJSON(t *testing.T) {
	verdict, err := parseVerdict("说明文字\n```json\n{\"approved\": true, " +
		"\"risk\": \"low\", \"reason\": \"只读命令\"}\n```")
	require.NoError(t, err)
	require.True(t, verdict.Approved)
	require.Equal(t, "low", verdict.Risk)
	require.Equal(t, "只读命令", verdict.Reason)
}

func TestParseVerdictRejectsInvalidOutput(t *testing.T) {
	for _, content := range []string{"", "没有 JSON", `{"risk":"low"}`, `{"approved":`} {
		_, err := parseVerdict(content)
		require.ErrorIs(t, err, ErrInvalidVerdict, content)
	}
}

func TestMachineGateRejectsWhenJudgeFails(t *testing.T) {
	events := &fakePublisher{}
	gate := newMachineGate(&fakeJudge{err: errors.New("model down")}, events, nil)
	decision, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.False(t, decision.Approved)
	require.Equal(t, approval.StatusRejected, decision.Status)
	require.Equal(t, machineUnavailable, decision.Reason)
	require.Equal(t, []string{EventDecided}, events.types)
}

func TestMachineGateFallsBackToHumanOnJudgeFailure(t *testing.T) {
	human := &fakeGate{decision: approval.Decision{
		Approved: true, Status: approval.StatusApproved,
	}}
	gate := newMachineGate(&fakeJudge{err: errors.New("model down")}, nil, human)
	decision, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.True(t, decision.Approved)
	require.Len(t, human.requested, 1)
}

func TestMachineGateReturnsContextErrorOnCancel(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	gate := newMachineGate(&fakeJudge{err: errors.New("model down")}, nil, nil)
	_, err := gate.Require(ctx, newReviewRequest("shell"))
	require.ErrorIs(t, err, context.Canceled)
}

func TestMachineGateRecordsVerdict(t *testing.T) {
	events := &fakePublisher{}
	gate := newMachineGate(&fakeJudge{verdict: Verdict{
		Approved: true, Risk: "medium", Reason: "仅修改项目文件",
	}}, events, nil)
	decision, err := gate.Require(context.Background(), newReviewRequest("shell"))
	require.NoError(t, err)
	require.True(t, decision.Approved)
	require.Equal(t, []string{EventDecided}, events.types)
	payload, ok := events.payloads[0].(map[string]any)
	require.True(t, ok)
	require.Equal(t, true, payload["approved"])
	require.Equal(t, "medium", payload["risk"])
	require.Equal(t, sourceMachine, payload["source"])
}

func newReviewRouter(t *testing.T, service *Service) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	router := gin.New()
	NewHandler(service).Register(router.Group("/api/v1"))
	return router
}

func TestHandlerReadsAndUpdatesSettings(t *testing.T) {
	repo := &fakeRepo{settings: Settings{Mode: ModeManual}}
	service, err := NewService(context.Background(), repo)
	require.NoError(t, err)
	router := newReviewRouter(t, service)

	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet,
		"/api/v1/review/settings", nil))
	require.Equal(t, http.StatusOK, recorder.Code)
	var view settingsView
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &view))
	require.Equal(t, ModeManual, view.Mode)
	require.ElementsMatch(t, exemptToolNames, view.ExemptTools)

	body := strings.NewReader(`{"mode":"machine"}`)
	request := httptest.NewRequest(http.MethodPut, "/api/v1/review/settings", body)
	request.Header.Set("Content-Type", "application/json")
	recorder = httptest.NewRecorder()
	router.ServeHTTP(recorder, request)
	require.Equal(t, http.StatusOK, recorder.Code)
	require.Equal(t, ModeMachine, service.Mode())

	badBody := strings.NewReader(`{"mode":"bogus"}`)
	request = httptest.NewRequest(http.MethodPut, "/api/v1/review/settings", badBody)
	request.Header.Set("Content-Type", "application/json")
	recorder = httptest.NewRecorder()
	router.ServeHTTP(recorder, request)
	require.Equal(t, http.StatusBadRequest, recorder.Code)
	require.Equal(t, ModeMachine, service.Mode())
}
