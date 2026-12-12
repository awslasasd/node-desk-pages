# 节点工作台

已有账号请[登录正式面板](https://node-desk.onrender.com/)领取自己的订阅并查看用量。新成员通常在 1 分钟内自动开通，用量约每 15 分钟更新。

## 公开网页

- [首页](index.html) 提供正式面板入口和独立演示。每人可选同一台 VPS 上的 5 条 VLESS REALITY 线路，包括 TCP、gRPC 和三种 XHTTP 模式（stream-one、stream-up、packet-up）。每个账号共用一份 Xray 计数，按北京时间汇总当天的上传与下载。演示数据均为虚构，演示操作不会影响正式账号。
- [本地工具](config.html) 用已有 VLESS + REALITY TCP（Vision）参数生成客户端链接与 Xray JSON。在「合并多条节点链接」中粘贴同一账号的 TCP、gRPC 和 XHTTP 链接，可复制原始链接，或下载 Base64 编码的订阅文件。此工具也兼容其他 VLESS、hysteria2 或 hy2 链接，每行一条，最多 16 条。

本地工具不检查服务器连通性，也不配置 VPS、创建账号或采集用量。导出文件为静态副本，含可还原的连接凭据。输入只在当前页面处理，请妥善保管剪贴板和下载文件，勿在网页中输入服务端私钥或 VPS 登录密码。

## 本地检查

改动内联脚本或样式时需同步更新各页 CSP 的 SHA-256 摘要。运行 `node --test test-pages.cjs` 检查摘要、链接处理和示例用量。
