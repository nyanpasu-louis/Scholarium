# Scholarium

批量采集高校教师主页的教师简介与邮箱，提供 Web 界面操作，并支持导出 Excel。

## 功能

- 粘贴多个教师主页 URL，逐条采集
- 提取页面正文中的教师简介，并尝试从页面及 PDF 附件中提取邮箱
- 实时日志与统计：总计、有内容、无内容、无效
- 结果表格预览，支持按列复制
- 导出 xlsx 文件
- 主题切换：浅色、深色、跟随浏览器，默认浅色

## 目录结构

```text
scholarium/
├─ src/
│  ├─ Main.py            Flask 应用与 Web 路由
│  ├─ crawler.py         网页请求（重试、随机 UA、随机延迟）
│  ├─ extractor.py       简介与邮箱提取
│  ├─ writer.py          Excel 输出
│  ├─ utils.py           日志与通用工具
│  ├─ webui/             前端页面（index.html / style.css / script.js）
│  └─ res/               字体文件与依赖清单
├─ start_windows.ps1     Windows 启动脚本
├─ start_unix.sh         macOS / Linux 启动脚本
└─ README.md
```

## 环境要求

- Python 3.9 或更高版本
- 可访问目标网站的网络
- 桌面环境（启动后自动打开浏览器）

## 快速开始

启动脚本会依次完成：检查 Python 版本、创建或修复 .venv 虚拟环境、安装缺失依赖、检查 5080 端口，然后启动 Web UI。

### Windows

```powershell
powershell -ExecutionPolicy Bypass -File .\start_windows.ps1
```

在资源管理器中右键 start_windows.ps1，选择“使用 PowerShell 运行”亦可。

### macOS / Linux

```bash
bash start_unix.sh
```

首次使用可赋予执行权限：

```bash
chmod +x start_unix.sh
./start_unix.sh
```

停止服务：在运行脚本的终端按 Ctrl+C。

## 使用

1. 在“教师主页 URL”中粘贴地址，每行一个。
2. 如需调整参数，展开“高级设置”。
3. 点击“开始采集”，左侧显示运行日志与统计，右侧显示结果。
4. 在结果表中查看内容与邮箱，可按列复制或导出 Excel。

### 高级设置

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| 请求超时（秒） | 5 | 单次请求的超时时间 |
| 最大重试次数 | 3 | 遇到 5xx、超时等错误时的重试次数 |
| 最小延迟 / 最大延迟（秒） | 0.1 / 0.5 | 相邻请求之间的随机等待区间 |
| 最小内容长度 | 30 | 低于该长度的正文视为无有效简介 |
| 输出文件名 | teachers.xlsx | 导出文件的名称 |

## 结果说明

| 状态 | 含义 |
| --- | --- |
| 有内容 | 成功提取教师简介 |
| 主页无内容 | 未提取到有效简介，或页面内容主要是导航与公告 |
| 链接无效 | 请求失败、404 或超时 |

邮箱列显示“网页无邮箱”表示页面及附件中未找到邮箱。

Excel 包含三列：教师简介、邮箱、状态。

## 常见问题

- 端口 5080 被占用：关闭占用该端口的程序后重试；如需更换端口，修改 src/Main.py 中的 port。
- 虚拟环境创建失败（Debian / Ubuntu）：先执行 sudo apt install python3-venv。
- 依赖安装失败：检查网络，或手动执行：
  - Windows：.venv\Scripts\python.exe -m pip install -r src\res\requirements.txt
  - macOS / Linux：.venv/bin/python -m pip install -r src/res/requirements.txt
- 大量“链接无效”：确认 URL 可公开访问且未限制访问频率；脚本默认禁用系统代理，如需通过代理访问，请调整 src/crawler.py 中的 trust_env 设置。
- 浏览器未自动打开：手动访问 http://127.0.0.1:5080。

## 说明

采集请求间默认带随机延迟，请遵守目标站点的访问频率要求与 robots 协议。本项目仅用于学术信息整理，请勿用于未经授权的批量抓取。