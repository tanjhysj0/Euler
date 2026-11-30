//go:build integration

package session

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/require"

	"euler/internal/persistence"
)

// 切换模型时同时更新模型配置与具体模型，并拒绝不在配置列表中的模型。
func TestUpdateSessionModelSwitchesProfileAndModel(t *testing.T) {
	svc, db, _ := newSessionServiceWithRoot(t)
	created, err := svc.Create(context.Background(), CreateInput{ProfileID: testProfileID})
	require.NoError(t, err)
	second := persistence.ModelProfile{
		ID:         uuid.New(),
		Name:       "second-model",
		BaseURL:    "http://127.0.0.1:1/v1",
		Models:     []string{"alpha", "beta"},
		SecretKind: "environment",
		SecretRef:  "TEST_API_KEY",
	}
	require.NoError(t, db.Create(&second).Error)
	view, err := svc.UpdateModel(context.Background(), created.ID, second.ID, "beta")
	require.NoError(t, err)
	require.Equal(t, second.ID, view.Model.ID)
	require.Equal(t, "beta", view.Model.Model)
	_, err = svc.UpdateModel(context.Background(), created.ID, second.ID, "missing")
	require.ErrorIs(t, err, ErrInvalidInput)
}
