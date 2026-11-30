//go:build darwin

package main

import (
	"context"
	"log/slog"
	"os"
	"os/exec"
	"strings"
	"time"

	"golang.org/x/term"
)

// loginShellEnvTimeout 限制读取登录 shell 环境的最长耗时，避免拖慢启动。
const loginShellEnvTimeout = 3 * time.Second

// importLoginShellEnv 把登录 shell 里导出的环境变量补进当前进程。
//
// 由 Finder 双击 .app 启动时，进程继承的是 launchd 的精简环境，
// 读不到 ~/.zshrc / ~/.zprofile 里 export 的 API Key 等变量；
// 这里用 `-ilc env -0` 读取一次并只补齐缺失项，已存在的变量不覆盖。
// 命令行启动（stdin 是终端）时直接跳过，避免每次启动多花几百毫秒。
//
// 注意必须用 term.IsTerminal 判断：Finder 启动的 .app 的 stdin 通常
// 是 /dev/null，而 /dev/null 也是字符设备，若用 os.ModeCharDevice 判断
// 会把它误当成终端，从而跳过导入。
func importLoginShellEnv() {
	stdinIsTTY := term.IsTerminal(int(os.Stdin.Fd()))
	slog.Info("login shell env import start", "stdin_is_tty", stdinIsTTY)
	if stdinIsTTY {
		// 命令行启动时 stdin 是终端，环境已由父 shell 继承，无需再读取。
		return
	}
	shell := os.Getenv("SHELL")
	if shell == "" {
		shell = "/bin/zsh"
	}
	ctx, cancel := context.WithTimeout(context.Background(), loginShellEnvTimeout)
	defer cancel()
	started := time.Now()
	//nolint:gosec // 仅执行用户自己的登录 shell，参数固定为 env -0，不引入外部输入。
	output, err := exec.CommandContext(ctx, shell, "-ilc", "env -0").Output()
	slog.Info("login shell env collected",
		"shell", shell,
		"bytes", len(output),
		"elapsed_ms", time.Since(started).Milliseconds(),
		"err", err)
	if err != nil {
		slog.Warn("import login shell environment failed", logKeyError, err)
		return
	}
	var imported int
	for _, entry := range strings.Split(string(output), "\x00") {
		name, value, ok := strings.Cut(entry, "=")
		if !ok || name == "" {
			continue
		}
		if _, exists := os.LookupEnv(name); exists {
			continue
		}
		if setErr := os.Setenv(name, value); setErr != nil {
			slog.Warn("set environment variable failed", "name", name, logKeyError, setErr)
			continue
		}
		imported++
	}
	slog.Info("login shell env imported", "count", imported)
}
