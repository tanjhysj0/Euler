//go:build darwin

package main

import (
	"context"
	"log/slog"
	"os"
	"os/exec"
	"strings"
	"time"
)

// loginShellEnvTimeout 限制读取登录 shell 环境的最长耗时，避免拖慢启动。
const loginShellEnvTimeout = 3 * time.Second

// charDeviceBit 是判断 stdin 是否连接终端的位掩码基准值。
const charDeviceBit os.FileMode = 0

// importLoginShellEnv 把登录 shell 里导出的环境变量补进当前进程。
//
// 由 Finder 双击 .app 启动时，进程继承的是 launchd 的精简环境，
// 读不到 ~/.zshrc / ~/.zprofile 里 export 的 API Key 等变量；
// 这里用 `-ilc env -0` 读取一次并只补齐缺失项，已存在的变量不覆盖。
// 命令行启动（stdin 是终端）时直接跳过，避免每次启动多花几百毫秒。
func importLoginShellEnv() {
	if info, err := os.Stdin.Stat(); err == nil && info.Mode()&os.ModeCharDevice != charDeviceBit {
		return
	}
	shell := os.Getenv("SHELL")
	if shell == "" {
		shell = "/bin/zsh"
	}
	ctx, cancel := context.WithTimeout(context.Background(), loginShellEnvTimeout)
	defer cancel()
	//nolint:gosec // 仅执行用户自己的登录 shell，参数固定为 env -0，不引入外部输入。
	output, err := exec.CommandContext(ctx, shell, "-ilc", "env -0").Output()
	if err != nil {
		slog.Warn("import login shell environment failed", logKeyError, err)
		return
	}
	for _, entry := range strings.Split(string(output), "\x00") {
		name, value, ok := strings.Cut(entry, "=")
		if !ok || name == "" {
			continue
		}
		if _, exists := os.LookupEnv(name); exists {
			continue
		}
		if err := os.Setenv(name, value); err != nil {
			slog.Warn("set environment variable failed", "name", name, logKeyError, err)
		}
	}
}
