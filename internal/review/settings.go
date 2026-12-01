// Package review 在工具调用前提供可配置的安全审核：按策略选择人工审核、
// 机器审核，或对工作区内的文件操作直接放行。
package review

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"gorm.io/gorm"

	"euler/internal/persistence"
)

const (
	// ModeManual 表示命中审核规则时等待人工点击同意或拒绝。
	ModeManual = "manual"
	// ModeMachine 表示命中审核规则时由独立的审核 Agent 判定，
	// 审核 Agent 不可用时降级为人工审核。
	ModeMachine = "machine"
	// ModeAllowAll 表示不做任何审核，所有工具调用直接在本机执行。
	ModeAllowAll = "allow_all"

	// settingsRowID 是单行设置表的固定主键。
	settingsRowID = 1
)

// ErrInvalidMode 表示无法识别的审核模式。
var ErrInvalidMode = errors.New("invalid review mode")

// Settings 是审核策略的 API 表示。
type Settings struct {
	Mode string `json:"mode"`
}

// SettingsRepository 持久化全局审核策略。
type SettingsRepository interface {
	// Load 读取策略；行缺失时返回默认策略而不是错误。
	Load(ctx context.Context) (Settings, error)
	// Save 覆盖写入策略。
	Save(ctx context.Context, settings Settings) error
}

// GormSettingsRepository 基于数据库实现审核策略存储。
type GormSettingsRepository struct{ db *gorm.DB }

// NewGormSettingsRepository 组装审核策略存储。
func NewGormSettingsRepository(db *gorm.DB) *GormSettingsRepository {
	return &GormSettingsRepository{db: db}
}

var _ SettingsRepository = (*GormSettingsRepository)(nil)

// Load 读取单行策略；历史数据库缺少该行时回退到人工审核。
func (r *GormSettingsRepository) Load(ctx context.Context) (Settings, error) {
	var row persistence.ReviewSetting
	err := r.db.WithContext(ctx).First(&row, "id = ?", settingsRowID).Error
	switch {
	case errors.Is(err, gorm.ErrRecordNotFound):
		return Settings{Mode: ModeManual}, nil
	case err != nil:
		return Settings{}, fmt.Errorf("load review settings: %w", err)
	default:
		return Settings{Mode: row.Mode}, nil
	}
}

// Save 覆盖写入单行策略。
func (r *GormSettingsRepository) Save(ctx context.Context, settings Settings) error {
	row := persistence.ReviewSetting{ID: settingsRowID, Mode: settings.Mode}
	if err := r.db.WithContext(ctx).Save(&row).Error; err != nil {
		return fmt.Errorf("save review settings: %w", err)
	}
	return nil
}

// ValidMode 报告 mode 是否为受支持的审核模式。
func ValidMode(mode string) bool {
	switch mode {
	case ModeManual, ModeMachine, ModeAllowAll:
		return true
	default:
		return false
	}
}

// Service 缓存当前审核模式，使设置变更对后续工具调用立即生效，
// 无需重启服务。
type Service struct {
	repo SettingsRepository

	mu   sync.RWMutex
	mode string
}

// NewService 加载审核策略并构建缓存服务。
func NewService(ctx context.Context, repo SettingsRepository) (*Service, error) {
	settings, err := repo.Load(ctx)
	if err != nil {
		return nil, err
	}
	mode := settings.Mode
	if !ValidMode(mode) {
		mode = ModeManual
	}
	return &Service{repo: repo, mode: mode}, nil
}

// Mode 返回当前审核模式，供每次工具调用决策时读取。
func (s *Service) Mode() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.mode
}

// Settings 返回当前策略快照。
func (s *Service) Settings() Settings { return Settings{Mode: s.Mode()} }

// Update 校验并持久化新的审核模式，成功后才更新内存缓存。
func (s *Service) Update(ctx context.Context, mode string) (Settings, error) {
	if !ValidMode(mode) {
		return Settings{}, ErrInvalidMode
	}
	if err := s.repo.Save(ctx, Settings{Mode: mode}); err != nil {
		return Settings{}, err
	}
	s.mu.Lock()
	s.mode = mode
	s.mu.Unlock()
	return Settings{Mode: mode}, nil
}
