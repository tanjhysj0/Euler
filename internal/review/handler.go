package review

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"euler/internal/api"
)

const (
	// codeInvalidRequest 表示无法解析或不合法的审核设置请求。
	codeInvalidRequest = "invalid_request"
	// codeInternalError 表示审核设置写入失败。
	codeInternalError = "internal_error"
)

// Handler 提供审核设置的读取与修改端点。
type Handler struct{ service *Service }

// NewHandler 基于审核服务构建处理器。
func NewHandler(service *Service) *Handler { return &Handler{service: service} }

// Register 将审核设置路由挂载到已鉴权的 API 分组上。
func (h *Handler) Register(group *gin.RouterGroup) {
	group.GET("/review/settings", h.get)
	group.PUT("/review/settings", h.update)
}

// settingsView 是审核设置的响应体，附带免审核工具清单供界面展示。
type settingsView struct {
	Mode        string   `json:"mode"`
	ExemptTools []string `json:"exempt_tools"`
}

func newSettingsView(settings Settings) settingsView {
	return settingsView{Mode: settings.Mode, ExemptTools: ExemptTools()}
}

// get 返回当前审核策略。切换模式无需重启，读取始终反映内存中的最新值。
func (h *Handler) get(c *gin.Context) {
	c.JSON(http.StatusOK, newSettingsView(h.service.Settings()))
}

// updateRequest 是 PUT /review/settings 的请求体。
type updateRequest struct {
	Mode string `json:"mode"`
}

// update 校验并持久化新的审核模式。
func (h *Handler) update(c *gin.Context) {
	var body updateRequest
	if err := c.ShouldBindJSON(&body); err != nil {
		api.AbortWithError(c, http.StatusBadRequest, codeInvalidRequest, "审核设置请求无效")
		return
	}
	settings, err := h.service.Update(c.Request.Context(), body.Mode)
	if err != nil {
		abortUpdate(c, err)
		return
	}
	c.JSON(http.StatusOK, newSettingsView(settings))
}

// abortUpdate 将审核设置错误映射为统一的错误响应结构。
func abortUpdate(c *gin.Context, err error) {
	if errors.Is(err, ErrInvalidMode) {
		api.AbortWithError(c, http.StatusBadRequest, codeInvalidRequest,
			"审核模式必须是 manual 或 machine")
		return
	}
	api.AbortWithError(c, http.StatusInternalServerError, codeInternalError, "审核设置写入失败")
}
