//go:build !darwin

package main

// importLoginShellEnv 在非 macOS 平台无需处理：
// Windows 由资源管理器启动的进程本身就会继承用户环境变量。
func importLoginShellEnv() {}
